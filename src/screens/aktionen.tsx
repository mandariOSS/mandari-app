/** Leiste mit wenigen Aktionen unter dem Kopf einer Detailansicht: Merken, Teilen, im Browser öffnen. */
import { Bookmark, BookmarkCheck, ExternalLink, Share2 } from 'lucide-react-native';
import * as WebBrowser from 'expo-web-browser';
import type { ReactNode } from 'react';
import { Share, StyleSheet, View } from 'react-native';

import { useAbfrage } from '@/data/abfrage';
import { istGemerkt, merken, vergessen } from '@/data/repo';
import { abstand } from '@/design/tokens';
import { SymbolKnopf } from '@/ui/button';

export function Aktionen({
  merk,
  web,
  titel,
  vorne,
}: {
  merk: { ref: string; art: string; titel: string; untertitel: string | null; body: string | null };
  web?: string | null;
  titel: string;
  vorne?: ReactNode;
}) {
  const gemerkt = useAbfrage(() => istGemerkt(merk.ref), ['bookmark'], [merk.ref]).daten;
  return (
    // Mit Hauptknopf vorne stehen die Symbole rechts; ohne ihn links, das erste Symbol bündig mit dem Text darüber
    // (Knopf 44, Symbol 22: 11 Einzug)
    <View style={[styles.leiste, !vorne && { marginLeft: -11 }]}>
      {vorne}
      {vorne ? <View style={{ flex: 1 }} /> : null}
      <SymbolKnopf
        icon={gemerkt ? BookmarkCheck : Bookmark}
        beschriftung={gemerkt ? 'Nicht mehr merken' : 'Merken'}
        aktiv={!!gemerkt}
        onPress={() => (gemerkt ? vergessen(merk.ref) : merken(merk))}
      />
      {web ? (
        <>
          <SymbolKnopf icon={Share2} beschriftung="Teilen" onPress={() => Share.share({ message: `${titel}\n${web}`, url: web })} />
          <SymbolKnopf icon={ExternalLink} beschriftung="Im Browser öffnen" onPress={() => WebBrowser.openBrowserAsync(web)} />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  leiste: { flexDirection: 'row', alignItems: 'center', gap: abstand[1], minHeight: 48 },
});
