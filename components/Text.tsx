import {
  StyleSheet,
  Text as PlainText,
  TextInput as PlainTextInput,
  type TextInputProps,
  type TextProps,
} from 'react-native';

import { theme } from '@/lib/theme';

const font = { fontFamily: theme.font };

/** Text in the app's own lettering. The font has two weights: regular and '700'. */
export function Text({ style, ...props }: TextProps) {
  // At its default line height, iOS cuts off the top of this font's letters.
  const { fontSize = 14, lineHeight = Math.ceil(fontSize * 1.3) } = StyleSheet.flatten(style) ?? {};
  return <PlainText {...props} style={[font, style, { lineHeight }]} />;
}

export const TextInput = ({ style, ...props }: TextInputProps) => (
  <PlainTextInput {...props} style={[font, style]} />
);
