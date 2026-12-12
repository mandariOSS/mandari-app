import * as Application from 'expo-application';
import { Stack } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { View } from 'react-native';

import { useKv } from '@/data/kv';
import { KONTO_LOESCHEN_PFAD } from '@/konfig';
import { useFensterklasse } from '@/design/theme';
import { abstand } from '@/design/tokens';
import { Abschnitt, Beschreibung } from '@/ui/bausteine';
import { Zeile } from '@/ui/liste';
import { Logo } from '@/ui/logo';
import { Seite, Spalte } from '@/ui/seite';
import { T } from '@/ui/text';

export default function Ueber() {
  const { rand } = useFensterklasse();
  const server = useKv('server') ?? 'https://mandari.de';
  const oeffnen = (u: string) => () => WebBrowser.openBrowserAsync(u);
  return (
    <>
      <Stack.Screen options={{ title: 'Über mandari' }} />
      <Seite>
        <View style={{ paddingHorizontal: rand, paddingTop: abstand[6], gap: abstand[4] }}>
          <Logo groesse={30} mitName />
          <Spalte>
            <T rolle="text" farbe="sekundaer">
              mandari macht Ratsinformationen lesbar und unterstützt die Arbeit im Mandat. Die Ratsdaten stammen aus den
              Ratsinformationssystemen der Kommunen und kommen über die offene Schnittstelle OParl.
            </T>
          </Spalte>
          <Beschreibung
            eintraege={[
              ['Version', `${Application.nativeApplicationVersion ?? '1.0.0'}${Application.nativeBuildVersion ? ` (${Application.nativeBuildVersion})` : ''}`],
              ['Server', server],
              ['Lizenz', 'AGPL-3.0-or-later'],
            ]}
          />
        </View>
        <Abschnitt>
          <Zeile pfeil titel="Datenschutz" onPress={oeffnen(`${server}/datenschutz/`)} einzug={rand} />
          <Zeile pfeil titel="Impressum" onPress={oeffnen(`${server}/impressum/`)} einzug={rand} />
          <Zeile pfeil titel="Kontakt und Hilfe" onPress={oeffnen(`${server}/kontakt/`)} einzug={rand} />
          <Zeile pfeil titel="Konto löschen lassen" untertitel="Im Browser auf der Seite von mandari" onPress={oeffnen(`${server}${KONTO_LOESCHEN_PFAD}`)} einzug={rand} />
          <Zeile pfeil titel="Quellcode" onPress={oeffnen('https://github.com/mandariOSS')} ohneLinie einzug={rand} />
        </Abschnitt>
      </Seite>
    </>
  );
}
