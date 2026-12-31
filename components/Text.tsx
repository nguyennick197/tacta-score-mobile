import { useRef, useState } from 'react';
import {
  Platform,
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

export const TextInput = Platform.OS === 'ios' ? IosTextInput : PlainInput;

function PlainInput({ style, ...props }: TextInputProps) {
  return <PlainTextInput {...props} style={[font, style]} />;
}

/**
 * On iOS, React Native 0.81's one-line field can lose a letter: it puts back the
 * previous text while the next letter is being added. Its `multiline` field does
 * not, so that is used here, and Return closes the keyboard as usual. A long text
 * wraps. The field does not grow by itself, so a hidden copy measures the text.
 *
 * It keeps its own text: use `defaultValue`, not `value`.
 */
function IosTextInput({
  style,
  defaultValue,
  onChangeText,
  selectTextOnFocus,
  ...props
}: Omit<TextInputProps, 'value' | 'onFocus'>) {
  const input = useRef<PlainTextInput>(null);
  const [text, setText] = useState(defaultValue ?? '');
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  const { fontSize = 14, minHeight, borderWidth = 0 } = StyleSheet.flatten(style) ?? {};
  const least = typeof minHeight === 'number' ? minHeight : 0;
  // `multiline` puts text at the top, so padding centers it.
  const padding = { paddingVertical: Math.max(0, (least - fontSize * 1.2) / 2 - borderWidth) };
  return (
    <>
      <PlainTextInput
        {...props}
        ref={input}
        defaultValue={defaultValue}
        multiline
        selectTextOnFocus={selectTextOnFocus}
        // Otherwise the cursor can start in front of the text.
        onFocus={() => {
          if (!selectTextOnFocus) input.current?.setSelection(text.length, text.length);
        }}
        submitBehavior="blurAndSubmit"
        onChangeText={(typed) => {
          // Pasted text can have several lines.
          const line = typed.replace(/\s*\n\s*/g, ' ');
          setText(line);
          onChangeText?.(line);
        }}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={[font, padding, style, { height: Math.max(least, height) }]}
      />
      <PlainText
        accessible={false}
        accessibilityElementsHidden
        pointerEvents="none"
        onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
        style={[font, padding, style, styles.copy, { width }]}>
        {text}
      </PlainText>
    </>
  );
}

const styles = StyleSheet.create({
  copy: { position: 'absolute', opacity: 0, flex: 0, minHeight: 0 },
});
