import { Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, View } from 'react-native';

import { useAbfrage } from '@/data/abfrage';
import { alle, ausfuehren, melden } from '@/data/db';
import { sitzungenOffline } from '@/data/repo';
import { useFensterklasse } from '@/design/theme';
import { abstand } from '@/design/tokens';
import { groesse } from '@/lib/format';
import { zuSitzung } from '@/navigation/wege';
import { SitzungsZeile } from '@/screens/teile';
import { useAbgleich } from '@/sync/abgleich';
import { alleDateienLoeschen, freierSpeicher, speicherBelegt } from '@/sync/dateien';
import { Abschnitt, Beschreibung } from '@/ui/bausteine';
import { Button } from '@/ui/button';
import { Seite, Spalte } from '@/ui/seite';
import { T } from '@/ui/text';

async function zaehlen() {
  const z = await alle<{ art: string; n: number }>(
    "SELECT 'sitzungen' AS art, COUNT(*) AS n FROM meeting UNION ALL SELECT 'vorlagen', COUNT(*) FROM paper UNION ALL SELECT 'tops', COUNT(*) FROM agenda_item",
  );
  return Object.fromEntries(z.map((r) => [r.art, r.n])) as Record<string, number>;
}

export default function Speicher() {
  const { rand } = useFensterklasse();
  const { abgleichen } = useAbgleich();
  const belegt = useAbfrage(speicherBelegt, ['file'], []).daten;
  const anzahl = useAbfrage(zaehlen, ['meeting', 'paper', 'agenda_item'], []).daten;
  const offline = useAbfrage(sitzungenOffline, ['meeting'], []).daten;
  const [neu, setNeu] = useState(false);
  const frei = freierSpeicher();

  function fragen(titel: string, text: string, knopf: string, los: () => Promise<void>) {
    if (Platform.OS === 'web') return void los();
    Alert.alert(titel, text, [
      { text: 'Abbrechen', style: 'cancel' },
      { text: knopf, style: 'destructive', onPress: () => void los() },
    ]);
  }

  return (
    <>
      <Stack.Screen options={{ title: 'Offline und Speicher' }} />
      <Seite>
        <View style={{ paddingHorizontal: rand, paddingTop: abstand[4] }}>
          <Spalte>
            <T rolle="text" farbe="sekundaer">
              Sitzungen, Tagesordnungen und Vorlagen liegen immer auf dem Gerät. Unterlagen (PDF) lädt die App, wenn du sie
              öffnest oder eine Sitzung offline speicherst, und für gefolgte Gremien im WLAN vorab.
            </T>
          </Spalte>
        </View>
        {Platform.OS !== 'web' ? (
          <Abschnitt titel="Offline gespeicherte Sitzungen" text={!offline?.length}>
            {offline?.length ? (
              offline.map((s, i) => (
                <SitzungsZeile key={s.id} s={s} onPress={() => zuSitzung(s.id)} ohneLinie={i === offline.length - 1} einzug={rand} mitTag />
              ))
            ) : (
              <View style={{ paddingHorizontal: rand }}>
                <Spalte>
                  <T rolle="text" farbe="sekundaer">
                    Noch keine. Öffne eine Sitzung und tippe bei den Unterlagen auf „Offline speichern“.
                  </T>
                </Spalte>
              </View>
            )}
          </Abschnitt>
        ) : null}
        <Abschnitt titel="Belegt" text>
          <View style={{ paddingHorizontal: rand }}>
            <Spalte>
              <Beschreibung
                eintraege={[
                  ['Unterlagen', belegt ? `${belegt.dateien} Dateien, ${groesse(belegt.bytes) || '0 KB'}` : null],
                  ['Sitzungen', anzahl ? String(anzahl.sitzungen ?? 0) : null],
                  ['Tagesordnungspunkte', anzahl ? String(anzahl.tops ?? 0) : null],
                  ['Vorlagen', anzahl ? String(anzahl.vorlagen ?? 0) : null],
                  ['Frei auf dem Gerät', frei ? groesse(frei) : null],
                ]}
              />
            </Spalte>
          </View>
        </Abschnitt>
        <Abschnitt titel="Aufräumen" text>
          <View style={{ paddingHorizontal: rand, gap: abstand[3], alignItems: 'flex-start' }}>
            <Button
              variante="zweit"
              titel="Geladene Unterlagen löschen"
              deaktiviert={!belegt?.dateien}
              onPress={() =>
                fragen('Unterlagen löschen?', 'Alle geladenen PDF-Dateien werden vom Gerät gelöscht. Du kannst sie jederzeit neu laden.', 'Löschen', alleDateienLoeschen)
              }
            />
            <Button
              variante="zweit"
              titel="Ratsdaten neu laden"
              laedt={neu}
              onPress={() =>
                fragen('Ratsdaten neu laden?', 'Die App lädt Sitzungen und Vorlagen deiner Kommunen vollständig neu. Merkliste und Notizen bleiben.', 'Neu laden', async () => {
                  setNeu(true);
                  await ausfuehren("DELETE FROM kv WHERE key LIKE 'stand.%'");
                  melden('kv');
                  await abgleichen();
                  setNeu(false);
                })
              }
            />
          </View>
        </Abschnitt>
      </Seite>
    </>
  );
}
