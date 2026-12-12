/**
 * Vorgänge: Vorlagen der Kommune und, für Angemeldete mit Work, die eigenen Anträge.
 */
import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { useAnmeldung } from '@/auth/konto';
import { useAbfrage } from '@/data/abfrage';
import { useKv } from '@/data/kv';
import { aktiveKommune, antraege, vorlagen } from '@/data/repo';
import { Bereichsfarbe, useFensterklasse, useTheme } from '@/design/theme';
import { abstand } from '@/design/tokens';
import { kurz } from '@/lib/format';
import { zuAntrag, zuVorlage } from '@/navigation/wege';
import { VorlagenZeile } from '@/screens/teile';
import { VorlageInhalt } from '@/screens/vorlage';
import { AntragInhalt } from '@/screens/work';
import { useAbgleich } from '@/sync/abgleich';
import { Laden, Leer, Segment, StatusPunkt, Suchfeld } from '@/ui/bausteine';
import { Zeile } from '@/ui/liste';

export default function Vorgaenge() {
  const { f } = useTheme();
  const { rand, klasse } = useFensterklasse();
  const { abgleichen, laeuft } = useAbgleich();
  const anmeldung = useAnmeldung();
  const workDa = useKv('work.verfuegbar') === '1' && !!anmeldung.lesen;
  const [ansicht, setAnsicht] = useState<'vorlagen' | 'antraege'>('vorlagen');
  const [filter, setFilter] = useState('');
  const [gewaehlt, setGewaehlt] = useState<string | null>(null);
  const kommune = useAbfrage(aktiveKommune, ['body', 'kv'], []).daten;
  const kid = kommune?.id ?? '';
  const vl = useAbfrage(() => (kid ? vorlagen(kid, null, 600) : Promise.resolve([])), ['paper'], [kid]);
  const anDaten = useAbfrage(antraege, ['work_item'], []).daten;
  const zeigtAntraege = workDa && ansicht === 'antraege';

  const gefiltert = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const quelle = vl.daten ?? [];
    if (!q) return quelle;
    return quelle.filter((v) => `${v.reference ?? ''} ${v.name ?? ''} ${v.paper_type ?? ''}`.toLowerCase().includes(q));
  }, [vl.daten, filter]);
  const antraegeGefiltert = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const an = anDaten ?? [];
    return q ? an.filter((a) => `${a.titel} ${a.art} ${a.status_text}`.toLowerCase().includes(q)) : an;
  }, [anDaten, filter]);

  const weit = klasse === 'weit';
  const auswahl = weit ? (gewaehlt ?? (zeigtAntraege ? antraegeGefiltert[0]?.id : gefiltert[0]?.id) ?? null) : null;

  const kopf = (
    <View style={{ paddingHorizontal: rand, paddingTop: abstand[3], paddingBottom: abstand[2], gap: abstand[3] }}>
      {workDa ? (
        <Segment
          beschriftung="Ansicht"
          optionen={[
            { wert: 'vorlagen', titel: 'Vorlagen' },
            { wert: 'antraege', titel: 'Deine Anträge' },
          ]}
          wert={ansicht}
          onChange={(w) => {
            setAnsicht(w);
            setGewaehlt(null);
          }}
        />
      ) : null}
      <Suchfeld
        wert={filter}
        onChange={setFilter}
        platzhalter={zeigtAntraege ? 'Anträge filtern' : 'Nach Titel oder Nummer filtern'}
        beschriftung="Liste filtern"
      />
    </View>
  );

  const liste = zeigtAntraege ? (
    <Bereichsfarbe bereich="mandat">
      <FlatList
        style={{ flex: 1, backgroundColor: f.inhalt }}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        data={antraegeGefiltert}
        keyExtractor={(a) => `${a.org}-${a.id}`}
        ListHeaderComponent={kopf}
        refreshing={laeuft}
        onRefresh={abgleichen}
        renderItem={({ item, index }) => (
          <Zeile
            titel={item.titel}
            untertitel={item.art}
            meta={`geändert ${kurz(item.geaendert_am)}`}
            hinten={<StatusPunkt ton="neutral" text={item.status_text || item.status} />}
            onPress={() => (weit ? setGewaehlt(item.id) : zuAntrag(item.id))}
            gewaehlt={item.id === auswahl}
            ohneLinie={index === antraegeGefiltert.length - 1}
            einzug={rand}
            titelZeilen={2}
          />
        )}
        ListEmptyComponent={<Leer titel="Keine Anträge" text="Anträge aus deinen Organisationen in Work erscheinen hier." />}
      />
    </Bereichsfarbe>
  ) : (
    <FlatList
      style={{ flex: 1, backgroundColor: f.inhalt }}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      data={gefiltert}
      keyExtractor={(v) => v.id}
      ListHeaderComponent={kopf}
      refreshing={laeuft}
      onRefresh={abgleichen}
      initialNumToRender={20}
      renderItem={({ item, index }) => (
        <VorlagenZeile
          v={item}
          onPress={() => (weit ? setGewaehlt(item.id) : zuVorlage(item.id))}
          gewaehlt={item.id === auswahl}
          ohneLinie={index === gefiltert.length - 1}
          einzug={rand}
        />
      )}
      ListEmptyComponent={
        vl.laedt ? <Laden /> : <Leer titel={filter ? 'Keine passende Vorlage' : 'Noch keine Vorlagen'} text={filter ? 'Die Suche unten findet auch Text aus Zusammenfassungen.' : undefined} />
      }
    />
  );

  if (!weit) return liste;
  return (
    <View style={[styles.zwei, { backgroundColor: f.inhalt }]}>
      <View style={[styles.links, { borderRightColor: f.linie }]}>{liste}</View>
      <View style={styles.rechts}>
        {auswahl ? zeigtAntraege ? <AntragInhalt key={auswahl} id={auswahl} /> : <VorlageInhalt key={auswahl} id={auswahl} /> : <Leer titel="Nichts gewählt" />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  zwei: { flex: 1, flexDirection: 'row' },
  links: { flex: 0.42, borderRightWidth: StyleSheet.hairlineWidth },
  rechts: { flex: 0.58 },
});
