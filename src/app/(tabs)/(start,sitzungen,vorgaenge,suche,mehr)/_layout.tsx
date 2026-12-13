/**
 * Ein Stapel je Tab. Detailansichten (Sitzung, TOP, Vorlage, Gremium, Work) gibt es in jedem Tab; man bleibt
 * beim Weiterklicken im Tab, aus dem man kam.
 */
import { Stack } from 'expo-router';
import { Platform } from 'react-native';

import { useTheme } from '@/design/theme';
import { useKopf } from '@/navigation/kopf';

export const unstable_settings = {
  anchor: 'index',
  sitzungen: { anchor: 'sitzungen' },
  vorgaenge: { anchor: 'vorgaenge' },
  suche: { anchor: 'suche' },
  mehr: { anchor: 'mehr' },
};

const WURZEL: Record<string, { name: string; titel: string }> = {
  '(start)': { name: 'index', titel: 'Start' },
  '(sitzungen)': { name: 'sitzungen', titel: 'Sitzungen' },
  '(vorgaenge)': { name: 'vorgaenge', titel: 'Vorgänge' },
  '(suche)': { name: 'suche', titel: 'Suche' },
  '(mehr)': { name: 'mehr', titel: 'Mehr' },
};

/** Reiter mit einer durchgehenden Liste: Kopfleiste in der Farbe der Liste statt auf dem Seitengrund. */
const LISTEN = new Set(['(sitzungen)', '(vorgaenge)', '(suche)']);

export default function TabStapel({ segment }: { segment: string }) {
  const kopf = useKopf();
  const { f } = useTheme();
  const wurzel = WURZEL[segment] ?? WURZEL['(start)'];
  const liste = LISTEN.has(segment);
  return (
    <Stack screenOptions={kopf}>
      <Stack.Screen
        name={wurzel.name}
        options={{
          title: wurzel.titel,
          headerLargeTitle: Platform.OS === 'ios',
          headerTransparent: false,
          ...(liste ? { headerStyle: { backgroundColor: f.karte }, contentStyle: { backgroundColor: f.karte } } : null),
        }}
      />
    </Stack>
  );
}
