import type { Stack } from 'expo-router';
import type { ComponentProps } from 'react';

import { useTheme } from '@/design/theme';
import { schrift } from '@/design/tokens';

type NativeStackNavigationOptions = Exclude<NonNullable<ComponentProps<typeof Stack.Screen>['options']>, (...args: never[]) => unknown>;

/** Kopfzeile der Stapel: ruhig, Titel halbfett, Zurück in Akzentfarbe. */
export function useKopf(): NativeStackNavigationOptions {
  const { f } = useTheme();
  return {
    headerStyle: { backgroundColor: f.grund },
    headerTintColor: f.akzentText,
    headerTitleStyle: { fontFamily: schrift.halbfett, color: f.text, fontSize: 17 },
    headerLargeTitleStyle: { fontFamily: schrift.fett, color: f.text },
    headerBackButtonDisplayMode: 'minimal',
    // Ohne Linie: Leiste und Seite gehen ineinander über wie in aktuellen System-Apps
    headerShadowVisible: false,
    contentStyle: { backgroundColor: f.grund },
  };
}
