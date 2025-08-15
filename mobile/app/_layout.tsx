import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

export default function RootLayout() {
	return (
		<SafeAreaProvider>
			<Stack>
				<Stack.Screen name="index" options={{ title: 'Store' }} />
				<Stack.Screen name="product/[id]" options={{ title: 'Product' }} />
				<Stack.Screen name="cart" options={{ title: 'Cart' }} />
				<Stack.Screen name="checkout" options={{ title: 'Checkout' }} />
			</Stack>
		</SafeAreaProvider>
	);
}