import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000';

type Variant = {
	id: string;
	size?: string | null;
	color?: string | null;
	priceCents: number;
	currency: string;
	stock: number;
};

type Product = {
	id: string;
	name: string;
	description?: string | null;
	imageUrl?: string | null;
	category?: string | null;
	variants: Variant[];
};

export default function Index() {
	const [products, setProducts] = useState<Product[] | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		(async () => {
			try {
				const res = await fetch(`${API_URL}/products`);
				const data = await res.json();
				setProducts(data);
			} catch (e: any) {
				setError(e?.message || 'Failed to load products');
			} finally {
				setLoading(false);
			}
		})();
	}, []);

	if (loading) return <View style={styles.center}><ActivityIndicator /></View>;
	if (error) return <View style={styles.center}><Text>{error}</Text></View>;

	return (
		<View style={{ flex: 1 }}>
			<FlatList
				data={products || []}
				keyExtractor={(item) => item.id}
				renderItem={({ item }) => (
					<Link href={{ pathname: '/product/[id]', params: { id: item.id } }} asChild>
						<Pressable style={styles.card}>
							{item.imageUrl ? (
								<Image source={{ uri: item.imageUrl }} style={styles.image} />
							) : null}
							<View style={{ padding: 12 }}>
								<Text style={styles.title}>{item.name}</Text>
								<Text style={styles.subtitle} numberOfLines={2}>{item.description}</Text>
								<Text style={styles.price}>{formatPrice(item.variants[0]?.priceCents || 0)}</Text>
							</View>
						</Pressable>
					</Link>
				)}
				contentContainerStyle={{ padding: 12, gap: 12 }}
			/>
		</View>
	);
}

function formatPrice(cents: number, currency: string = 'USD') {
	return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100);
}

const styles = StyleSheet.create({
	center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
	card: { backgroundColor: '#fff', borderRadius: 10, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: '#ddd' },
	image: { width: '100%', height: 180 },
	title: { fontSize: 18, fontWeight: '600' },
	subtitle: { marginTop: 4, color: '#666' },
	price: { marginTop: 8, fontSize: 16, fontWeight: '700' },
});