import { DarkTheme, DefaultTheme, ThemeProvider as NavigationsTheme } from 'expo-router';
import { createContext, type ReactNode, use, useMemo } from 'react';
import { useColorScheme, useWindowDimensions } from 'react-native';

import { type Bereich, breite, type Farben, farben, type Schema } from './tokens';

type Theme = {
  schema: Schema;
  bereich: Bereich;
  f: Farben;
};

const ThemeContext = createContext<Theme | null>(null);

/** Setzt Farbschema (nach System) und Bereich (Bürger oder Mandat) für alles darunter. */
export function ThemeProvider({ bereich, children }: { bereich: Bereich; children: ReactNode }) {
  const system = useColorScheme();
  const schema: Schema = system === 'dark' ? 'dunkel' : 'hell';
  const wert = useMemo(() => ({ schema, bereich, f: farben(schema, bereich) }), [schema, bereich]);
  // Die Navigation (Kopflinie, Hintergrund beim Übergang, Tab-Leiste) nimmt dieselben Farben.
  const navigation = useMemo(() => {
    const basis = schema === 'dunkel' ? DarkTheme : DefaultTheme;
    const f = wert.f;
    return {
      ...basis,
      colors: { ...basis.colors, primary: f.akzent, background: f.inhalt, card: f.inhalt, text: f.text, border: f.linie, notification: f.fehler.text },
    };
  }, [schema, wert.f]);
  return (
    <NavigationsTheme value={navigation}>
      <ThemeContext value={wert}>{children}</ThemeContext>
    </NavigationsTheme>
  );
}

/** Ein Abschnitt in einem anderen Bereich (z. B. Mandatsinhalte auf dem Startbildschirm). */
export function Bereichsfarbe({ bereich, children }: { bereich: Bereich; children: ReactNode }) {
  const aussen = useTheme();
  const wert = useMemo(() => ({ ...aussen, bereich, f: farben(aussen.schema, bereich) }), [aussen, bereich]);
  return <ThemeContext value={wert}>{children}</ThemeContext>;
}

export function useTheme(): Theme {
  const t = use(ThemeContext);
  if (!t) throw new Error('useTheme außerhalb von ThemeProvider');
  return t;
}

export type Fensterklasse = 'kompakt' | 'mittel' | 'weit';

/** Fensterklasse nach Breite (nicht nach Gerät): iPad-Fenster und Android-Tablets skalieren frei. */
export function useFensterklasse(): { klasse: Fensterklasse; breite: number; rand: number } {
  const { width } = useWindowDimensions();
  const klasse: Fensterklasse = width >= breite.weit ? 'weit' : width >= breite.mittel ? 'mittel' : 'kompakt';
  return { klasse, breite: width, rand: klasse === 'kompakt' ? 16 : 24 };
}
