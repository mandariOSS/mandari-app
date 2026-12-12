import type { Stack } from 'expo-router';
import type { ComponentProps } from 'react';
import { Platform } from 'react-native';

import { useTheme } from '@/design/theme';
import { schrift } from '@/design/tokens';

type NativeStackNavigationOptions = Exclude<NonNullable<ComponentProps<typeof Stack.Screen>['options']>, (...args: never[]) => unknown>;

/** Kopfzeile der Stapel: ruhig, Titel halbfett, Zurück in Akzentfarbe. */
export function useKopf(): NativeStackNavigationOptions {
  const { f } = useTheme();
  return {
    headerStyle: { backgroundColor: f.inhalt },
    headerTintColor: f.akzentText,
    headerTitleStyle: { fontFamily: schrift.halbfett, color: f.text, fontSize: 17 },
    headerLargeTitleStyle: { fontFamily: schrift.fett, color: f.text },
    headerBackButtonDisplayMode: 'minimal',
    headerShadowVisible: Platform.OS !== 'ios',
    contentStyle: { backgroundColor: f.inhalt },
  };
}
