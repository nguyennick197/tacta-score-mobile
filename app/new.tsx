import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { errorMessage } from '@/lib/errorMessage';
import { theme } from '@/lib/theme';

async function choosePhoto() {
  try {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (!result.canceled) router.push({ pathname: '/scan', params: { uri: result.assets[0].uri } });
  } catch (e) {
    Alert.alert('Could not open the photo', errorMessage(e));
  }
}

export default function NewGame() {
  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Option title="Score pad" text="For any game. Enter points each round and see who is ahead.">
        <Button title="Start score pad" primary onPress={() => router.push('/pad/new')} />
      </Option>
      <Option
        title="TACTA photo scoring"
        text="Photograph the finished board to count every visible dot. Shoot from straight above with every card in frame, and avoid glare on the dots.">
        <Button title="Take photo" primary onPress={() => router.push('/camera')} />
        <Button title="Choose photo" onPress={choosePhoto} />
        <Text style={styles.note}>
          Unofficial. Not affiliated with or endorsed by the publisher of TACTA.
        </Text>
      </Option>
    </ScrollView>
  );
}

function Option({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <View style={styles.option}>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.text}>{text}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { padding: 16, gap: 16, width: '100%', maxWidth: 560, alignSelf: 'center' },
  option: { padding: 16, gap: 12, borderRadius: 14, backgroundColor: theme.panel },
  title: { color: theme.text, fontSize: 22, fontWeight: '700' },
  text: { color: theme.muted, fontSize: 16, lineHeight: 22, marginBottom: 4 },
  note: { color: theme.muted, fontSize: 13, lineHeight: 18 },
});
