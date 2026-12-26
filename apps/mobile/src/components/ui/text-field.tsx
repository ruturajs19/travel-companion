import React from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { Radius, usePalette } from '@/constants/palette';

interface TextFieldProps extends TextInputProps {
  label?: string;
  error?: string;
  hint?: string;
}

export function TextField({
  label,
  error,
  hint,
  style,
  multiline,
  ...rest
}: TextFieldProps): React.ReactElement {
  const palette = usePalette();

  return (
    <View style={styles.wrapper}>
      {label ? (
        <Text style={[styles.label, { color: palette.foreground }]}>
          {label}
        </Text>
      ) : null}
      <TextInput
        placeholderTextColor={palette.mutedForeground}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        style={[
          styles.input,
          multiline ? styles.multiline : styles.singleLine,
          {
            color: palette.foreground,
            backgroundColor: palette.card,
            borderColor: error ? palette.danger : palette.border,
          },
          style,
        ]}
        {...rest}
      />
      {error ? (
        <Text style={[styles.error, { color: palette.danger }]}>{error}</Text>
      ) : hint ? (
        <Text style={[styles.hint, { color: palette.mutedForeground }]}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  singleLine: {
    height: 46,
  },
  multiline: {
    minHeight: 92,
    paddingTop: 12,
    paddingBottom: 12,
  },
  error: {
    fontSize: 12,
    fontWeight: '500',
  },
  hint: {
    fontSize: 12,
  },
});
