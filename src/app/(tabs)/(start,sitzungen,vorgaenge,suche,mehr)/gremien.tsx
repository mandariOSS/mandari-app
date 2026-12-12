import { Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';

import { useAbfrage } from '@/data/abfrage';
import { aktiveKommune, gefolgteGremien, gremien, merken, vergessen } from '@/data/repo';
import { useFensterklasse, useTheme } from '@/design/theme';
import { abstand } from '@/design/tokens';
import { zuGremium } from '@/navigation/wege';
import { Haken, Laden, Leer, Suchfeld } from '@/ui/bausteine';
import { Zeile } from '@/ui/liste';
import { T } from '@/ui/text';

export default function Gremien() {
  const { f } = useTheme();
  const { rand } = useFensterklasse();
  const kommune = useAbfrage(aktiveKommune, ['body', 'kv'], []).daten;
  const kid = kommune?.id ?? '';
  const liste = useAbfrage(() => (kid ? gremien(kid) : Promise.resolve([])), ['organization', 'meeting'], [kid]);
  const gefolgt = new Set((useAbfrage(() => (kid ? gefolgteGremien(kid) : Promise.resolve([])), ['bookmark'], [kid]).daten ?? []).map((g) => g.ref));
  const [q, setQ] = useState('');
  const sichtbar = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (liste.daten ?? []).filter((g) => !s || `${g.name} ${g.short_name ?? ''}`.toLowerCase().includes(s));
  }, [liste.daten, q]);
  return (
    <>
      <Stack.Screen options={{ title: 'Gremien' }} />
      <FlatList
        style={{ flex: 1, backgroundColor: f.inhalt }}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        data={sichtbar}
        keyExtractor={(g) => g.id}
        ListHeaderComponent={
          <View style={{ paddingHorizontal: rand, paddingTop: abstand[3], paddingBottom: abstand[2], gap: abstand[3] }}>
            <T rolle="meta" farbe="sekundaer">
              Folge den Gremien, die dich interessieren. Ihre Sitzungen stehen auf „Start“ oben, ihre Unterlagen lädt die
              App im WLAN vorab.
            </T>
            <Suchfeld wert={q} onChange={setQ} platzhalter="Gremium suchen" beschriftung="Gremium suchen" />
          </View>
        }
        renderItem={({ item, index }) => {
          const an = gefolgt.has(item.id);
          return (
            <Zeile
              titel={item.name}
              untertitel={item.kommend ? `${item.kommend} ${item.kommend === 1 ? 'Sitzung' : 'Sitzungen'} angekündigt` : null}
              vorne={
                <Haken
                  an={an}
                  beschriftung={an ? `${item.name} nicht mehr folgen` : `${item.name} folgen`}
                  onPress={() => (an ? vergessen(item.id) : merken({ ref: item.id, art: 'gremium', titel: item.name, untertitel: item.short_name, body: item.body }))}
                />
              }
              onPress={() => zuGremium(item.id)}
              ohneLinie={index === sichtbar.length - 1}
              einzug={rand}
              titelZeilen={2}
            />
          );
        }}
        ListEmptyComponent={liste.laedt ? <Laden /> : <Leer titel="Keine Gremien" text="Nach dem ersten Abgleich stehen hier die Gremien der Kommune." />}
      />
    </>
  );
}
