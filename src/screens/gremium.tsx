import { BellRing, Check } from 'lucide-react-native';
import { View } from 'react-native';

import { useAbfrage } from '@/data/abfrage';
import { gremium, istGemerkt, merken, sitzungenEinesGremiums, vergessen } from '@/data/repo';
import { useFensterklasse } from '@/design/theme';
import { abstand } from '@/design/tokens';
import { zuSitzung } from '@/navigation/wege';
import { Abschnitt, Laden, Leer } from '@/ui/bausteine';
import { Button } from '@/ui/button';
import { Seite, Spalte } from '@/ui/seite';
import { T } from '@/ui/text';

import { SitzungsZeile } from './teile';

export function GremiumInhalt({ id }: { id: string }) {
  const { rand } = useFensterklasse();
  const g = useAbfrage(() => gremium(id), ['organization'], [id]);
  const sitzungen = useAbfrage(() => sitzungenEinesGremiums(id), ['meeting', 'meeting_organization'], [id]).daten ?? [];
  const gefolgt = useAbfrage(() => istGemerkt(id), ['bookmark'], [id]).daten;
  if (g.laedt && !g.daten) return <Laden />;
  if (!g.daten) return <Leer titel="Gremium nicht gefunden" />;
  const z = g.daten;
  const jetzt = new Date().toISOString();
  const kommend = sitzungen.filter((s) => (s.start ?? '') >= jetzt).reverse();
  const vergangen = sitzungen.filter((s) => (s.start ?? '') < jetzt);
  return (
    <Seite>
      <View style={{ paddingHorizontal: rand, paddingTop: abstand[4], gap: abstand[3] }}>
        <Spalte>
          {z.short_name && z.short_name !== z.name ? (
            <T rolle="meta" farbe="sekundaer">
              {z.short_name}
            </T>
          ) : null}
          <T rolle="titel" ueberschrift>
            {z.name}
          </T>
        </Spalte>
        <View style={{ alignItems: 'flex-start', gap: abstand[1] }}>
          <Button
            variante={gefolgt ? 'zweit' : 'haupt'}
            icon={gefolgt ? Check : BellRing}
            titel={gefolgt ? 'Du folgst diesem Gremium' : 'Diesem Gremium folgen'}
            onPress={() =>
              gefolgt ? vergessen(z.id) : merken({ ref: z.id, art: 'gremium', titel: z.name, untertitel: z.short_name, body: z.body })
            }
          />
          <T rolle="klein" farbe="leise">
            Sitzungen gefolgter Gremien stehen auf „Start“ oben; ihre Unterlagen lädt die App im WLAN vorab.
          </T>
        </View>
      </View>
      <Abschnitt titel="Nächste Sitzungen">
        {kommend.length ? (
          kommend.map((s, i) => <SitzungsZeile key={s.id} s={s} onPress={() => zuSitzung(s.id)} ohneLinie={i === kommend.length - 1} einzug={rand} />)
        ) : (
          <T rolle="meta" farbe="sekundaer" style={{ paddingHorizontal: rand }}>
            Keine angekündigten Sitzungen.
          </T>
        )}
      </Abschnitt>
      {vergangen.length ? (
        <Abschnitt titel="Letzte Sitzungen">
          {vergangen.slice(0, 20).map((s, i) => (
            <SitzungsZeile key={s.id} s={s} onPress={() => zuSitzung(s.id)} ohneLinie={i === Math.min(vergangen.length, 20) - 1} einzug={rand} />
          ))}
        </Abschnitt>
      ) : null}
    </Seite>
  );
}
