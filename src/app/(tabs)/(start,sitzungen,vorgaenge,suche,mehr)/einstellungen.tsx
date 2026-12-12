import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { sperreMoeglich } from '@/auth/sperre';
import { kvSchreiben } from '@/data/db';
import { useKv } from '@/data/kv';
import { useFensterklasse, useTheme } from '@/design/theme';
import { abstand } from '@/design/tokens';
import { Abschnitt } from '@/ui/bausteine';
import { Seite, Spalte } from '@/ui/seite';
import { T } from '@/ui/text';

function Schalter({ id, titel, text, wert, onChange }: { id: string; titel: string; text: string; wert: boolean; onChange: (w: boolean) => void }) {
  const { f } = useTheme();
  const { rand } = useFensterklasse();
  return (
    <View style={[styles.zeile, { paddingHorizontal: rand }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <T rolle="zeile" nativeID={id}>
          {titel}
        </T>
        <T rolle="meta" farbe="sekundaer">
          {text}
        </T>
      </View>
      <Switch accessibilityLabelledBy={id} accessibilityLabel={titel} value={wert} onValueChange={onChange} trackColor={{ true: f.akzent, false: f.feldrand }} />
    </View>
  );
}

export default function Einstellungen() {
  const { rand } = useFensterklasse();
  const sperre = useKv('einstellung.sperre') === '1';
  const vorladen = useKv('einstellung.vorladen') !== '0';
  const [moeglich, setMoeglich] = useState(false);
  useEffect(() => {
    void sperreMoeglich().then(setMoeglich);
  }, []);
  return (
    <>
      <Stack.Screen options={{ title: 'Einstellungen' }} />
      <Seite>
        <Spalte breite={840}>
          <Abschnitt titel="Schutz">
            {moeglich ? (
              <Schalter
                id="sperre"
                titel="App-Sperre"
                text="Nach einer Minute im Hintergrund fragt die App nach Face ID, Fingerabdruck oder Geräte-PIN."
                wert={sperre}
                onChange={(w) => void kvSchreiben('einstellung.sperre', w ? '1' : '0')}
              />
            ) : (
              <T rolle="meta" farbe="sekundaer" style={{ paddingHorizontal: rand }}>
                Für die App-Sperre richte auf dem Gerät eine Displaysperre mit PIN, Face ID oder Fingerabdruck ein.
              </T>
            )}
          </Abschnitt>
          <Abschnitt titel="Offline">
            <Schalter
              id="vorladen"
              titel="Unterlagen vorab laden"
              text="Im WLAN lädt die App die Unterlagen der nächsten zwei Wochen für Gremien, denen du folgst."
              wert={vorladen}
              onChange={(w) => void kvSchreiben('einstellung.vorladen', w ? '1' : '0')}
            />
          </Abschnitt>
        </Spalte>
      </Seite>
    </>
  );
}

const styles = StyleSheet.create({
  zeile: { flexDirection: 'row', alignItems: 'center', gap: abstand[4], paddingVertical: abstand[3], minHeight: 56 },
});
