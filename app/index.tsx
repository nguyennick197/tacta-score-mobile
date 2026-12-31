import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { theme } from '@/lib/theme';

export default function Home() {
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.hero}>
        <Image source={require('../assets/images/home-podium.png')} style={styles.podium} />
        <Text style={styles.title} accessibilityRole="header">
          Sore Winner
        </Text>
        <Text style={styles.lead}>Keep score for any board or card game.</Text>
      </View>
      <View style={styles.actions}>
        <Button title="New game" primary onPress={() => router.push('/new')} />
        <Button title="Past games" onPress={() => router.push('/games')} />
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push('/privacy')}
          style={({ pressed }) => [styles.link, pressed && { opacity: 0.6 }]}>
          <Text style={styles.linkText}>Privacy and support</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.brand, padding: 24 },
  hero: { flex: 1, justifyContent: 'center', gap: 14 },
  podium: { width: 200, aspectRatio: 88 / 90, marginBottom: 14 },
  title: { color: theme.text, fontSize: 52, lineHeight: 60, fontWeight: '700' },
  lead: { color: theme.text, fontSize: 19, lineHeight: 27 },
  actions: { gap: 12, width: '100%', maxWidth: 480, alignSelf: 'center' },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  linkText: { color: theme.text, fontSize: 15, textDecorationLine: 'underline' },
});
