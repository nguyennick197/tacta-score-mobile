import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { theme } from '@/lib/theme';

export default function Home() {
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.hero}>
        <Text style={styles.title} accessibilityRole="header">
          Tabletop Tally
        </Text>
        <Text style={styles.lead}>Keep score for any board or card game.</Text>
      </View>
      <View style={styles.actions}>
        <Button title="New game" primary onPress={() => router.push('/new')} />
        <Button title="Past games" onPress={() => router.push('/games')} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.bg, padding: 24 },
  hero: { flex: 1, justifyContent: 'center', gap: 16 },
  title: { color: theme.text, fontSize: 44, fontWeight: '800' },
  lead: { color: theme.muted, fontSize: 19, lineHeight: 27 },
  actions: { gap: 12, width: '100%', maxWidth: 480, alignSelf: 'center' },
});
