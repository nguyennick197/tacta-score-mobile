import { Pressable, StyleSheet } from 'react-native';

import { Text } from '@/components/Text';
import { theme } from '@/lib/theme';

interface Props {
  title: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
}

export function Button({ title, onPress, primary, disabled }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        primary && styles.primary,
        (pressed || disabled) && { opacity: disabled ? 0.35 : 0.7 },
      ]}>
      <Text style={[styles.text, primary && { color: theme.bg }]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
    borderWidth: 2,
    borderColor: theme.text,
  },
  primary: { backgroundColor: theme.text },
  text: { color: theme.text, fontSize: 17, fontWeight: '700' },
});
