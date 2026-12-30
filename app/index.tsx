import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { Alert, Linking, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { CARD, theme } from '@/lib/theme';
import { TACTA_COLORS } from '@/lib/vision/colors';

const OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };

function open(result: ImagePicker.ImagePickerResult) {
  if (!result.canceled) router.push({ pathname: '/review', params: { uri: result.assets[0].uri } });
}

async function takePhoto() {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    Alert.alert('Camera access is off', 'Turn it on in Settings, or choose an existing photo.', [
      { text: 'Not now', style: 'cancel' },
      { text: 'Open Settings', onPress: () => Linking.openSettings() },
    ]);
    return;
  }
  open(await ImagePicker.launchCameraAsync(OPTIONS));
}

const report = (e: unknown) =>
  Alert.alert('Could not open the photo', e instanceof Error ? e.message : String(e));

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
            <View key={c} style={[styles.symbol, { backgroundColor: CARD[c].fill }]}>
              <Image source={CARD[c].symbol} style={{ width: 24, height: 24 }} />
            </View>
          ))}
        </View>
      </View>

      <View style={styles.actions}>
        <Text style={styles.tip}>
          Shoot from straight above with every card in frame. Avoid glare on the dots.
        </Text>
        <Button title="Take photo" primary onPress={() => takePhoto().catch(report)} />
        <Button
          title="Choose photo"
          onPress={() => ImagePicker.launchImageLibraryAsync(OPTIONS).then(open).catch(report)}
        />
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
  symbol: { width: 44, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  actions: { gap: 12, width: '100%', maxWidth: 480, alignSelf: 'center' },
  tip: { color: theme.muted, fontSize: 15, lineHeight: 21, marginBottom: 4 },
});
