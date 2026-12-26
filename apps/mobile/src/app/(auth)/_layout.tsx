import { Stack } from 'expo-router';
import React from 'react';
import { usePalette } from '@/constants/palette';

export default function AuthLayout(): React.ReactElement {
  const palette = usePalette();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: palette.background },
      }}
    >
      <Stack.Screen name="sign-in" />
      <Stack.Screen name="sign-up" />
      <Stack.Screen name="auth/callback" />
    </Stack>
  );
}
