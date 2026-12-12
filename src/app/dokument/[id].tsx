/**
 * Unterlage lesen: lädt das PDF bei Bedarf (geprüft gegen SHA-256) und zeigt es in der App. Teilen gibt die
 * Datei an andere Apps weiter (Drucken, Notizen-App, Mail).
 */
import * as Sharing from 'expo-sharing';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Share2, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';

import { useAbfrage } from '@/data/abfrage';
import { eins } from '@/data/db';
import { dateiIdAus, type DateiZeile } from '@/data/repo';
import { useTheme } from '@/design/theme';
import { abstand } from '@/design/tokens';
import { groesse } from '@/lib/format';
import { dateiLaden } from '@/sync/dateien';
import { Hinweis, Laden } from '@/ui/bausteine';
import { SymbolKnopf } from '@/ui/button';
import { PdfAnsicht } from '@/ui/pdf';
import { T } from '@/ui/text';

export default function Dokument() {
  const { f } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const voll = useAbfrage(() => dateiIdAus(id), [], [id]).daten;
  const datei = useAbfrage(() => (voll ? eins<DateiZeile>('SELECT * FROM file WHERE id = ?', voll) : Promise.resolve(null)), ['file'], [voll]).daten;
  const [pfad, setPfad] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [seite, setSeite] = useState<{ s: number; g: number } | null>(null);
  const [versuch, setVersuch] = useState(0);

  useEffect(() => {
    if (!voll) return;
    let aktiv = true;
    dateiLaden(voll).then(
      (p) => aktiv && setPfad(p),
      (e: unknown) => aktiv && setFehler(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      aktiv = false;
    };
  }, [voll, versuch]);

  const titel = datei?.name ?? datei?.file_name ?? 'Unterlage';
  return (
    <View style={{ flex: 1, backgroundColor: f.gruppe }}>
      <Stack.Screen
        options={{
          title: seite ? `Seite ${seite.s} von ${seite.g}` : titel,
          headerLeft: () => <SymbolKnopf icon={X} beschriftung="Schließen" onPress={() => router.back()} />,
          headerRight: () =>
            pfad && Platform.OS !== 'web' ? (
              <SymbolKnopf icon={Share2} beschriftung="Teilen" onPress={() => Sharing.shareAsync(pfad, { mimeType: 'application/pdf', dialogTitle: titel, UTI: 'com.adobe.pdf' })} />
            ) : null,
        }}
      />
      {fehler ? (
        <View style={{ padding: abstand[4] }}>
          <Hinweis
            ton="warnung"
            titel="Die Unterlage lässt sich gerade nicht laden"
            text={`${fehler} Ohne Netz gibt es nur Unterlagen, die schon einmal geladen wurden.`}
            aktion={{ titel: 'Erneut versuchen', onPress: () => {
                setFehler(null);
                setVersuch((v) => v + 1);
              },
            }}
          />
        </View>
      ) : !pfad ? (
        <View style={{ flex: 1 }}>
          <Laden text={datei?.size ? `Unterlage wird geladen (${groesse(datei.size)})` : 'Unterlage wird geladen'} />
        </View>
      ) : (
        <>
          <PdfAnsicht pfad={pfad} onSeite={(s, g) => setSeite({ s, g })} />
          {Platform.OS === 'web' ? (
            <T rolle="klein" farbe="leise" style={{ padding: abstand[2] }}>
              {titel}
            </T>
          ) : null}
        </>
      )}
    </View>
  );
}
