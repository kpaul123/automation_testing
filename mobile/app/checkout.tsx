import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useCartStore } from '../store/cart';
import { useRouter } from 'expo-router';
import { WebView } from 'react-native-webview';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000';

export default function Checkout() {
	const items = useCartStore(s => s.items);
	const subtotal = useCartStore(s => s.subtotalCents());
	const clear = useCartStore(s => s.clear);
	const [email, setEmail] = useState('');
	const [loading, setLoading] = useState(false);
	const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
	const router = useRouter();
	const webviewRef = useRef<WebView>(null);

	useEffect(() => {
		const onMessage = (event: MessageEvent) => {
			const data = (event as any).data as string;
			if (data === 'success') {
				clear();
				router.replace('/');
			}
		};
		if (Platform.OS === 'web') {
			window.addEventListener('message', onMessage);
			return () => window.removeEventListener('message', onMessage);
		}
	}, [clear, router]);

	async function startCheckout() {
		try {
			setLoading(true);
			const body = {
				items: items.map(i => ({ variantId: i.variantId, quantity: i.quantity || 1 })),
				email: email || undefined,
			};
			const res = await fetch(`${API_URL}/checkout`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
			if (!res.ok) throw new Error('Failed to create checkout session');
			const data = await res.json();
			setCheckoutUrl(data.checkoutUrl);
		} catch (e: any) {
			Alert.alert('Checkout error', e?.message || 'Unknown error');
		} finally {
			setLoading(false);
		}
	}

	if (checkoutUrl) {
		return (
			<View style={{ flex: 1 }}>
				<WebView ref={webviewRef} source={{ uri: checkoutUrl }} startInLoadingState onMessage={(e) => {
					if (e.nativeEvent.data === 'success') {
						clear();
						router.replace('/');
					}
				}} />
			</View>
		);
	}

	return (
		<View style={{ flex: 1, padding: 12 }}>
			<Text style={styles.label}>Email (for receipt)</Text>
			<TextInput value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" style={styles.input} />
			<View style={{ height: 12 }} />
			<Text style={styles.total}>Order total: {formatPrice(subtotal)}</Text>
			<View style={{ height: 12 }} />
			<Pressable disabled={!items.length || loading} onPress={startCheckout} style={({ pressed }) => [styles.payBtn, (!items.length || loading) && styles.payBtnDisabled, pressed && { opacity: 0.9 }]}>
				{loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.payText}>Pay with Stripe</Text>}
			</Pressable>
		</View>
	);
}

function formatPrice(cents: number, currency: string = 'USD') {
	return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100);
}

const styles = StyleSheet.create({
	label: { fontWeight: '600' },
	input: { borderWidth: 1, borderColor: '#ccc', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10 },
	total: { fontWeight: '700', fontSize: 18 },
	payBtn: { backgroundColor: '#635BFF', borderRadius: 10, paddingVertical: 14, alignItems: 'center' },
	payBtnDisabled: { backgroundColor: '#999' },
	payText: { color: '#fff', fontWeight: '700' }
});