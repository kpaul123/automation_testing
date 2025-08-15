import "dotenv/config";
import express from "express";
import cors from "cors";
import Stripe from "stripe";
import { prisma } from "./prisma";
import { z } from "zod";

const app = express();

const PORT = process.env.PORT ? Number(process.env.PORT) : 4000;
const stripeSecretKey = process.env.STRIPE_SECRET_KEY || "";
const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET || "";
const successUrl = process.env.CHECKOUT_SUCCESS_URL || "https://example.com/success";
const cancelUrl = process.env.CHECKOUT_CANCEL_URL || "https://example.com/cancel";

const hasStripe = Boolean(stripeSecretKey);
const stripe: Stripe | null = hasStripe ? new Stripe(stripeSecretKey, { apiVersion: "2024-06-20" }) : null;

app.use(cors());

// Health and product routes first
app.get("/health", (_req, res) => {
	res.json({ ok: true, stripe: hasStripe });
});

app.get("/products", async (req, res) => {
	try {
		const category = req.query.category as string | undefined;
		const products = await prisma.product.findMany({
			where: category ? { category } : undefined,
			include: { variants: { where: { active: true } } },
			orderBy: { createdAt: "desc" },
		});
		res.json(products);
	} catch (error) {
		console.error(error);
		res.status(500).json({ error: "Failed to fetch products" });
	}
});

app.get("/products/:id", async (req, res) => {
	try {
		const product = await prisma.product.findUnique({
			where: { id: req.params.id },
			include: { variants: { where: { active: true } } },
		});
		if (!product) return res.status(404).json({ error: "Not found" });
		res.json(product);
	} catch (error) {
		console.error(error);
		res.status(500).json({ error: "Failed to fetch product" });
	}
});

// Stripe webhook must use the raw body to verify signature
app.post(
	"/webhooks/stripe",
	express.raw({ type: "application/json" }),
	async (req, res) => {
		if (!hasStripe) return res.json({ received: true });
		const sig = req.headers["stripe-signature"] as string | undefined;
		if (!sig || !stripeWebhookSecret) {
			return res.status(400).send("Missing signature or webhook secret");
		}
		let event: Stripe.Event;
		try {
			event = (stripe as Stripe).webhooks.constructEvent(req.body, sig, stripeWebhookSecret);
		} catch (err: any) {
			console.error("Webhook signature verification failed.", err?.message);
			return res.status(400).send(`Webhook Error: ${err?.message}`);
		}

		try {
			if (event.type === "checkout.session.completed") {
				const session = event.data.object as Stripe.Checkout.Session;
				const orderId = (session.metadata && (session.metadata as any)["orderId"]) || session.client_reference_id;
				if (!orderId) return res.json({ received: true });

				const order = await prisma.order.findUnique({
					where: { id: orderId },
					include: { items: true },
				});
				if (!order) return res.json({ received: true });

				if (order.status !== "PAID") {
					await completeOrderPaid(order.id, session.payment_intent as string | undefined);
				}
			}

			if (event.type === "checkout.session.expired") {
				const session = event.data.object as Stripe.Checkout.Session;
				const orderId = (session.metadata && (session.metadata as any)["orderId"]) || session.client_reference_id;
				if (orderId) {
					await prisma.order.update({ where: { id: orderId }, data: { status: "CANCELLED" } });
				}
			}
			res.json({ received: true });
		} catch (error) {
			console.error("Webhook handling error", error);
			res.status(500).send("Webhook handler failed");
		}
	}
);

// JSON body for normal routes (mounted AFTER webhook)
app.use(express.json());

const CheckoutBody = z.object({
	items: z
		.array(
			z.object({
				variantId: z.string().min(1),
				quantity: z.number().int().positive(),
			})
		)
		.min(1),
	email: z.string().email().optional(),
});

function withQuery(base: string, params: Record<string, string>): string {
	const url = new URL(base, base.startsWith("http") ? undefined : `http://localhost:${PORT}`);
	for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
	return url.toString();
}

