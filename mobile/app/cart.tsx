import { Link } from 'expo-router';
import { useCartStore } from '../store/cart';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

function formatPrice(cents: number, currency: string = 'USD') {
	return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100);
}

export default function Cart() {
	const items = useCartStore(s => s.items);
	const subtotal = useCartStore(s => s.subtotalCents());
	const updateQty = useCartStore(s => s.updateQty);
	const removeItem = useCartStore(s => s.removeItem);

	return (
		<View style={{ flex: 1, padding: 12 }}>
			<FlatList
				data={items}
				keyExtractor={(i) => i.variantId}
				ListEmptyComponent={<Text>Your cart is empty</Text>}
				renderItem={({ item }) => (
					<View style={styles.row}>
						<View style={{ flex: 1 }}>
							<Text style={styles.title}>{item.name}</Text>
							<Text style={styles.subtitle}>{item.label}</Text>
						</View>
						<View style={styles.qtyRow}>
							<Text>Qty</Text>
							<TextInput value={String(item.quantity || 1)} onChangeText={(t) => updateQty(item.variantId, Number(t || 1))} keyboardType="numeric" style={styles.qtyInput} />
						</View>
						<Text style={styles.price}>{formatPrice(item.priceCents * (item.quantity || 1))}</Text>
						<Pressable onPress={() => removeItem(item.variantId)} style={styles.removeBtn}><Text style={{ color: '#c00' }}>Remove</Text></Pressable>
					</View>
				)}
			/>
			<View style={styles.footer}>
				<Text style={styles.total}>Subtotal: {formatPrice(subtotal)}</Text>
				<Link href="/checkout" asChild>
					<Pressable style={styles.checkoutBtn}><Text style={styles.checkoutText}>Proceed to checkout</Text></Pressable>
				</Link>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	row: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#ddd' },
	title: { fontWeight: '700' },
	subtitle: { color: '#666' },
	qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
	qtyInput: { borderWidth: 1, borderColor: '#ccc', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, minWidth: 48, textAlign: 'center' },
	price: { fontWeight: '700', marginTop: 6 },
	removeBtn: { marginTop: 6 },
	footer: { paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#ddd', gap: 12 },
	total: { fontSize: 18, fontWeight: '700' },
	checkoutBtn: { backgroundColor: '#111', borderRadius: 10, paddingVertical: 14, alignItems: 'center' },
	checkoutText: { color: '#fff', fontWeight: '700' },
});