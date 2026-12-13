import { Stack } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, Platform, View } from 'react-native';

import { kommunenLesen } from '@/api/oparl';
import type { OParlKommuneEintrag } from '@/api/typen';
import { useAbfrage } from '@/data/abfrage';
import { useFaehigkeiten, useKv } from '@/data/kv';
import { aktiveKommune, kommunen, kommuneWaehlen } from '@/data/repo';
import { useFensterklasse, useTheme } from '@/design/theme';
import { abstand } from '@/design/tokens';
import { vorZeit } from '@/lib/format';
import { useAbgleich } from '@/sync/abgleich';
import { kommuneEntfernen, kommuneFolgen } from '@/sync/kommune';
import { Abschnitt, Hinweis, Laden, StatusPunkt } from '@/ui/bausteine';
import { Button } from '@/ui/button';
import { Zeile } from '@/ui/liste';
import { Seite, Spalte } from '@/ui/seite';
import { T } from '@/ui/text';

export default function Kommunen() {
  const { f } = useTheme();
  const { rand } = useFensterklasse();
  const ks = useAbfrage(kommunen, ['body'], []).daten ?? [];
  const aktiv = useAbfrage(aktiveKommune, ['body', 'kv'], []).daten;
  const faeh = useFaehigkeiten();
  const server = useKv('server');
  const { abgleichen } = useAbgleich();
  const [hinzufuegen, setHinzufuegen] = useState(false);
  const [angebot, setAngebot] = useState<OParlKommuneEintrag[] | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);

  useEffect(() => {
    if (!hinzufuegen || !faeh) return;
    kommunenLesen(faeh.oparl).then(setAngebot, (e: unknown) => setFehler(e instanceof Error ? e.message : String(e)));
  }, [hinzufuegen, faeh]);

  function entfernen(id: string, name: string) {
    const los = async () => {
      await kommuneEntfernen(id);
      const rest = await kommunen();
      if (rest[0]) await kommuneWaehlen(rest[0].id);
    };
    if (Platform.OS === 'web') return void los();
    Alert.alert(`${name} entfernen?`, 'Sitzungen, Vorlagen und geladene Unterlagen dieser Kommune werden vom Gerät gelöscht.', [
      { text: 'Abbrechen', style: 'cancel' },
      { text: 'Entfernen', style: 'destructive', onPress: () => void los() },
    ]);
  }

  const gefolgt = new Set(ks.map((k) => k.id));
  return (
    <>
      <Stack.Screen options={{ title: 'Kommunen' }} />
      <Seite>
        <Spalte breite={840}>
          <Abschnitt titel="Auf diesem Gerät">
            {ks.map((k, i) => (
              <Zeile
                key={k.id}
                titel={k.display_name}
                untertitel={k.sync_state === 'laeuft' ? 'Abgleich läuft' : k.sync_state === 'fehler' ? `Abgleich fehlgeschlagen: ${k.sync_error ?? ''}` : `Stand ${vorZeit(k.synced_at)}`}
                vorne={k.id === aktiv?.id ? <Check size={20} color={f.akzentText} /> : <View style={{ width: 20 }} />}
                hinten={ks.length > 1 ? <Button variante="still" titel="Entfernen" onPress={() => entfernen(k.id, k.display_name)} /> : undefined}
                onPress={() => kommuneWaehlen(k.id)}
                beschriftung={`${k.display_name}${k.id === aktiv?.id ? ', angezeigt' : ''}`}
                ohneLinie={i === ks.length - 1}
                einzug={rand}
              />
            ))}
            {ks.length > 1 ? (
              <T rolle="klein" farbe="leise" style={{ paddingHorizontal: rand, paddingTop: abstand[2] }}>
                Die markierte Kommune zeigen Start, Sitzungen und Vorgänge. Die Suche findet in allen.
              </T>
            ) : null}
          </Abschnitt>
          <Abschnitt titel="Weitere Kommune" frei={!hinzufuegen || !!fehler || !angebot}>
            {!hinzufuegen ? (
              <View style={{ paddingHorizontal: rand, alignItems: 'flex-start' }}>
                <Button variante="zweit" titel="Kommune hinzufügen" onPress={() => setHinzufuegen(true)} />
              </View>
            ) : fehler ? (
              <Hinweis ton="warnung" titel="Liste nicht erreichbar" text={fehler} style={{ marginHorizontal: rand }} />
            ) : !angebot ? (
              <Laden />
            ) : (
              angebot
                .filter((k) => !gefolgt.has(k.body))
                .map((k) => (
                  <Zeile
                    key={k.body}
                    titel={k.displayName ?? k.name}
                    onPress={async () => {
                      if (!server) return;
                      await kommuneFolgen(server, {
                        body: k.body,
                        name: k.name,
                        displayName: k.displayName ?? undefined,
                        slug: k.slug ?? undefined,
                        ags: k.ags ?? undefined,
                        paper: k.paper,
                        meeting: k.meeting,
                        organization: k.organization,
                        person: k.person ?? undefined,
                        web: k.web ?? undefined,
                      });
                      setHinzufuegen(false);
                      void abgleichen();
                    }}
                    einzug={rand}
                  />
                ))
            )}
          </Abschnitt>
          {ks.some((k) => k.sync_state === 'laeuft') ? (
            <View style={{ paddingHorizontal: rand }}>
              <StatusPunkt ton="akzent" text="Abgleich läuft" />
            </View>
          ) : null}
        </Spalte>
      </Seite>
    </>
  );
}