app.post("/checkout", async (req, res) => {
	try {
		const parsed = CheckoutBody.safeParse(req.body);
		if (!parsed.success) {
			return res.status(400).json({ error: "Invalid body", details: parsed.error.flatten() });
		}

		const { items, email } = parsed.data;
		const variantIds = items.map((i) => i.variantId);
		const dbVariants = await prisma.variant.findMany({
			where: { id: { in: variantIds }, active: true },
			include: { product: true },
		});
		if (dbVariants.length !== variantIds.length) {
			return res.status(400).json({ error: "One or more variants not found or inactive" });
		}

		// Map by id for quick lookup
		const variantById = new Map(dbVariants.map((v) => [v.id, v] as const));

		// Stock check and totals
		let totalCents = 0;
		for (const item of items) {
			const variant = variantById.get(item.variantId)!;
			if (variant.stock < item.quantity) {
				return res.status(400).json({ error: `Insufficient stock for SKU ${variant.sku}` });
			}
			totalCents += variant.priceCents * item.quantity;
		}

		// Create pending order and items
		const order = await prisma.order.create({
			data: {
				email: email,
				totalCents,
				currency: dbVariants[0]?.currency || "usd",
				status: "PENDING",
				items: {
					create: items.map((it) => {
						const variant = variantById.get(it.variantId)!;
						return {
							variantId: it.variantId,
							quantity: it.quantity,
							unitPriceCents: variant.priceCents,
							subtotalCents: variant.priceCents * it.quantity,
						};
					}),
				},
			},
		});

		const successWithOrder = withQuery(successUrl, { orderId: order.id });
		const cancelWithOrder = withQuery(cancelUrl, { orderId: order.id });

		if (!hasStripe) {
			// Dev fallback: simple local checkout page
			return res.json({ checkoutUrl: `/checkout/dev/${order.id}`, orderId: order.id });
		}

		const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = items.map((it) => {
			const variant = variantById.get(it.variantId)!;
			const nameParts = [variant.product.name];
			if (variant.size) nameParts.push(`Size ${variant.size}`);
			if (variant.color) nameParts.push(variant.color);
			const label = nameParts.join(" · ");
			return {
				quantity: it.quantity,
				price_data: {
					currency: variant.currency,
					unit_amount: variant.priceCents,
					product_data: {
						name: label,
						images: variant.product.imageUrl ? [variant.product.imageUrl] : undefined,
					},
				},
			};
		});

		const session = await (stripe as Stripe).checkout.sessions.create({
			mode: "payment",
			client_reference_id: order.id,
			metadata: { orderId: order.id },
			success_url: successWithOrder,
			cancel_url: cancelWithOrder,
			customer_email: email,
			line_items: lineItems,
		});

		await prisma.order.update({
			where: { id: order.id },
			data: { stripeSessionId: session.id },
		});

		res.json({ checkoutUrl: session.url, orderId: order.id });
	} catch (error) {
		console.error(error);
		res.status(500).json({ error: "Failed to create checkout session" });
	}
});

// Dev checkout page
app.get("/checkout/dev/:orderId", async (req, res) => {
	if (hasStripe) return res.redirect("/");
	const { orderId } = req.params;
	res.type("html").send(`<!doctype html><html><body style="font-family:sans-serif;padding:24px;">
		<h3>Dev Checkout</h3>
		<p>Order ${orderId}</p>
		<p><a href="${withQuery("/checkout/success", { orderId })}">Pay now</a> · <a href="${withQuery("/checkout/cancel", { orderId })}">Cancel</a></p>
	</body></html>`);
});

// Success/Cancel pages to communicate with an in-app WebView
app.get("/checkout/success", async (req, res) => {
	const orderId = (req.query.orderId as string) || "";
	if (!hasStripe && orderId) {
		try {
			const order = await prisma.order.findUnique({ where: { id: orderId } });
			if (order && order.status !== "PAID") {
				await completeOrderPaid(order.id, undefined);
			}
		} catch (e) {
			console.error("Dev success handler error", e);
		}
	}
	res.type("html").send(`<!doctype html><html><body style="font-family:sans-serif;">
		<h3>Payment successful</h3>
		<p>You can close this window.</p>
		<script>window.ReactNativeWebView && window.ReactNativeWebView.postMessage('success');</script>
	</body></html>`);
});

app.get("/checkout/cancel", async (req, res) => {
	const orderId = (req.query.orderId as string) || "";
	if (!hasStripe && orderId) {
		try {
			await prisma.order.update({ where: { id: orderId }, data: { status: "CANCELLED" } });
		} catch (e) {
			console.error("Dev cancel handler error", e);
		}
	}
	res.type("html").send(`<!doctype html><html><body style="font-family:sans-serif;">
		<h3>Payment canceled</h3>
		<p>You can close this window.</p>
		<script>window.ReactNativeWebView && window.ReactNativeWebView.postMessage('cancel');</script>
	</body></html>`);
});

// Endpoint to check order status
app.get("/orders/:id", async (req, res) => {
	try {
		const order = await prisma.order.findUnique({
			where: { id: req.params.id },
			include: { items: { include: { variant: { include: { product: true } } } } },
		});
		if (!order) return res.status(404).json({ error: "Not found" });
		res.json(order);
	} catch (error) {
		console.error(error);
		res.status(500).json({ error: "Failed to fetch order" });
	}
});

async function completeOrderPaid(orderId: string, paymentIntentId?: string) {
	await prisma.$transaction(async (tx) => {
		const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
		if (!order) return;
		if (order.status === "PAID") return;
		for (const item of order.items) {
			const variant = await tx.variant.update({
				where: { id: item.variantId },
				data: {
					stock: { decrement: item.quantity },
					inventoryMoves: {
						create: {
							change: -item.quantity,
							reason: "ORDER_PAID",
							orderId: order.id,
						},
					},
				},
			});
			if (variant.stock < 0) {
				throw new Error(`Negative stock for variant ${variant.id}`);
			}
		}
		await tx.order.update({
			where: { id: order.id },
			data: { status: "PAID", stripePaymentIntentId: paymentIntentId },
		});
	});
}

app.listen(PORT, () => {
	console.log(`API listening on http://localhost:${PORT}`);
});