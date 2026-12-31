import { Alert, Linking, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { PRIVACY, SUPPORT_EMAIL } from '@/lib/privacy';
import { theme } from '@/lib/theme';

const writeEmail = () =>
  Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=Sore%20Winner`).catch(() =>
    Alert.alert('No email app found', `Write to us at ${SUPPORT_EMAIL}.`),
  );

export default function Privacy() {
  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Text style={styles.updated}>Last updated {PRIVACY.updated}</Text>
      <Text style={styles.text}>{PRIVACY.summary}</Text>
      {PRIVACY.sections.map(({ title, text }) => (
        <View key={title} style={styles.section}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          {text.map((paragraph) => (
            <Text key={paragraph} style={styles.text} selectable>
              {paragraph}
            </Text>
          ))}
        </View>
      ))}
      <Button title="Email support" onPress={writeEmail} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { padding: 16, paddingBottom: 40, gap: 16, width: '100%', maxWidth: 640, alignSelf: 'center' },
  updated: { color: theme.muted, fontSize: 14 },
  section: { gap: 8 },
  title: { color: theme.text, fontSize: 20, fontWeight: '700' },
  text: { color: theme.text, fontSize: 16, lineHeight: 23 },
});
