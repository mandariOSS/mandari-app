/**
 * Abwesenheit in Work eintragen (`work.absence.create`): Zeitraum, Grund, auf Wunsch die Fraktionssitzungen der
 * Zeit absagen. Eine Stellvertretung wählt man in Work selbst; dafür fehlt der App noch die Liste der Mitglieder.
 */
import * as Crypto from 'expo-crypto';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { useAbfrage } from '@/data/abfrage';
import { workOrganisationen } from '@/data/repo';
import { Bereichsfarbe, useFensterklasse } from '@/design/theme';
import { abstand } from '@/design/tokens';
import { inTagen } from '@/lib/format';
import { ausgangSenden, befehlEinreihen } from '@/sync/ausgang';
import { Leer, Segment } from '@/ui/bausteine';
import { Button } from '@/ui/button';
import { DatumWahl, Feld, Schalter } from '@/ui/formular';
import { zeigeMeldung } from '@/ui/meldung';
import { Seite, Spalte } from '@/ui/seite';
import { T } from '@/ui/text';

export function AbwesenheitFormular() {
  const { rand } = useFensterklasse();
  const orgs = (useAbfrage(workOrganisationen, ['work_org'], []).daten ?? []).filter((o) => !!o.befehle && !o.gast);
  const [org, setOrg] = useState<string | null>(null);
  const [von, setVon] = useState<string | null>(inTagen(0));
  const [bis, setBis] = useState<string | null>(inTagen(0));
  const [grund, setGrund] = useState('');
  const [absagen, setAbsagen] = useState(true);
  const [versucht, setVersucht] = useState(false);
  if (!orgs.length) return <Leer titel="Keine Organisation in Work" text="Abwesenheiten gelten für eine Fraktion oder Organisation in Work." />;
  const gewaehlt = org ?? orgs[0].kurzname;
  const bisFehler = versucht && von && bis && bis < von ? 'Das Ende liegt vor dem Beginn.' : versucht && !bis ? 'Bitte ein Datum wählen.' : null;
  const vonFehler = versucht && !von ? 'Bitte ein Datum wählen.' : null;

  async function eintragen() {
    setVersucht(true);
    if (!von || !bis || bis < von) return;
    const adresse = orgs.find((o) => o.kurzname === gewaehlt)?.befehle;
    if (!adresse) return;
    await befehlEinreihen(
      adresse,
      'work.absence.create',
      { start_date: von, end_date: bis, reason: grund.trim(), auto_decline_meetings: absagen },
      `abwesenheit:${Crypto.randomUUID()}`,
    );
    void ausgangSenden();
    router.back();
    zeigeMeldung('Abwesenheit eingetragen');
  }

  return (
    <Bereichsfarbe bereich="mandat">
      <Stack.Screen options={{ title: 'Abwesenheit' }} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Seite>
          <View style={{ paddingHorizontal: rand, paddingTop: abstand[4], paddingBottom: abstand[8] }}>
            <Spalte>
              <View style={{ gap: abstand[5] }}>
                {orgs.length > 1 ? (
                  <View style={{ gap: abstand[1] }}>
                    <T rolle="meta" farbe="sekundaer">
                      Organisation
                    </T>
                    <Segment beschriftung="Organisation" optionen={orgs.map((o) => ({ wert: o.kurzname, titel: o.name }))} wert={gewaehlt} onChange={setOrg} />
                  </View>
                ) : null}
                <DatumWahl beschriftung="Von" wert={von} onChange={setVon} fehler={vonFehler} />
                <DatumWahl beschriftung="Bis" wert={bis} onChange={setBis} fehler={bisFehler} />
                <Feld beschriftung="Grund" wert={grund} onChange={setGrund} max={500} platzhalter="Optional, etwa Urlaub" />
                <Schalter
                  beschriftung="Fraktionssitzungen absagen"
                  text="Sitzungen in diesem Zeitraum gelten als entschuldigt."
                  wert={absagen}
                  onChange={setAbsagen}
                />
                <View style={{ alignItems: 'flex-start' }}>
                  <Button variante="haupt" titel="Eintragen" onPress={eintragen} />
                </View>
              </View>
            </Spalte>
          </View>
        </Seite>
      </KeyboardAvoidingView>
    </Bereichsfarbe>
  );
}
