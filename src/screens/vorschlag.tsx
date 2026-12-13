/**
 * Tagesordnungspunkt für eine Fraktionssitzung vorschlagen (`work.factionagendaitem.propose`). Die Sitzungsleitung
 * nimmt ihn an oder lehnt ihn ab. Die App schlägt nur öffentliche Punkte vor: Nichtöffentliches gehört nicht in sie.
 */
import * as Crypto from 'expo-crypto';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import type { Fraktionssitzung } from '@/data/repo';
import { useAbfrage } from '@/data/abfrage';
import { workEintrag, workOrganisationen } from '@/data/repo';
import { Bereichsfarbe, useFensterklasse } from '@/design/theme';
import { abstand } from '@/design/tokens';
import { tag, zuDatum } from '@/lib/format';
import { ausgangSenden, befehlEinreihen } from '@/sync/ausgang';
import { Laden, Leer } from '@/ui/bausteine';
import { Button } from '@/ui/button';
import { Feld } from '@/ui/formular';
import { zeigeMeldung } from '@/ui/meldung';
import { Seite, Spalte } from '@/ui/seite';
import { T } from '@/ui/text';

export function VorschlagFormular({ sitzung }: { sitzung: string }) {
  const { rand } = useFensterklasse();
  const e = useAbfrage(() => workEintrag<Fraktionssitzung>('fraktionssitzung', sitzung), [], [sitzung]);
  const [titel, setTitel] = useState('');
  const [begruendung, setBegruendung] = useState('');
  const [versucht, setVersucht] = useState(false);
  if (e.laedt) return <Laden />;
  if (!e.daten) return <Leer titel="Fraktionssitzung nicht gefunden" />;
  const s = e.daten;
  const beginn = zuDatum(s.beginn);

  async function senden() {
    setVersucht(true);
    if (!titel.trim()) return;
    const adresse = (await workOrganisationen()).find((o) => o.kurzname === s.org)?.befehle;
    if (!adresse) return;
    await befehlEinreihen(
      adresse,
      'work.factionagendaitem.propose',
      { meeting: s.id, title: titel.trim(), description: begruendung.trim(), visibility: 'public' },
      `vorschlag:${Crypto.randomUUID()}`,
    );
    void ausgangSenden();
    router.back();
    zeigeMeldung('Vorschlag gesendet');
  }

  return (
    <Bereichsfarbe bereich="mandat">
      <Stack.Screen options={{ title: 'TOP vorschlagen' }} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Seite>
          <View style={{ paddingHorizontal: rand, paddingTop: abstand[4], paddingBottom: abstand[8] }}>
            <Spalte>
              <View style={{ gap: abstand[5] }}>
                <T rolle="meta" farbe="sekundaer">
                  Für {s.titel}
                  {beginn ? ` am ${tag(beginn)}` : ''}. Die Sitzungsleitung entscheidet, ob der Punkt auf die Tagesordnung kommt.
                </T>
                <Feld
                  beschriftung="Titel"
                  wert={titel}
                  onChange={setTitel}
                  max={500}
                  autoFocus
                  fehler={versucht && !titel.trim() ? 'Bitte einen Titel eingeben.' : null}
                />
                <Feld
                  beschriftung="Begründung"
                  wert={begruendung}
                  onChange={setBegruendung}
                  mehrzeilig
                  max={1000}
                  platzhalter="Optional: worum es geht und warum"
                />
                <View style={{ alignItems: 'flex-start' }}>
                  <Button variante="haupt" titel="Vorschlagen" onPress={senden} />
                </View>
              </View>
            </Spalte>
          </View>
        </Seite>
      </KeyboardAvoidingView>
    </Bereichsfarbe>
  );
}
