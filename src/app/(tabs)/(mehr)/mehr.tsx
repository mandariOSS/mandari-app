import { router } from 'expo-router';
import { Bookmark, CalendarOff, CircleUser, HardDrive, Info, ListChecks, MapPin, Settings2, Users } from 'lucide-react-native';
import { View } from 'react-native';

import { abmeldenFragen } from '@/auth/abmelden';
import { useAnmeldung } from '@/auth/konto';
import { useAbfrage } from '@/data/abfrage';
import { useKv } from '@/data/kv';
import { aufgaben, gemerkt, kommunen } from '@/data/repo';
import { useFensterklasse, useTheme } from '@/design/theme';
import { abstand } from '@/design/tokens';
import { Abschnitt } from '@/ui/bausteine';
import { Button } from '@/ui/button';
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
  const eintraege = merk.filter((m) => m.art !== 'gremium').length;
  const gremien = merk.filter((m) => m.art === 'gremium').length;
  return (
    <Seite>
      <Spalte breite={840}>
        <Abschnitt>
          <Zeile
            pfeil
            titel={person?.name ?? (anmeldung.lesen ? 'Angemeldet' : 'Anmelden')}
            untertitel={anmeldung.lesen ? (person?.email ?? 'Konto und Einstellungen') : 'Für Aufgaben, Fraktionssitzungen und Termine aus Work'}
            vorne={icon(CircleUser)}
            onPress={() => router.push('/konto')}
            ohneLinie
            einzug={rand}
          />
        </Abschnitt>
        {workDa ? (
          <Abschnitt titel="Work">
            <Zeile pfeil titel="Aufgaben" meta={offen ? `${offen} offen` : null} vorne={icon(ListChecks)} onPress={() => router.push('/aufgaben')} einzug={rand} />
            <Zeile pfeil titel="Abwesenheit eintragen" vorne={icon(CalendarOff)} onPress={() => router.push('/abwesenheit')} ohneLinie einzug={rand} />
          </Abschnitt>
        ) : null}
        <Abschnitt titel="Deine Auswahl">
          <Zeile pfeil titel="Gemerkt" meta={eintraege ? `${eintraege} Einträge` : null} vorne={icon(Bookmark)} onPress={() => router.push('/gemerkt')} einzug={rand} />
          <Zeile pfeil titel="Gremien" meta={gremien ? `${gremien} gefolgt` : null} vorne={icon(Users)} onPress={() => router.push('/gremien')} ohneLinie einzug={rand} />
        </Abschnitt>
        <Abschnitt titel="App">
          <Zeile pfeil titel="Kommunen" untertitel={ks.map((k) => k.display_name).join(', ') || null} vorne={icon(MapPin)} onPress={() => router.push('/kommunen')} einzug={rand} />
          <Zeile pfeil titel="Offline und Speicher" vorne={icon(HardDrive)} onPress={() => router.push('/speicher')} einzug={rand} />
          <Zeile pfeil titel="Einstellungen" vorne={icon(Settings2)} onPress={() => router.push('/einstellungen')} einzug={rand} />
          <Zeile pfeil titel="Über mandari" vorne={icon(Info)} onPress={() => router.push('/ueber')} ohneLinie einzug={rand} />
        </Abschnitt>
        {anmeldung.lesen ? (
          <View style={{ paddingHorizontal: rand, paddingTop: abstand[2], paddingBottom: abstand[6], alignItems: 'flex-start' }}>
            <Button variante="gefahr" titel="Abmelden" onPress={abmeldenFragen} buendig />
          </View>
        ) : null}
      </Spalte>
      <View />
    </Seite>
  );
}
