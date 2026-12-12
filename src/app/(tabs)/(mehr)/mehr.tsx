import { router } from 'expo-router';
import { Bookmark, CircleUser, HardDrive, Info, ListChecks, MapPin, Settings2, Users } from 'lucide-react-native';
import { View } from 'react-native';

import { useAnmeldung } from '@/auth/konto';
import { useAbfrage } from '@/data/abfrage';
import { useKv } from '@/data/kv';
import { aufgaben, gemerkt, kommunen } from '@/data/repo';
import { useFensterklasse, useTheme } from '@/design/theme';
import { Abschnitt } from '@/ui/bausteine';
import { Zeile } from '@/ui/liste';
import { Seite, Spalte } from '@/ui/seite';

export default function Mehr() {
  const { f } = useTheme();
  const { rand } = useFensterklasse();
  const anmeldung = useAnmeldung();
  const workDa = useKv('work.verfuegbar') === '1' && !!anmeldung.lesen;
  const merk = useAbfrage(gemerkt, ['bookmark'], []).daten ?? [];
  const ks = useAbfrage(kommunen, ['body'], []).daten ?? [];
  const offen = (useAbfrage(aufgaben, ['work_item'], []).daten ?? []).filter((a) => !a.erledigt).length;
  const icon = (I: typeof Bookmark) => <I size={20} color={f.textSekundaer} />;
  const person = anmeldung.lesen?.person;
  return (
    <Seite>
      <Spalte breite={840}>
        <Abschnitt>
          <Zeile pfeil
            titel={person?.name ?? (anmeldung.lesen ? 'Angemeldet' : 'Anmelden')}
            untertitel={anmeldung.lesen ? (person?.email ?? null) : 'Für Aufgaben, Fraktionssitzungen und Termine aus Work'}
            vorne={icon(CircleUser)}
            onPress={() => router.push('/konto')}
            ohneLinie
            einzug={rand}
          />
        </Abschnitt>
        <Abschnitt titel="Deine Auswahl">
          <Zeile pfeil titel="Gemerkt" meta={merk.filter((m) => m.art !== 'gremium').length ? `${merk.filter((m) => m.art !== 'gremium').length} Einträge` : null} vorne={icon(Bookmark)} onPress={() => router.push('/gemerkt')} einzug={rand} />
          <Zeile pfeil titel="Gremien" meta={merk.some((m) => m.art === 'gremium') ? `${merk.filter((m) => m.art === 'gremium').length} gefolgt` : null} vorne={icon(Users)} onPress={() => router.push('/gremien')} einzug={rand} ohneLinie={!workDa} />
          {workDa ? <Zeile pfeil titel="Aufgaben" meta={offen ? `${offen} offen` : null} vorne={icon(ListChecks)} onPress={() => router.push('/aufgaben')} ohneLinie einzug={rand} /> : null}
        </Abschnitt>
        <Abschnitt titel="App">
          <Zeile pfeil titel="Kommunen" untertitel={ks.map((k) => k.display_name).join(', ') || null} vorne={icon(MapPin)} onPress={() => router.push('/kommunen')} einzug={rand} />
          <Zeile pfeil titel="Offline und Speicher" vorne={icon(HardDrive)} onPress={() => router.push('/speicher')} einzug={rand} />
          <Zeile pfeil titel="Einstellungen" vorne={icon(Settings2)} onPress={() => router.push('/einstellungen')} einzug={rand} />
          <Zeile pfeil titel="Über mandari" vorne={icon(Info)} onPress={() => router.push('/ueber')} ohneLinie einzug={rand} />
        </Abschnitt>
      </Spalte>
      <View />
    </Seite>
  );
}
