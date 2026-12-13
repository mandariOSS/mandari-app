/**
 * Start: was als Nächstes ansteht. Oben (angemeldet) die eigenen Termine und Aufgaben aus Work, dann die
 * nächsten Sitzungen der gefolgten Gremien, dann neue Vorlagen. Keine Kacheln, keine Zahlenleisten.
 */
import { router, Stack } from 'expo-router';
import { View } from 'react-native';

import { useAnmeldung } from '@/auth/konto';
import { useAbfrage } from '@/data/abfrage';
import { useKv } from '@/data/kv';
import {
  aktiveKommune,
  aufgaben,
  fraktionssitzungenKommend,
  gefolgteGremien,
  gemerkt,
  sitzungenKommend,
  termineKommend,
  vorlagen,
} from '@/data/repo';
import { Bereichsfarbe, useFensterklasse } from '@/design/theme';
import { uhrzeit, wann, zuDatum } from '@/lib/format';
import { zuFraktionssitzung, zuSitzung, zuTermin, zuTreffer, zuVorlage } from '@/navigation/wege';
import { AufgabenZeile, SchreibHinweis } from '@/screens/work';
import { Datenstand } from '@/screens/status';
import { SitzungsZeile, VorlagenZeile } from '@/screens/teile';
import { useAbgleich } from '@/sync/abgleich';
import { Abschnitt, Kalenderblatt, Laden, Leer } from '@/ui/bausteine';
import { Zeile } from '@/ui/liste';
import { Nebeneinander, Seite } from '@/ui/seite';

const MERK_ART: Record<string, string> = { sitzung: 'Sitzung', vorlage: 'Vorlage', top: 'Tagesordnungspunkt' };

export default function Start() {
  const { rand, klasse } = useFensterklasse();
  const { abgleichen, laeuft } = useAbgleich();
  const kommune = useAbfrage(aktiveKommune, ['body', 'kv'], []).daten;
  const kid = kommune?.id ?? '';
  const gefolgt = useAbfrage(() => (kid ? gefolgteGremien(kid) : Promise.resolve([])), ['bookmark'], [kid]).daten ?? [];
  const nurGefolgte = gefolgt.map((g) => g.ref);
  const sitzungen = useAbfrage(
    () => (kid ? sitzungenKommend(kid, nurGefolgte.length ? nurGefolgte : undefined, 6) : Promise.resolve([])),
    ['meeting', 'meeting_organization', 'bookmark'],
    [kid, nurGefolgte.join()],
  );
  const neue = useAbfrage(() => (kid ? vorlagen(kid, null, 5) : Promise.resolve([])), ['paper'], [kid]).daten ?? [];
  const anmeldung = useAnmeldung();
  const workDa = useKv('work.verfuegbar') === '1' && !!anmeldung.lesen;

  const merk = (useAbfrage(gemerkt, ['bookmark'], []).daten ?? []).filter((m) => m.art !== 'gremium');

  const leer = !sitzungen.daten?.length && !neue.length;
  const sitzungsAbschnitt = (
    <Abschnitt
      titel={nurGefolgte.length ? 'Sitzungen deiner Gremien' : 'Nächste Sitzungen'}
      aktion={{ titel: 'Alle', onPress: () => router.navigate('/(tabs)/(sitzungen)/sitzungen') }}
    >
      {sitzungen.daten?.length ? (
        sitzungen.daten.map((s, i) => (
          <SitzungsZeile key={s.id} s={s} mitTag onPress={() => zuSitzung(s.id)} ohneLinie={i === (sitzungen.daten?.length ?? 0) - 1 && !!nurGefolgte.length} einzug={rand} />
        ))
      ) : (
        <Zeile titel="Keine angekündigten Sitzungen" untertitel={nurGefolgte.length ? 'in den Gremien, denen du folgst' : null} einzug={rand} />
      )}
      {!nurGefolgte.length ? (
        <Zeile titel="Gremien auswählen" untertitel="Folge den Gremien, die dich interessieren" onPress={() => router.push('/gremien')} ohneLinie einzug={rand} pfeil />
      ) : null}
    </Abschnitt>
  );
  const merkAbschnitt = merk.length ? (
    <Abschnitt titel="Gemerkt" aktion={merk.length > 3 ? { titel: 'Alle', onPress: () => router.push('/gemerkt') } : undefined}>
      {merk.slice(0, 3).map((m, i) => (
        <Zeile
          key={m.ref}
          titel={m.titel}
          untertitel={[MERK_ART[m.art] ?? null, m.untertitel].filter(Boolean).join(', ') || null}
          onPress={() => zuTreffer(m.art, m.ref)}
          ohneLinie={i === Math.min(merk.length, 3) - 1}
          einzug={rand}
          titelZeilen={2}
          untertitelZeilen={1}
        />
      ))}
    </Abschnitt>
  ) : null;
  const vorlagenAbschnitt = neue.length ? (
    <Abschnitt titel="Neue Vorlagen" aktion={{ titel: 'Alle', onPress: () => router.navigate('/(tabs)/(vorgaenge)/vorgaenge') }}>
      {neue.map((v, i) => (
        <VorlagenZeile key={v.id} v={v} onPress={() => zuVorlage(v.id)} ohneLinie={i === neue.length - 1} einzug={rand} />
      ))}
    </Abschnitt>
  ) : null;

  return (
    <>
      <Stack.Screen options={{ title: kommune?.display_name ?? 'Start' }} />
      <Seite onRefresh={abgleichen} aktualisiert={laeuft}>
        <Datenstand />
        {leer && (laeuft || sitzungen.laedt) ? (
          <Laden text={kommune ? `Die Daten von ${kommune.display_name} werden geladen. Beim ersten Mal dauert das etwas.` : undefined} />
        ) : leer ? (
          <Leer titel="Noch keine Daten" text="Zieh nach unten, um abzugleichen." />
        ) : klasse === 'weit' ? (
          <Nebeneinander
            verhaeltnis={0.55}
            links={
              <View>
                {workDa ? <Mandat /> : null}
                {sitzungsAbschnitt}
              </View>
            }
            rechts={
              <View>
                {merkAbschnitt}
                {vorlagenAbschnitt}
              </View>
            }
          />
        ) : (
          <View>
            {workDa ? <Mandat /> : null}
            {sitzungsAbschnitt}
            {merkAbschnitt}
            {vorlagenAbschnitt}
          </View>
        )}
      </Seite>
    </>
  );
}

