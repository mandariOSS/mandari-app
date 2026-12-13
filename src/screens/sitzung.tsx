/**
 * Sitzung: Kopf mit Termin und Ort, Unterlagen (mit „Offline speichern“) und die Tagesordnung. In der Liste steht je
 * Punkt nur Nummer, Titel und Ergebnis; Vorlage und Beschluss zeigt der Tagesordnungspunkt selbst. Alles aus der
 * lokalen Datenbank, also offline lesbar.
 */
import { Check, Download } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, View } from 'react-native';

import { useAbfrage } from '@/data/abfrage';
import { dateienEinerSitzung, dateienVon, sitzung, sitzungsJson, tagesordnung, type TopZeile } from '@/data/repo';
import { useFensterklasse, useTheme } from '@/design/theme';
import { abstand, schrift } from '@/design/tokens';
import { tag, uhrzeit, zuDatum } from '@/lib/format';
import { zuTop } from '@/navigation/wege';
import { useAbgleich } from '@/sync/abgleich';
import { sitzungNichtMehrOffline, sitzungOffline } from '@/sync/dateien';
import { Abschnitt, Hinweis, Laden, Leer, StatusPunkt } from '@/ui/bausteine';
import { Button } from '@/ui/button';
import { zeigeMeldung } from '@/ui/meldung';
import { Kopf, Seite } from '@/ui/seite';
import { T } from '@/ui/text';

import { Aktionen } from './aktionen';
import { Nichtoeffentlich, Unterlagen } from './teile';

export function SitzungInhalt({ id }: { id: string }) {
  const { rand } = useFensterklasse();
  const { abgleichen, laeuft } = useAbgleich();
  const s = useAbfrage(() => sitzung(id), ['meeting'], [id]);
  const tops = useAbfrage(() => tagesordnung(id), ['agenda_item', 'paper', 'consultation'], [id]).daten ?? [];
  const dateien = useAbfrage(() => dateienVon(id), ['file', 'file_link'], [id]).daten ?? [];
  const stand = useAbfrage(() => dateienEinerSitzung(id), ['file', 'file_link', 'meeting'], [id]).daten;

  if (s.laedt && !s.daten) return <Laden />;
  if (!s.daten) return <Leer titel="Sitzung nicht gefunden" text="Sie ist auf diesem Gerät nicht (mehr) vorhanden." />;
  const z = s.daten;
  const json = sitzungsJson(z);
  const start = zuDatum(z.start);
  const ende = zuDatum(z.end);
  const zeit = [uhrzeit(start), ende ? `bis ${uhrzeit(ende)}` : null].filter(Boolean).join(' ');

  return (
    <Seite onRefresh={abgleichen} aktualisiert={laeuft}>
      <Aktionen
        merk={{ ref: z.id, art: 'sitzung', titel: z.name ?? 'Sitzung', untertitel: start ? tag(start) : null, body: z.body }}
        web={(json as { web?: string }).web ?? null}
        titel={`${z.name ?? 'Sitzung'}${start ? `, ${tag(start)}` : ''}`}
      />
      <Kopf titel={z.name ?? 'Sitzung'}>
        <T rolle="text" farbe="sekundaer">
          {start ? `${tag(start)}${zeit ? `, ${zeit}` : ''}` : 'Termin offen'}
        </T>
        {z.room ? (
          <T rolle="text" farbe="sekundaer" selectable>
            {z.room}
          </T>
        ) : null}
      </Kopf>
      {z.cancelled ? (
        <View style={{ paddingHorizontal: rand, paddingTop: abstand[4] }}>
          <Hinweis ton="warnung" titel="Diese Sitzung ist abgesagt." />
        </View>
      ) : null}

      {dateien.length ? (
        <Abschnitt
          titel="Unterlagen"
          rechts={stand && stand.gesamt > 0 ? <OfflineStand id={id} gesamt={stand.gesamt} offline={stand.offline} /> : null}
        >
          <Unterlagen dateien={dateien} einzug={rand} />
        </Abschnitt>
      ) : null}

      <Abschnitt titel="Tagesordnung" text={!tops.length}>
        {tops.length ? (
          <Mappe tops={tops} />
        ) : (
          <T rolle="text" farbe="sekundaer" style={{ paddingHorizontal: rand }}>
            Die Tagesordnung ist noch nicht veröffentlicht.
          </T>
        )}
      </Abschnitt>
    </Seite>
  );
}

