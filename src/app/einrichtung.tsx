/**
 * Einrichtung beim ersten Start: Kommune wählen, optional mit dem mandari-Konto anmelden. Danach liegen die
 * Daten der Kommune auf dem Gerät. Keine Werbeseiten, kein Rundgang: zwei Schritte, beide überspringbar wo möglich.
 */
import { useEffect, useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type Faehigkeiten, faehigkeitenLesen, kommunenLesen, serverNormalisieren } from '@/api/oparl';
import type { OParlKommuneEintrag } from '@/api/typen';
import { anmelden } from '@/auth/anmeldung';
import { kvSchreiben } from '@/data/db';
import { useFensterklasse, useTheme } from '@/design/theme';
import { abstand, schrift } from '@/design/tokens';
import { VORGABE_SERVER } from '@/konfig';
import { kommuneFolgen } from '@/sync/kommune';
import { Hinweis, Laden, Suchfeld } from '@/ui/bausteine';
import { Button } from '@/ui/button';
import { Zeile } from '@/ui/liste';
import { Logo } from '@/ui/logo';
import { T } from '@/ui/text';

type Schritt = 'kommune' | 'server' | 'konto';

export default function Einrichtung() {
  const { f } = useTheme();
  const insets = useSafeAreaInsets();
  const { rand } = useFensterklasse();
  const [schritt, setSchritt] = useState<Schritt>('kommune');
  const [server, setServer] = useState(VORGABE_SERVER);
  const [faeh, setFaeh] = useState<Faehigkeiten | null>(null);
  const [liste, setListe] = useState<OParlKommuneEintrag[] | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [versuch, setVersuch] = useState(0);
  const [suche, setSuche] = useState('');
  const [anmeldeFehler, setAnmeldeFehler] = useState<string | null>(null);
  const [meldetAn, setMeldetAn] = useState(false);

  useEffect(() => {
    let aktiv = true;
    (async () => {
      try {
        const f2 = await faehigkeitenLesen(server);
        const k = await kommunenLesen(f2.oparl);
        if (!aktiv) return;
        setFaeh(f2);
        setListe(k);
      } catch (e) {
        if (aktiv) setFehler(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      aktiv = false;
    };
  }, [server, versuch]);

  const gefiltert = useMemo(() => {
    const q = suche.trim().toLowerCase();
    if (!liste) return [];
    if (!q) return liste;
    return liste.filter((k) => `${k.displayName ?? ''} ${k.name} ${k.ags ?? ''}`.toLowerCase().includes(q));
  }, [liste, suche]);

  async function waehlen(k: OParlKommuneEintrag) {
    if (!faeh) return;
    await kvSchreiben('server', server);
    await kvSchreiben('faehigkeiten', JSON.stringify(faeh));
    await kvSchreiben('faehigkeiten.stand', String(Date.now()));
    await kommuneFolgen(server, {
      body: k.body,
      name: k.name,
      displayName: k.displayName ?? undefined,
      slug: k.slug ?? undefined,
      ags: k.ags ?? undefined,
      paper: k.paper,
      meeting: k.meeting,
      organization: k.organization,
      person: k.person ?? undefined,
      web: k.web ?? undefined,
    });
    await kvSchreiben('kommune.aktiv', k.body);
    if (faeh.anmeldung && faeh.work) setSchritt('konto');
    else await fertig();
  }

  async function fertig() {
    await kvSchreiben('einrichtung.fertig', '1');
  }

  async function mitKonto() {
    setMeldetAn(true);
    setAnmeldeFehler(null);
    const r = await anmelden(server, 'lesen');
    setMeldetAn(false);
    if (r.ok) await fertig();
    else if (r.grund === 'fehler') setAnmeldeFehler(r.meldung ?? 'Die Anmeldung ist fehlgeschlagen.');
  }

  const kopf = (
    <View style={[styles.kopf, { paddingTop: insets.top + abstand[8], paddingHorizontal: rand }]}>
      <Logo groesse={32} mitName />
    </View>
  );

  if (schritt === 'konto') {
    return (
      <View style={[styles.flaeche, { backgroundColor: f.inhalt }]}>
        {kopf}
        <View style={[styles.spalte, { paddingHorizontal: rand }]}>
          <T rolle="gross" ueberschrift>
            Hast du ein Mandat?
          </T>
          <T rolle="text" farbe="sekundaer">
            Mit deinem mandari-Konto siehst du hier auch deine Aufgaben, Fraktionssitzungen und Termine aus Work. Die
            Anmeldung läuft über die Seite von mandari; Passwort und zweiter Faktor bleiben dort.
          </T>
          {anmeldeFehler ? <Hinweis ton="fehler" titel="Anmeldung nicht möglich" text={anmeldeFehler} /> : null}
          <View style={styles.knoepfe}>
            <Button variante="haupt" titel="Mit mandari-Konto anmelden" onPress={mitKonto} laedt={meldetAn} />
            <Button variante="still" titel="Ohne Konto weiter" onPress={fertig} buendig />
          </View>
          <T rolle="klein" farbe="leise">
            Ohne Konto zeigt die App alle öffentlichen Ratsinformationen. Anmelden kannst du dich jederzeit unter „Mehr“.
          </T>
        </View>
      </View>
    );
  }

  if (schritt === 'server') {
    return <ServerWahl aktuell={server} zurueck={() => setSchritt('kommune')} uebernehmen={(s) => {
          setListe(null);
          setFehler(null);
          setServer(s);
          setSchritt('kommune');
        }} />;
  }

  return (
    <KeyboardAvoidingView style={[styles.flaeche, { backgroundColor: f.inhalt }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {kopf}
      <View style={[styles.spalte, { paddingHorizontal: rand, paddingBottom: 0 }]}>
        <T rolle="gross" ueberschrift>
          Welche Kommune interessiert dich?
        </T>
        <T rolle="text" farbe="sekundaer">
          Sitzungen, Tagesordnungen und Vorlagen liegen danach auf diesem Gerät und sind auch ohne Netz lesbar.
        </T>
        {liste ? (
          <Suchfeld wert={suche} onChange={setSuche} platzhalter="Kommune suchen" beschriftung="Kommune suchen" />
        ) : null}
      </View>
      {fehler ? (
        <View style={{ paddingHorizontal: rand, gap: abstand[3], maxWidth: 560, width: '100%', alignSelf: 'center' }}>
          <Hinweis
            ton="warnung"
            titel="Keine Verbindung zu mandari"
            text={`Für die Einrichtung braucht die App einmal Internet. (${fehler})`}
            aktion={{
              titel: 'Erneut versuchen',
              onPress: () => {
                setFehler(null);
                setVersuch((v) => v + 1);
              },
            }}
          />
        </View>
      ) : !liste ? (
        <Laden text="Kommunen werden geladen" />
      ) : (
        <FlatList
          data={gefiltert}
          keyExtractor={(k) => k.body}
          keyboardShouldPersistTaps="handled"
          style={styles.liste}
          contentContainerStyle={{ paddingBottom: insets.bottom + abstand[6], maxWidth: 560, width: '100%', alignSelf: 'center' }}
          renderItem={({ item, index }) => (
            <Zeile
              titel={item.displayName ?? item.name}
              onPress={() => waehlen(item)}
              ohneLinie={index === gefiltert.length - 1}
              einzug={rand}
            />
          )}
          ListEmptyComponent={
            <T rolle="meta" farbe="sekundaer" style={{ paddingHorizontal: rand, paddingVertical: abstand[4] }}>
              Keine Kommune gefunden. Diese Installation bietet {liste.length} Kommunen an.
            </T>
          }
          ListFooterComponent={
            <View style={{ paddingHorizontal: rand, paddingTop: abstand[4] }}>
              <Button variante="still" titel="Andere mandari-Installation" onPress={() => setSchritt('server')} buendig />
            </View>
          }
        />
      )}
    </KeyboardAvoidingView>
  );
}

function ServerWahl({ aktuell, zurueck, uebernehmen }: { aktuell: string; zurueck: () => void; uebernehmen: (s: string) => void }) {
  const { f } = useTheme();
  const insets = useSafeAreaInsets();
  const { rand } = useFensterklasse();
  const [wert, setWert] = useState(aktuell);
  const [pruefe, setPruefe] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);

  async function pruefen() {
    const s = serverNormalisieren(wert);
    setPruefe(true);
    setFehler(null);
    try {
      await faehigkeitenLesen(s);
      uebernehmen(s);
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e));
    } finally {
      setPruefe(false);
    }
  }

  return (
    <View style={[styles.flaeche, { backgroundColor: f.inhalt, paddingTop: insets.top + abstand[8] }]}>
      <View style={[styles.spalte, { paddingHorizontal: rand }]}>
        <T rolle="gross" ueberschrift>
          Andere mandari-Installation
        </T>
        <T rolle="text" farbe="sekundaer">
          Betreibt deine Kommune oder Organisation mandari selbst, gib hier die Adresse ein.
        </T>
        <View style={{ gap: abstand[1] }}>
          <T rolle="meta" style={{ fontFamily: schrift.mittel }} nativeID="server-beschriftung">
            Adresse
          </T>
          <TextInput
            accessibilityLabelledBy="server-beschriftung"
            accessibilityLabel="Adresse"
            value={wert}
            onChangeText={setWert}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            inputMode="url"
            onSubmitEditing={pruefen}
            style={[styles.feld, { borderColor: f.feldrand, color: f.text, backgroundColor: f.inhalt }]}
            placeholder="https://mandari.example.org"
            placeholderTextColor={f.textLeise}
          />
        </View>
        {fehler ? <Hinweis ton="fehler" titel="Diese Adresse passt nicht" text={fehler} /> : null}
        <View style={styles.knoepfe}>
          <Button variante="haupt" titel="Übernehmen" onPress={pruefen} laedt={pruefe} />
          <Button variante="still" titel="Zurück" onPress={zurueck} buendig />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flaeche: { flex: 1 },
  kopf: { paddingBottom: abstand[6], maxWidth: 560, width: '100%', alignSelf: 'center' },
  spalte: { gap: abstand[4], paddingBottom: abstand[4], maxWidth: 560, width: '100%', alignSelf: 'center' },
  liste: { flex: 1 },
  knoepfe: { gap: abstand[2], alignItems: 'flex-start' },
  feld: { borderWidth: 1, borderRadius: 12, minHeight: 48, paddingHorizontal: abstand[3], fontSize: 15, fontFamily: schrift.normal },
});
