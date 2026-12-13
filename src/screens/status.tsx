/** Eine Zeile zum Stand der Daten: wann zuletzt abgeglichen, ob offline, was gerade läuft. */
import { View } from 'react-native';

import { useKv } from '@/data/kv';
import { useFensterklasse } from '@/design/theme';
import { abstand } from '@/design/tokens';
import { vorZeit } from '@/lib/format';
import { useAbgleich } from '@/sync/abgleich';
import { Hinweis, StatusPunkt } from '@/ui/bausteine';

export function Datenstand() {
  const { rand } = useFensterklasse();
  const { laeuft, text, fehler, online, abgleichen } = useAbgleich();
  const zuletzt = useKv('abgleich.zuletzt');
  return (
    <View style={{ paddingHorizontal: rand + 4, paddingTop: abstand[1], gap: abstand[3] }}>
      {laeuft ? (
        <StatusPunkt ton="akzent" text={text ? `Abgleich ${text}` : 'Abgleich läuft'} />
      ) : online ? (
        <StatusPunkt ton="neutral" text={`Stand ${vorZeit(zuletzt)}`} />
      ) : (
        <StatusPunkt ton="warnung" text={`Offline, Stand ${vorZeit(zuletzt)}`} />
      )}
      {!laeuft && online && fehler.length ? (
        <Hinweis
          ton="warnung"
          titel="Nicht alles ließ sich abgleichen"
          text={fehler[0]}
          aktion={{ titel: 'Erneut versuchen', onPress: () => void abgleichen() }}
        />
      ) : null}
    </View>
  );
}
