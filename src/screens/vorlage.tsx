/**
 * Vorlage: oben Art, Titel und wo sie gerade steht. Dann die Zusammenfassung, der Weg durch die Gremien als Zeitleiste
 * und die Unterlagen. Aktenzeichen, Datum und Herkunft stehen unten unter „Details“.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useAbfrage } from '@/data/abfrage';
import { beratungen, dateienVon, vorlage, vorlagenJson } from '@/data/repo';
import { useFensterklasse, useTheme } from '@/design/theme';
import { abstand, type Farben, schrift } from '@/design/tokens';
import { kurz, tagKurz, vorlagenart, wann, zuDatum } from '@/lib/format';
import { zuSitzung } from '@/navigation/wege';
import { useAbgleich } from '@/sync/abgleich';
import { Abschnitt, Angaben, Laden, Leer, StatusPunkt } from '@/ui/bausteine';
import { Button } from '@/ui/button';
import { Kopf, Seite, Spalte } from '@/ui/seite';
import { T } from '@/ui/text';

import { Aktionen } from './aktionen';
import { Notiz } from './notiz';
import { ergebnisTon } from './sitzung';
import { Unterlagen } from './teile';

type Beratung = Awaited<ReturnType<typeof beratungen>>[number];

export function VorlageInhalt({ id }: { id: string }) {
  const { rand } = useFensterklasse();
  const { abgleichen, laeuft } = useAbgleich();
  const v = useAbfrage(() => vorlage(id), ['paper'], [id]);
  const folge = useAbfrage(() => beratungen(id), ['consultation', 'meeting', 'agenda_item'], [id]).daten ?? [];
  const dateien = useAbfrage(() => dateienVon(id), ['file', 'file_link'], [id]).daten ?? [];
  if (v.laedt && !v.daten) return <Laden />;
  if (!v.daten) return <Leer titel="Vorlage nicht gefunden" text="Sie ist auf diesem Gerät nicht (mehr) vorhanden." />;
  const z = v.daten;
  const j = vorlagenJson(z);
  const zusammenfassung = typeof j['mandari:summary'] === 'string' ? (j['mandari:summary'] as string) : null;
  const ki = j['mandari:summaryAiGenerated'] === true;
  const urheber = typeof j['mandari:originatorName'] === 'string' ? (j['mandari:originatorName'] as string) : null;
  const stand = standDerBeratung(folge);

  return (
    <Seite onRefresh={abgleichen} aktualisiert={laeuft}>
      <Aktionen
        merk={{ ref: z.id, art: 'vorlage', titel: z.name ?? z.reference ?? 'Vorlage', untertitel: z.reference, body: z.body }}
        web={(j as { web?: string }).web ?? null}
        titel={`${z.reference ?? ''} ${z.name ?? ''}`.trim()}
      />
      <Kopf ueber={vorlagenart(z.paper_type) ?? 'Vorlage'} titel={z.name ?? z.reference ?? 'Vorlage'}>
        {stand ? <StatusPunkt ton={stand.ton} text={stand.text} /> : null}
      </Kopf>

      {zusammenfassung ? (
        <Abschnitt titel="Zusammenfassung" text>
          <View style={{ paddingHorizontal: rand }}>
            <Spalte>
              <Aufklappbar text={zusammenfassung} />
              {ki ? (
                <T rolle="klein" farbe="leise" style={{ marginTop: abstand[2] }}>
                  Automatisch aus den Unterlagen erstellt. Maßgeblich ist die Vorlage selbst.
                </T>
              ) : null}
            </Spalte>
          </View>
        </Abschnitt>
      ) : null}

      {folge.length ? (
        <Abschnitt titel="Beratungsfolge">
          <Zeitleiste folge={folge} />
        </Abschnitt>
      ) : null}

      {dateien.length ? (
        <Abschnitt titel="Unterlagen">
          <Unterlagen dateien={dateien} einzug={rand} />
        </Abschnitt>
      ) : null}

      <Abschnitt titel="Details">
        <Angaben
          eintraege={[
            ['Aktenzeichen', z.reference],
            ['Art', vorlagenart(z.paper_type)],
            ['Datum', z.date ? kurz(z.date) : null],
            ['Eingebracht von', urheber],
          ]}
        />
      </Abschnitt>

      <Abschnitt titel="Notiz" text>
        <View style={{ paddingHorizontal: rand }}>
          <Spalte>
            <Notiz bezug={z.id} art="vorlage" />
          </Spalte>
        </View>
      </Abschnitt>
    </Seite>
  );
}

/** Wo steht die Vorlage? Das letzte Ergebnis, sonst die nächste angesetzte Beratung. */
function standDerBeratung(folge: Beratung[]): { ton: 'erfolg' | 'fehler' | 'neutral' | 'akzent'; text: string } | null {
  const mitErgebnis = folge.filter((b) => b.result && !b.cancelled);
  const letzte = mitErgebnis[mitErgebnis.length - 1];
  const jetzt = Date.now();
  const naechste = folge.find((b) => !b.cancelled && !b.result && (zuDatum(b.meeting_start)?.getTime() ?? 0) >= jetzt - 86_400_000);
  if (naechste?.meeting_name) {
    const d = zuDatum(naechste.meeting_start);
    return { ton: 'akzent', text: `Nächste Beratung: ${naechste.meeting_name}${d ? `, ${wann(d)}` : ''}` };
  }
  if (letzte?.result) {
    const d = zuDatum(letzte.meeting_start);
    return { ton: ergebnisTon(letzte.result), text: `${letzte.result}${letzte.meeting_name ? ` (${letzte.meeting_name}${d ? `, ${tagKurz(d)}` : ''})` : ''}` };
  }
  return null;
}

