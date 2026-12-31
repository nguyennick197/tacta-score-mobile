import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { theme } from '@/lib/theme';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.brand },
          headerTintColor: theme.text,
          headerTitleStyle: { fontFamily: theme.font, fontWeight: '700' },
          // Only the arrow: iOS does not line up our font with it.
          headerBackButtonDisplayMode: 'minimal',
          headerShadowVisible: false,
          contentStyle: { backgroundColor: theme.bg },
        }}>
        <Stack.Screen name="index" options={{ headerShown: false, title: 'Home' }} />
        <Stack.Screen name="new" options={{ title: 'New game' }} />
        <Stack.Screen name="pad/new" options={{ title: 'Score pad' }} />
        <Stack.Screen name="pad/[id]" options={{ title: 'Score pad' }} />
        <Stack.Screen name="camera" options={{ title: 'Take photo' }} />
        <Stack.Screen name="scan" options={{ title: 'Score' }} />
        {/* Swipe-back would fight with panning the photo. */}
        <Stack.Screen name="game/[id]" options={{ title: 'Score', gestureEnabled: false }} />
        <Stack.Screen name="results/[id]" options={{ title: 'Results' }} />
        <Stack.Screen name="games" options={{ title: 'Past games' }} />
        <Stack.Screen name="privacy" options={{ title: 'Privacy and support' }} />
      </Stack>
    </GestureHandlerRootView>
  );
}
