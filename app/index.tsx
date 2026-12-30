import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { ColorSymbol } from '@/components/ColorSymbol';
import { errorMessage } from '@/lib/errorMessage';
import { theme } from '@/lib/theme';
import { TACTA_COLORS } from '@/lib/vision/colors';

async function choosePhoto() {
  try {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (!result.canceled) router.push({ pathname: '/scan', params: { uri: result.assets[0].uri } });
  } catch (e) {
    Alert.alert('Could not open the photo', errorMessage(e));
  }
}

export default function Home() {
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.hero}>
        <Text style={styles.title} accessibilityRole="header">
          TACTA Score
        </Text>
        <Text style={styles.lead}>Photograph the finished board to count every visible dot.</Text>
        <View style={styles.symbols}>
          {TACTA_COLORS.map((c) => (
            <ColorSymbol key={c} color={c} size={44} />
          ))}
        </View>
      </View>

      <View style={styles.actions}>
        <Text style={styles.tip}>
          Shoot from straight above with every card in frame. Avoid glare on the dots.
        </Text>
        <Button title="Take photo" primary onPress={() => router.push('/camera')} />
        <Button title="Choose photo" onPress={choosePhoto} />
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
  symbols: { flexDirection: 'row', gap: 8, marginTop: 8 },
  actions: { gap: 12, width: '100%', maxWidth: 480, alignSelf: 'center' },
  tip: { color: theme.muted, fontSize: 15, lineHeight: 21, marginBottom: 4 },
});
