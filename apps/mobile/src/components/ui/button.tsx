import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Radius, usePalette } from '@/constants/palette';

type Variant = 'primary' | 'outline' | 'secondary' | 'danger' | 'ghost';
type Size = 'sm' | 'md' | 'lg';

interface ButtonProps extends Omit<PressableProps, 'style'> {
  title: string;
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  fullWidth?: boolean;
}

export function Button({
  title,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon,
  style,
  fullWidth = false,
  ...rest
}: ButtonProps): React.ReactElement {
  const palette = usePalette();
  const isDisabled = disabled || loading;

  const bgColor = (() => {
    switch (variant) {
      case 'primary':
        return palette.primary;
      case 'secondary':
        return palette.muted;
      case 'danger':
        return palette.danger;
      case 'outline':
        return palette.card;
      case 'ghost':
        return 'transparent';
    }
  })();

  const textColor = (() => {
    switch (variant) {
      case 'primary':
        return palette.primaryForeground;
      case 'danger':
        return '#FFFFFF';
      case 'secondary':
      case 'outline':
      case 'ghost':
        return palette.foreground;
    }
  })();

  const borderColor = variant === 'outline' ? palette.border : 'transparent';

  const height = size === 'sm' ? 36 : size === 'lg' ? 50 : 44;
  const fontSize = size === 'sm' ? 13 : size === 'lg' ? 16 : 14;
  const paddingHorizontal = size === 'sm' ? 12 : size === 'lg' ? 20 : 16;

  return (
    <Pressable
      accessibilityRole="button"
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.base,
        {
          height,
          paddingHorizontal,
          backgroundColor: bgColor,
          borderColor,
          borderWidth: variant === 'outline' ? 1 : 0,
          opacity: isDisabled ? 0.55 : pressed ? 0.85 : 1,
          alignSelf: fullWidth ? 'stretch' : 'auto',
        },
        style,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <>
          {icon}
          <Text style={[styles.label, { color: textColor, fontSize }]}>
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: Radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  label: {
    fontWeight: '600',
  },
});
