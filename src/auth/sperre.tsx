/**
 * App-Sperre (Face ID, Fingerabdruck oder Geräte-PIN) und Sichtschutz: Im App-Umschalter erscheint nur das Logo,
 * nie eine Vorlage oder eine Aufgabe. Die Sperre greift nach einer Minute im Hintergrund.
 */
import * as LocalAuthentication from 'expo-local-authentication';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';

import { kvLesen } from '@/data/db';
import { useTheme } from '@/design/theme';
import { abstand } from '@/design/tokens';
import { Button } from '@/ui/button';
import { Logo } from '@/ui/logo';
import { T } from '@/ui/text';

const SPERRE_NACH_MS = 60_000;

export async function sperreMoeglich(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  return (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.getEnrolledLevelAsync()) > 0;
}

export function Sperre({ children }: { children: ReactNode }) {
  const { f } = useTheme();
  const [verdeckt, setVerdeckt] = useState(false);
  const [gesperrt, setGesperrt] = useState(false);
  const imHintergrundSeit = useRef<number | null>(null);
  const pruefeLaeuft = useRef(false);

  const entsperren = useCallback(async () => {
    if (pruefeLaeuft.current) return;
    pruefeLaeuft.current = true;
    try {
      const r = await LocalAuthentication.authenticateAsync({
        promptMessage: 'mandari entsperren',
        cancelLabel: 'Abbrechen',
        disableDeviceFallback: false,
      });
      if (r.success) setGesperrt(false);
    } finally {
      pruefeLaeuft.current = false;
    }
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let aktiv = true;
    void kvLesen('einstellung.sperre').then((an) => {
      if (aktiv && an === '1') {
        setGesperrt(true);
        void entsperren();
      }
    });
    const ab = AppState.addEventListener('change', async (s) => {
      if (s === 'inactive' || s === 'background') {
        setVerdeckt(true);
        imHintergrundSeit.current ??= Date.now();
        return;
      }
      setVerdeckt(false);
      const seit = imHintergrundSeit.current;
      imHintergrundSeit.current = null;
      if (seit && Date.now() - seit > SPERRE_NACH_MS && (await kvLesen('einstellung.sperre')) === '1') {
        setGesperrt(true);
        void entsperren();
      }
    });
    return () => {
      aktiv = false;
      ab.remove();
    };
  }, [entsperren]);

  return (
    <View style={{ flex: 1 }}>
      {children}
      {verdeckt || gesperrt ? (
        <View style={[StyleSheet.absoluteFill, styles.decke, { backgroundColor: f.inhalt }]} accessibilityViewIsModal>
          <Logo groesse={44} />
          {gesperrt && !verdeckt ? (
            <View style={styles.knopf}>
              <T rolle="meta" farbe="sekundaer" style={{ textAlign: 'center' }}>
                Die App ist gesperrt.
              </T>
              <Button variante="haupt" titel="Entsperren" onPress={entsperren} />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  decke: { alignItems: 'center', justifyContent: 'center', gap: abstand[6], zIndex: 100 },
  knopf: { gap: abstand[3], alignItems: 'center' },
});