/** Stand „offline“ der Unterlagen rechts neben der Überschrift: Knopf, Fortschritt oder Haken. */
function OfflineStand({ id, gesamt, offline }: { id: string; gesamt: number; offline: number }) {
  const { f } = useTheme();
  const [lauf, setLauf] = useState<{ fertig: number; gesamt: number } | null>(null);
  const [fehler, setFehler] = useState(0);
  if (lauf) {
    return (
      <View style={styles.stand} accessibilityLiveRegion="polite">
        <ActivityIndicator size="small" color={f.textSekundaer} />
        <T rolle="meta" farbe="sekundaer">
          {lauf.fertig} von {lauf.gesamt}
        </T>
      </View>
    );
  }
  if (offline >= gesamt) {
    const entfernen = async () => {
      await sitzungNichtMehrOffline(id);
      zeigeMeldung('Offline-Kopie entfernt');
    };
    return (
      <Pressable
        style={styles.stand}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Alle Unterlagen offline verfügbar"
        accessibilityHint="Fragt, ob die Unterlagen wieder vom Gerät gelöscht werden sollen."
        onPress={() => {
          if (Platform.OS === 'web') return;
          Alert.alert('Offline-Kopie entfernen?', 'Die Unterlagen dieser Sitzung werden vom Gerät gelöscht. Die Tagesordnung bleibt lesbar.', [
            { text: 'Abbrechen', style: 'cancel' },
            { text: 'Entfernen', style: 'destructive', onPress: () => void entfernen() },
          ]);
        }}
      >
        <Check size={16} color={f.akzentText} />
        <T rolle="meta" farbe="akzent" style={{ fontFamily: schrift.mittel }}>
          Offline
        </T>
      </Pressable>
    );
  }
  return (
    <Button
      klein
      variante="zweit"
      icon={Download}
      titel={fehler ? 'Erneut laden' : 'Offline speichern'}
      hinweis={fehler ? `${fehler === 1 ? 'Eine Unterlage' : `${fehler} Unterlagen`} ließen sich nicht laden.` : `Lädt ${gesamt} Unterlagen auf dieses Gerät.`}
      onPress={async () => {
        setLauf({ fertig: 0, gesamt });
        const r = await sitzungOffline(id, (fertig, g) => setLauf({ fertig, gesamt: g }));
        setFehler(r.fehler);
        setLauf(null);
        if (!r.fehler) zeigeMeldung('Offline gespeichert. Du findest die Sitzung unter Mehr, Offline und Speicher.');
      }}
    />
  );
}

/** Ergebnisse, die als erledigt gelten (Wortlaut der Ratsinformationssysteme) */
export function ergebnisTon(text: string): 'erfolg' | 'fehler' | 'neutral' {
  const t = text.toLowerCase();
  if (/abgelehnt|zurückgezogen|nicht beschlossen/.test(t)) return 'fehler';
  if (/beschlossen|angenommen|zugestimmt|zur kenntnis|empfohlen|einstimmig/.test(t)) return 'erfolg';
  return 'neutral';
}

/** Tagesordnung: Nummer in einer schmalen Spalte, Titel (höchstens drei Zeilen), darunter nur das Ergebnis. */
function Mappe({ tops }: { tops: TopZeile[] }) {
  const { f } = useTheme();
  const { rand } = useFensterklasse();
  return (
    <View accessibilityRole="list">
      {tops.map((t, i) => {
        const unter = !!t.number && t.number.includes('.');
        // Punkte ohne Nummer und ohne Ergebnis gliedern die Tagesordnung („Vorberatung von Ratsentscheidungen“)
        const zwischen = !t.number?.trim() && !t.result;
        if (zwischen) {
          return (
            <Pressable
              key={t.id}
              accessibilityRole="header"
              onPress={() => zuTop(t.id)}
              style={({ pressed }) => [styles.zwischen, { paddingHorizontal: rand }, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: f.linie }, pressed && { backgroundColor: f.gedrueckt }]}
            >
              <T rolle="meta" farbe="sekundaer" style={{ fontFamily: schrift.halbfett }}>
                {t.name ?? ''}
              </T>
            </Pressable>
          );
        }
        const vorZwischen = !!tops[i + 1] && !tops[i + 1].number?.trim() && !tops[i + 1].result;
        return (
          <Pressable
            key={t.id}
            accessibilityRole="button"
            accessibilityLabel={`TOP ${t.number ?? ''}: ${t.name ?? ''}${t.public ? '' : ', nichtöffentlich'}${t.result ? `, ${t.result}` : ''}`}
            onPress={() => zuTop(t.id)}
            style={({ pressed }) => [styles.top, { paddingLeft: rand }, pressed && { backgroundColor: f.gedrueckt }]}
          >
            <View style={styles.nummer}>
              <T rolle="ziffer" style={{ color: unter ? f.textLeise : f.textSekundaer }} numberOfLines={1}>
                {t.number ?? ''}
              </T>
            </View>
            <View
              style={[
                styles.topText,
                { paddingRight: rand },
                i < tops.length - 1 && !vorZwischen && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: f.linie },
              ]}
            >
              <T rolle={unter ? 'text' : 'zeile'} numberOfLines={3}>
                {t.name ?? 'Ohne Titel'}
              </T>
              {!t.public || t.result ? (
                <View style={styles.zusatz}>
                  {!t.public ? <Nichtoeffentlich /> : null}
                  {t.result ? <StatusPunkt ton={ergebnisTon(t.result)} text={t.result} /> : null}
                </View>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  zwischen: { paddingTop: abstand[4], paddingBottom: abstand[1] },
  stand: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
  top: { flexDirection: 'row', alignItems: 'stretch', minHeight: 48 },
  nummer: { width: 34, paddingTop: abstand[3] - 1 },
  topText: { flex: 1, paddingVertical: abstand[3] - 1, gap: 3 },
  zusatz: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: abstand[3], rowGap: abstand[1] },
});
