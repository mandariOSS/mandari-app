/**
 * Kurze Rückmeldung nach einer Aktion („Gemerkt“, „Aufgabe angelegt“): unten über den Reitern, verschwindet nach
 * drei Sekunden. Bildschirmleser sagen den Text an. Für Fehler gibt es Hinweise in der Ansicht, nicht diese Meldung.
 */
import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/design/theme';
import { abstand, radius } from '@/design/tokens';

import { T } from './text';

type Meldung = { id: number; text: string };

let aktuell: Meldung | null = null;
let zaehler = 0;
let uhr: ReturnType<typeof setTimeout> | undefined;
const hoerer = new Set<() => void>();

function benachrichtigen() {
  for (const h of hoerer) h();
}

export function zeigeMeldung(text: string): void {
  zaehler += 1;
  aktuell = { id: zaehler, text };
  benachrichtigen();
  AccessibilityInfo.announceForAccessibility(text);
  clearTimeout(uhr);
  uhr = setTimeout(() => {
    aktuell = null;
    benachrichtigen();
  }, 3000);
}

function abonnieren(h: () => void) {
  hoerer.add(h);
  return () => {
    hoerer.delete(h);
  };
}

export function Meldungen() {
  const m = useSyncExternalStore(abonnieren, () => aktuell);
  const { f } = useTheme();
  const insets = useSafeAreaInsets();
  if (!m) return null;
  return (
    <View pointerEvents="none" style={[styles.ort, { bottom: insets.bottom + 76 }]}>
      <View style={[styles.meldung, { backgroundColor: f.text }]}>
        <T rolle="meta" style={{ color: f.inhalt }}>
          {m.text}
        </T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ort: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: abstand[4] },
  meldung: { maxWidth: 560, paddingHorizontal: abstand[4], paddingVertical: abstand[3], borderRadius: radius.gross },
});
