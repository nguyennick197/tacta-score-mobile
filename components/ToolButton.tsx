import { Pressable, StyleSheet } from 'react-native';

import { Text } from '@/components/Text';
import { theme } from '@/lib/theme';

interface Props {
  title: string;
  /** Read aloud instead of the title, where that is not clear on its own. */
  label?: string;
  onPress: () => void;
  disabled?: boolean;
  active?: boolean;
}

/** Compact button for editing actions; several fit side by side. */
export function ToolButton({ title, label, onPress, disabled, active }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, selected: !!active }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        active && { backgroundColor: theme.text },
        (pressed || disabled) && { opacity: disabled ? 0.35 : 0.7 },
      ]}>
      <Text style={[styles.text, active && { color: theme.bg }]} numberOfLines={1} adjustsFontSizeToFit>
        {title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: theme.line,
  },
  text: { color: theme.text, fontSize: 15, fontWeight: '700' },
});
