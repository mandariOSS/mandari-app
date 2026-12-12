/**
 * Suche über alles auf dem Gerät (Vorlagen, Sitzungen, Tagesordnungspunkte, Gremien), auch offline.
 */
import { useDeferredValue, useMemo, useState } from 'react';
import { SectionList, StyleSheet, View } from 'react-native';

import { useAbfrage } from '@/data/abfrage';
import { suchen, type Treffer } from '@/data/repo';
import { useFensterklasse, useTheme } from '@/design/theme';
import { abstand, schrift } from '@/design/tokens';
import { tagKurz, vorlagenart } from '@/lib/format';
import { zuTreffer } from '@/navigation/wege';
import { Leer, Suchfeld } from '@/ui/bausteine';
import { Zeile } from '@/ui/liste';
import { T } from '@/ui/text';

const ARTEN: { art: Treffer['art']; titel: string }[] = [
  { art: 'vorlage', titel: 'Vorlagen' },
  { art: 'top', titel: 'Tagesordnungspunkte' },
  { art: 'sitzung', titel: 'Sitzungen' },
  { art: 'gremium', titel: 'Gremien' },
];

export default function Suche() {
  const { f } = useTheme();
  const { rand } = useFensterklasse();
  const [q, setQ] = useState('');
  const verzoegert = useDeferredValue(q);
  const treffer = useAbfrage(() => suchen(verzoegert, null), ['suche'], [verzoegert]);
  const abschnitte = useMemo(
    () =>
      ARTEN.map((a) => ({ title: a.titel, data: (treffer.daten ?? []).filter((t) => t.art === a.art) })).filter((a) => a.data.length),
    [treffer.daten],
  );
  return (
    <SectionList
      style={{ flex: 1, backgroundColor: f.karte }}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      sections={abschnitte}
      keyExtractor={(t) => t.ref}
      ListHeaderComponent={
        <View style={{ paddingHorizontal: rand, paddingTop: abstand[3], paddingBottom: abstand[2] }}>
          <Suchfeld wert={q} onChange={setQ} platzhalter="Vorlagen, Sitzungen, Themen" beschriftung="Suchen" autoFocus />
        </View>
      }
      renderSectionHeader={({ section }) => (
        <View style={[styles.kopf, { backgroundColor: f.karte, paddingHorizontal: rand }]}>
          <T rolle="meta" ueberschrift style={{ color: f.textSekundaer, fontFamily: schrift.halbfett }}>
            {section.title}
          </T>
        </View>
      )}
      renderItem={({ item, index, section }) => (
        <Zeile
          titel={item.titel}
          untertitel={
            item.art === 'vorlage'
              ? [vorlagenart(item.vorlagenart) ?? 'Vorlage', item.datum ? tagKurz(new Date(item.datum)) : null].filter(Boolean).join(', ')
              : item.untertitel || null
          }
          onPress={() => zuTreffer(item.art, item.ref)}
          ohneLinie={index === section.data.length - 1}
          einzug={rand}
          titelZeilen={2}
        />
      )}
      ListEmptyComponent={
        q.trim().length < 2 ? (
          <Leer titel="Suche auf diesem Gerät" text="Findet Vorlagen, Sitzungen, Tagesordnungspunkte und Gremien deiner Kommunen, auch ohne Netz." />
        ) : treffer.laedt ? undefined : (
          <Leer titel="Nichts gefunden" text="Gesucht wird in den Daten auf diesem Gerät: Sitzungen der letzten sechs Monate und Vorlagen der letzten vier Monate." />
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  kopf: { paddingTop: abstand[4], paddingBottom: abstand[1] },
});