/** Langer Text zeigt zuerst acht Zeilen, „Weiterlesen“ öffnet den Rest. */
function Aufklappbar({ text }: { text: string }) {
  const [offen, setOffen] = useState(false);
  const lang = text.length > 520;
  return (
    <View>
      <T rolle="lesen" selectable numberOfLines={lang && !offen ? 8 : undefined}>
        {text}
      </T>
      {lang ? <Button variante="still" klein buendig titel={offen ? 'Weniger anzeigen' : 'Weiterlesen'} onPress={() => setOffen(!offen)} style={{ marginTop: abstand[1] }} /> : null}
    </View>
  );
}

function punktFarbe(b: Beratung, f: Farben): { fuellung: string; rand: string } {
  if (b.cancelled) return { fuellung: 'transparent', rand: f.feldrand };
  if (b.result) {
    const ton = ergebnisTon(b.result);
    const farbe = ton === 'erfolg' ? f.erfolg.text : ton === 'fehler' ? f.fehler.text : f.textLeise;
    return { fuellung: farbe, rand: farbe };
  }
  const d = zuDatum(b.meeting_start);
  if (d && d.getTime() > Date.now()) return { fuellung: f.karte, rand: f.akzent };
  return { fuellung: f.textLeise, rand: f.textLeise };
}

/** Beratungsfolge als Zeitleiste: Gremium, Datum und Rolle, darunter das Ergebnis. */
function Zeitleiste({ folge }: { folge: Beratung[] }) {
  const { f } = useTheme();
  const { rand } = useFensterklasse();
  return (
    <View accessibilityRole="list" style={{ paddingVertical: abstand[1] }}>
      {folge.map((b, i) => {
        const d = zuDatum(b.meeting_start);
        const rolle = b.role ?? (b.authoritative ? 'Entscheidung' : null);
        const meta = [d ? tagKurz(d) : null, rolle, b.cancelled ? 'abgesagt' : null].filter(Boolean).join(', ');
        const punkt = punktFarbe(b, f);
        const ton = b.result ? ergebnisTon(b.result) : 'neutral';
        const ergebnisFarbe = ton === 'erfolg' ? f.erfolg.text : ton === 'fehler' ? f.fehler.text : f.textSekundaer;
        const kannOeffnen = !!b.meeting && !!b.meeting_name;
        return (
          <Pressable
            key={b.id}
            disabled={!kannOeffnen}
            accessibilityRole="button"
            accessibilityLabel={[b.meeting_name ?? 'Sitzung', meta, b.result].filter(Boolean).join(', ')}
            onPress={() => b.meeting && zuSitzung(b.meeting)}
            style={({ pressed }) => [styles.schritt, { paddingLeft: rand }, pressed && { backgroundColor: f.gedrueckt }]}
          >
            <View style={styles.leiste}>
              <View style={[styles.linieOben, { backgroundColor: i > 0 ? f.linie : 'transparent' }]} />
              <View style={[styles.punkt, { backgroundColor: punkt.fuellung, borderColor: punkt.rand }]} />
              <View style={[styles.linieUnten, { backgroundColor: i < folge.length - 1 ? f.linie : 'transparent' }]} />
            </View>
            <View style={[styles.schrittText, { paddingRight: rand }]}>
              <T rolle="zeile" numberOfLines={2}>
                {b.meeting_name ?? 'Sitzung'}
              </T>
              {meta ? (
                <T rolle="meta" farbe="sekundaer">
                  {meta}
                </T>
              ) : null}
              {b.result ? (
                <T rolle="meta" style={{ color: ergebnisFarbe, fontFamily: schrift.mittel }}>
                  {b.result}
                </T>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  schritt: { flexDirection: 'row', alignItems: 'stretch' },
  leiste: { width: 12, alignItems: 'center' },
  linieOben: { width: 2, height: 13 },
  punkt: { width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  linieUnten: { width: 2, flex: 1 },
  schrittText: { flex: 1, paddingLeft: abstand[3], paddingVertical: abstand[2] + 1, gap: 1 },
});
