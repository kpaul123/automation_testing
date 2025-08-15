import "dotenv/config";
import { prisma } from "./prisma";

async function run() {
	console.log("Seeding database...");

	await prisma.orderItem.deleteMany();
	await prisma.order.deleteMany();
	await prisma.inventoryChange.deleteMany();
	await prisma.variant.deleteMany();
	await prisma.product.deleteMany();

	const dresses = await prisma.product.create({
		data: {
			name: "Summer Floral Dress",
			description: "Lightweight floral dress perfect for summer outings.",
			imageUrl: "https://images.unsplash.com/photo-1520975682036-6fbaf77f6a65?q=80&w=1200&auto=format&fit=crop",
			category: "Dresses",
			variants: {
				create: [
					{ sku: "DRS-SFL-RED-S", size: "S", color: "Red", priceCents: 4999, stock: 10 },
					{ sku: "DRS-SFL-RED-M", size: "M", color: "Red", priceCents: 4999, stock: 12 },
					{ sku: "DRS-SFL-RED-L", size: "L", color: "Red", priceCents: 4999, stock: 8 },
				],
			},
		},
	});

	const tshirt = await prisma.product.create({
		data: {
			name: "Basic Cotton Tee",
			description: "100% cotton t-shirt, premium feel.",
			imageUrl: "https://images.unsplash.com/photo-1512436991641-6745cdb1723f?q=80&w=1200&auto=format&fit=crop",
			category: "Tops",
			variants: {
				create: [
					{ sku: "TOP-TEE-WHT-S", size: "S", color: "White", priceCents: 1999, stock: 20 },
					{ sku: "TOP-TEE-WHT-M", size: "M", color: "White", priceCents: 1999, stock: 20 },
					{ sku: "TOP-TEE-WHT-L", size: "L", color: "White", priceCents: 1999, stock: 20 },
				],
			},
		},
	});

	console.log({ dresses: dresses.id, tshirt: tshirt.id });
}

run()
	.catch((e) => {
		console.error(e);
		process.exit(1);
	})
	.finally(async () => {
		await prisma.$disconnect();
	});