import { Stack } from 'expo-router';
import { FlatList } from 'react-native';

import { useAbfrage } from '@/data/abfrage';
import { gemerkt } from '@/data/repo';
import { useFensterklasse, useTheme } from '@/design/theme';
import { zuTreffer } from '@/navigation/wege';
import { Leer } from '@/ui/bausteine';
import { Zeile } from '@/ui/liste';

const ART: Record<string, string> = { sitzung: 'Sitzung', vorlage: 'Vorlage', top: 'Tagesordnungspunkt' };

export default function Gemerkt() {
  const { f } = useTheme();
  const { rand } = useFensterklasse();
  const liste = (useAbfrage(gemerkt, ['bookmark'], []).daten ?? []).filter((m) => m.art !== 'gremium');
  return (
    <>
      <Stack.Screen options={{ title: 'Gemerkt' }} />
      <FlatList
        style={{ flex: 1, backgroundColor: f.inhalt }}
        contentInsetAdjustmentBehavior="automatic"
        data={liste}
        keyExtractor={(m) => m.ref}
        renderItem={({ item, index }) => (
          <Zeile
            titel={item.titel}
            untertitel={[ART[item.art] ?? item.art, item.untertitel].filter(Boolean).join(', ')}
            onPress={() => zuTreffer(item.art, item.ref)}
            ohneLinie={index === liste.length - 1}
            einzug={rand}
            titelZeilen={2}
          />
        )}
        ListEmptyComponent={<Leer titel="Noch nichts gemerkt" text="Mit dem Lesezeichen in einer Sitzung, einer Vorlage oder einem Tagesordnungspunkt landet sie hier." />}
      />
    </>
  );
}
