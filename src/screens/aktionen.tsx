/**
 * Aktionen einer Detailansicht: Merken, Teilen, im Browser öffnen. Als eigene Seite stehen sie rechts in der
 * Kopfleiste wie in Mail oder Kalender; neben einer Liste (Tablet) als kleine Leiste oben im Inhalt.
 */
import { Stack } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Bookmark, BookmarkCheck, ExternalLink, Share2 } from 'lucide-react-native';
import { createContext, use } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';

import { useAbfrage } from '@/data/abfrage';
import { istGemerkt, merken, vergessen } from '@/data/repo';
import { useFensterklasse, useTheme } from '@/design/theme';
import { SymbolKnopf } from '@/ui/button';
import { zeigeMeldung } from '@/ui/meldung';

/** Wahr, wenn die Detailansicht als eigene Seite im Stapel steht (dann gibt es eine Kopfleiste). */
export const EigeneSeite = createContext(false);

export function Aktionen({
  merk,
  web,
  titel,
}: {
  merk: { ref: string; art: string; titel: string; untertitel: string | null; body: string | null };
  web?: string | null;
  titel: string;
}) {
  const { f } = useTheme();
  const { rand } = useFensterklasse();
  const eigeneSeite = use(EigeneSeite);
  const gemerkt = useAbfrage(() => istGemerkt(merk.ref), ['bookmark'], [merk.ref]).daten;
  // iOS färbt Symbole der Leiste in der Akzentfarbe, Android in der Textfarbe (Material „on surface“)
  const farbe = eigeneSeite && Platform.OS !== 'ios' ? f.text : eigeneSeite ? f.akzentText : f.textSekundaer;
  const knoepfe = (
    <View style={styles.leiste}>
      <SymbolKnopf
        icon={gemerkt ? BookmarkCheck : Bookmark}
        beschriftung={gemerkt ? 'Nicht mehr merken' : 'Merken'}
        aktiv={!!gemerkt}
        farbe={farbe}
        onPress={async () => {
          if (gemerkt) {
            await vergessen(merk.ref);
            zeigeMeldung('Nicht mehr gemerkt');
          } else {
            await merken(merk);
            zeigeMeldung('Gemerkt. Du findest es auf der Startseite.');
          }
        }}
      />
      {web ? (
        <>
          <SymbolKnopf icon={Share2} beschriftung="Teilen" farbe={farbe} onPress={() => Share.share({ message: `${titel}\n${web}`, url: web })} />
          <SymbolKnopf icon={ExternalLink} beschriftung="Im Browser öffnen" farbe={farbe} onPress={() => WebBrowser.openBrowserAsync(web)} />
        </>
      ) : null}
    </View>
  );
  if (eigeneSeite) return <Stack.Screen options={{ headerRight: () => knoepfe }} />;
  return <View style={[styles.oben, { paddingHorizontal: rand - 6 }]}>{knoepfe}</View>;
}

const styles = StyleSheet.create({
  leiste: { flexDirection: 'row', alignItems: 'center' },
  oben: { flexDirection: 'row', justifyContent: 'flex-end', paddingTop: 4 },
});
