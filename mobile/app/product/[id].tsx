import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCartStore } from '../../store/cart';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000';

type Variant = {
	id: string;
	size?: string | null;
	color?: string | null;
	priceCents: number;
	currency: string;
	stock: number;
	sku: string;
};

type Product = {
	id: string;
	name: string;
	description?: string | null;
	imageUrl?: string | null;
	variants: Variant[];
};

export default function ProductDetail() {
	const { id } = useLocalSearchParams<{ id: string }>();
	const [product, setProduct] = useState<Product | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
	const router = useRouter();
	const addToCart = useCartStore((s) => s.addItem);

	useEffect(() => {
		(async () => {
			try {
				const res = await fetch(`${API_URL}/products/${id}`);
				const data = await res.json();
				setProduct(data);
				setSelectedVariantId(data?.variants?.[0]?.id || null);
			} catch (e: any) {
				setError(e?.message || 'Failed to load product');
			} finally {
				setLoading(false);
			}
		})();
	}, [id]);

	const selectedVariant = useMemo(() => product?.variants.find(v => v.id === selectedVariantId) || null, [product, selectedVariantId]);

	if (loading) return <View style={styles.center}><ActivityIndicator /></View>;
	if (error || !product) return <View style={styles.center}><Text>{error || 'Not found'}</Text></View>;

	return (
		<ScrollView contentContainerStyle={{ padding: 12 }}>
			{product.imageUrl ? <Image source={{ uri: product.imageUrl }} style={styles.image} /> : null}
			<Text style={styles.title}>{product.name}</Text>
			<Text style={styles.desc}>{product.description}</Text>
			<View style={{ height: 12 }} />
			<Text style={styles.section}>Select variant</Text>
			<View style={styles.variantsRow}>
				{product.variants.map(v => (
					<Pressable key={v.id} style={[styles.variantBtn, selectedVariantId === v.id && styles.variantBtnActive]} onPress={() => setSelectedVariantId(v.id)}>
						<Text style={styles.variantText}>{[v.size, v.color].filter(Boolean).join(' ')} ({v.stock} left)</Text>
					</Pressable>
				))}
			</View>
			<View style={{ height: 12 }} />
			<Text style={styles.price}>{formatPrice(selectedVariant?.priceCents || 0)}</Text>
			<View style={{ height: 12 }} />
			<Pressable
				disabled={!selectedVariant || (selectedVariant?.stock || 0) < 1}
				onPress={() => {
					if (!selectedVariant) return;
					addToCart({ variantId: selectedVariant.id, name: product.name, label: [selectedVariant.size, selectedVariant.color].filter(Boolean).join(' '), priceCents: selectedVariant.priceCents });
					router.push('/cart');
				}}
				style={({ pressed }) => [styles.addBtn, (!selectedVariant || (selectedVariant?.stock || 0) < 1) && styles.addBtnDisabled, pressed && { opacity: 0.8 } ]}
			>
				<Text style={styles.addBtnText}>{(selectedVariant?.stock || 0) < 1 ? 'Out of stock' : 'Add to cart'}</Text>
			</Pressable>
		</ScrollView>
	);
}

function formatPrice(cents: number, currency: string = 'USD') {
	return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100);
}

const styles = StyleSheet.create({
	center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
	image: { width: '100%', height: 300, borderRadius: 12 },
	title: { marginTop: 12, fontSize: 22, fontWeight: '700' },
	desc: { marginTop: 6, color: '#555' },
	section: { fontWeight: '700' },
	variantsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
	variantBtn: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, backgroundColor: '#f2f2f2' },
	variantBtnActive: { backgroundColor: '#111' },
	variantText: { color: '#111' },
	price: { fontSize: 20, fontWeight: '700' },
	addBtn: { backgroundColor: '#111', borderRadius: 10, paddingVertical: 14, alignItems: 'center' },
	addBtnDisabled: { backgroundColor: '#999' },
	addBtnText: { color: '#fff', fontWeight: '700' }
});