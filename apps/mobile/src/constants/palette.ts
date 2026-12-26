import { useColorScheme } from 'react-native';

export const BrandColors = {
  light: {
    background: '#FFFFFF',
    foreground: '#0A0A0A',
    card: '#FFFFFF',
    cardMuted: '#F8FAFC',
    muted: '#F4F4F5',
    mutedForeground: '#71717A',
    border: '#E4E4E7',
    primary: '#0D9488',
    primaryDark: '#0F766E',
    primaryForeground: '#FFFFFF',
    accent: '#F0FDFA',
    accentBorder: '#99F6E4',
    danger: '#DC2626',
    dangerBg: '#FEF2F2',
    warning: '#D97706',
    warningBg: '#FFFBEB',
    info: '#0284C7',
    infoBg: '#F0F9FF',
    evening: '#4F46E5',
    eveningBg: '#EEF2FF',
  },
  dark: {
    background: '#0A0A0A',
    foreground: '#FAFAFA',
    card: '#18181B',
    cardMuted: '#141417',
    muted: '#27272A',
    mutedForeground: '#A1A1AA',
    border: '#27272A',
    primary: '#14B8A6',
    primaryDark: '#0D9488',
    primaryForeground: '#042F2E',
    accent: '#042F2E',
    accentBorder: '#115E59',
    danger: '#F87171',
    dangerBg: '#450A0A',
    warning: '#FBBF24',
    warningBg: '#451A03',
    info: '#38BDF8',
    infoBg: '#082F49',
    evening: '#818CF8',
    eveningBg: '#1E1B4B',
  },
} as const;

export type AppPalette = (typeof BrandColors)[keyof typeof BrandColors];

export function usePalette(): AppPalette {
  const scheme = useColorScheme();
  return BrandColors[scheme === 'dark' ? 'dark' : 'light'];
}

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 999,
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;