function Mandat() {
  const { rand } = useFensterklasse();
  const fs = useAbfrage(fraktionssitzungenKommend, ['work_item'], []).daten ?? [];
  const tm = useAbfrage(termineKommend, ['work_item'], []).daten ?? [];
  const offen = (useAbfrage(aufgaben, ['work_item'], []).daten ?? []).filter((a) => !a.erledigt);
  const termine = [
    ...fs.map((s) => ({ art: 'fs' as const, id: s.id, titel: s.titel, beginn: s.beginn, ort: s.ort, abgesagt: s.abgesagt })),
    ...tm.filter((t) => !t.fraktionssitzung).map((t) => ({ art: 'termin' as const, id: t.id, titel: t.titel, beginn: t.beginn, ort: t.ort, abgesagt: false })),
  ]
    .sort((a, b) => a.beginn.localeCompare(b.beginn))
    .slice(0, 4);
  return (
    <Bereichsfarbe bereich="mandat">
      <View style={{ paddingHorizontal: rand, paddingTop: 12 }}>
        <SchreibHinweis />
      </View>
      {termine.length ? (
        <Abschnitt titel="Deine nächsten Termine">
          {termine.map((t, i) => {
            const d = zuDatum(t.beginn);
            return (
              <Zeile
                key={`${t.art}-${t.id}`}
                titel={t.titel}
                untertitel={[d ? wann(d) : null, d ? uhrzeit(d) : null, t.ort].filter(Boolean).join(', ') || null}
                vorne={d ? <Kalenderblatt datum={d} abgesagt={t.abgesagt} /> : null}
                onPress={() => (t.art === 'fs' ? zuFraktionssitzung(t.id) : zuTermin(t.id))}
                ohneLinie={i === termine.length - 1}
                einzug={rand}
              />
            );
          })}
        </Abschnitt>
      ) : null}
      {offen.length ? (
        <Abschnitt titel="Offene Aufgaben" aktion={offen.length > 4 ? { titel: 'Alle', onPress: () => router.push('/aufgaben') } : undefined}>
          {offen.slice(0, 4).map((a, i) => (
            <AufgabenZeile key={`${a.org}-${a.id}`} a={a} ohneLinie={i === Math.min(offen.length, 4) - 1} />
          ))}
        </Abschnitt>
      ) : null}
    </Bereichsfarbe>
  );
}
