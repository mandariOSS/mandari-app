/**
 * Sitzungen nach Monaten. Ab 840 dp Liste und Sitzung nebeneinander; schmaler öffnet die Sitzung als eigene Seite.
 */
import { useMemo, useState } from 'react';
import { SectionList, StyleSheet, Switch, View } from 'react-native';

import { useAbfrage } from '@/data/abfrage';
import { aktiveKommune, gefolgteGremien, type SitzungZeile, sitzungenKommend, sitzungenVergangen } from '@/data/repo';
import { useFensterklasse, useTheme } from '@/design/theme';
import { abstand, schrift } from '@/design/tokens';
import { monat, zuDatum } from '@/lib/format';
import { zuSitzung } from '@/navigation/wege';
import { SitzungInhalt } from '@/screens/sitzung';
import { SitzungsZeile } from '@/screens/teile';
import { useAbgleich } from '@/sync/abgleich';
import { Laden, Leer, Segment } from '@/ui/bausteine';
import { T } from '@/ui/text';

export default function Sitzungen() {
  const { f } = useTheme();
  const { rand, klasse } = useFensterklasse();
  const { abgleichen, laeuft } = useAbgleich();
  const [zeit, setZeit] = useState<'kommend' | 'vergangen'>('kommend');
  const [nurMeine, setNurMeine] = useState(false);
  const [gewaehlt, setGewaehlt] = useState<string | null>(null);
  const kommune = useAbfrage(aktiveKommune, ['body', 'kv'], []).daten;
  const kid = kommune?.id ?? '';
  const gefolgt = (useAbfrage(() => (kid ? gefolgteGremien(kid) : Promise.resolve([])), ['bookmark'], [kid]).daten ?? []).map((g) => g.ref);
  const liste = useAbfrage(
    () =>
      kid
        ? zeit === 'kommend'
          ? sitzungenKommend(kid, nurMeine && gefolgt.length ? gefolgt : undefined)
          : sitzungenVergangen(kid, 150)
        : Promise.resolve([] as SitzungZeile[]),
    ['meeting', 'meeting_organization', 'bookmark'],
    [kid, zeit, nurMeine, gefolgt.join()],
  );

  const abschnitte = useMemo(() => {
    const gruppen = new Map<string, SitzungZeile[]>();
    for (const s of liste.daten ?? []) {
      const d = zuDatum(s.start);
      const k = d ? monat(d) : 'Ohne Datum';
      const g = gruppen.get(k) ?? [];
      g.push(s);
      gruppen.set(k, g);
    }
    return [...gruppen.entries()].map(([title, data]) => ({ title, data }));
  }, [liste.daten]);

  const weit = klasse === 'weit';
  const auswahl = weit ? (gewaehlt ?? liste.daten?.[0]?.id ?? null) : null;

  const kopf = (
    <View style={{ paddingHorizontal: rand, paddingTop: abstand[3], paddingBottom: abstand[2], gap: abstand[3] }}>
      <Segment
        beschriftung="Zeitraum"
        optionen={[
          { wert: 'kommend', titel: 'Kommende' },
          { wert: 'vergangen', titel: 'Vergangene' },
        ]}
        wert={zeit}
        onChange={setZeit}
      />
      {zeit === 'kommend' && gefolgt.length ? (
        <View style={styles.schalter}>
          <T rolle="meta" style={{ flex: 1 }} nativeID="nur-meine">
            Nur Gremien, denen du folgst
          </T>
          <Switch
            accessibilityLabelledBy="nur-meine"
            accessibilityLabel="Nur Gremien, denen du folgst"
            value={nurMeine}
            onValueChange={setNurMeine}
            trackColor={{ true: f.akzent, false: f.feldrand }}
          />
        </View>
      ) : null}
    </View>
  );

  const listenansicht = (
    <SectionList
      style={{ flex: 1, backgroundColor: f.karte }}
      contentInsetAdjustmentBehavior="automatic"
      sections={abschnitte}
      keyExtractor={(s) => s.id}
      ListHeaderComponent={kopf}
      stickySectionHeadersEnabled
      refreshing={laeuft}
      onRefresh={abgleichen}
      renderSectionHeader={({ section }) => (
        <View style={[styles.monat, { backgroundColor: f.karte, paddingHorizontal: rand }]}>
          <T rolle="meta" ueberschrift style={{ color: f.textSekundaer, fontFamily: schrift.halbfett }}>
            {section.title}
          </T>
        </View>
      )}
      renderItem={({ item, index, section }) => (
        <SitzungsZeile
          s={item}
          onPress={() => (weit ? setGewaehlt(item.id) : zuSitzung(item.id))}
          gewaehlt={item.id === auswahl}
          ohneLinie={index === section.data.length - 1}
          einzug={rand}
        />
      )}
      ListEmptyComponent={
        liste.laedt ? (
          <Laden />
        ) : (
          <Leer
            titel={zeit === 'kommend' ? 'Keine angekündigten Sitzungen' : 'Keine vergangenen Sitzungen'}
            text={laeuft ? 'Der Abgleich läuft noch.' : 'Auf diesem Gerät liegen die Sitzungen der letzten sechs Monate.'}
          />
        )
      }
    />
  );

  if (!weit) return listenansicht;
  return (
    <View style={[styles.zwei, { backgroundColor: f.karte }]}>
      <View style={[styles.links, { borderRightColor: f.linie }]}>{listenansicht}</View>
      <View style={styles.rechts}>{auswahl ? <SitzungInhalt key={auswahl} id={auswahl} /> : <Leer titel="Keine Sitzung gewählt" />}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  monat: { paddingTop: abstand[4], paddingBottom: abstand[1] },
  schalter: { flexDirection: 'row', alignItems: 'center', gap: abstand[3], minHeight: 40 },
  zwei: { flex: 1, flexDirection: 'row' },
  links: { flex: 0.42, borderRightWidth: StyleSheet.hairlineWidth },
  rechts: { flex: 0.58 },
});
