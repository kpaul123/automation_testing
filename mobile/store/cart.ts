import { create } from 'zustand';

export type CartItem = {
	variantId: string;
	name: string;
	label?: string;
	priceCents: number;
	quantity?: number;
};

export type CartState = {
	items: CartItem[];
	addItem: (item: CartItem) => void;
	removeItem: (variantId: string) => void;
	updateQty: (variantId: string, qty: number) => void;
	clear: () => void;
	subtotalCents: () => number;
};

export const useCartStore = create<CartState>((set, get) => ({
	items: [],
	addItem: (item) => set((state) => {
		const existing = state.items.find(i => i.variantId === item.variantId);
		if (existing) {
			return { items: state.items.map(i => i.variantId === item.variantId ? { ...i, quantity: (i.quantity || 1) + 1 } : i) };
		}
		return { items: [...state.items, { ...item, quantity: item.quantity || 1 }] };
	}),
	removeItem: (variantId) => set((state) => ({ items: state.items.filter(i => i.variantId !== variantId) })),
	updateQty: (variantId, qty) => set((state) => ({ items: state.items.map(i => i.variantId === variantId ? { ...i, quantity: Math.max(1, qty) } : i) })),
	clear: () => set({ items: [] }),
	subtotalCents: () => get().items.reduce((sum, i) => sum + i.priceCents * (i.quantity || 1), 0),
}));