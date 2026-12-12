/**
 * Sitzung: Kopf, Unterlagen und die Tagesordnung im Stil einer gedruckten Sitzungsmappe (TOP-Nummern in
 * einer eigenen Spalte, Vorlage und Ergebnis darunter). Alles aus der lokalen Datenbank, also offline lesbar.
 */
import { Download } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useAbfrage } from '@/data/abfrage';
import {
  dateienEinerSitzung,
  dateienVon,
  sitzung,
  sitzungsJson,
  tagesordnung,
  type TopZeile,
} from '@/data/repo';
import { useFensterklasse, useTheme } from '@/design/theme';
import { abstand, schrift } from '@/design/tokens';
import { groesse, tag, uhrzeit, zuDatum } from '@/lib/format';
import { zuTop, zuVorlage } from '@/navigation/wege';
import { useAbgleich } from '@/sync/abgleich';
import { sitzungOffline } from '@/sync/dateien';
import { Abschnitt, Hinweis, Laden, Leer, StatusPunkt } from '@/ui/bausteine';
import { Button } from '@/ui/button';
import { Seite, Spalte } from '@/ui/seite';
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
      <View style={{ paddingHorizontal: rand, paddingTop: abstand[4], gap: abstand[2] }}>
        <Spalte>
          <T rolle="titel" ueberschrift selectable>
            {z.name ?? 'Sitzung'}
          </T>
          <T rolle="text" farbe="sekundaer">
            {start ? `${tag(start)}${zeit ? `, ${zeit}` : ''}` : 'Termin offen'}
          </T>
          {z.room ? (
            <T rolle="meta" farbe="sekundaer" selectable>
              {z.room}
            </T>
          ) : null}
        </Spalte>
        {z.cancelled ? <Hinweis ton="warnung" titel="Diese Sitzung ist abgesagt." style={{ marginTop: abstand[3] }} /> : null}
        <Aktionen
          merk={{ ref: z.id, art: 'sitzung', titel: z.name ?? 'Sitzung', untertitel: start ? tag(start) : null, body: z.body }}
          web={(json as { web?: string }).web ?? null}
          titel={`${z.name ?? 'Sitzung'}${start ? `, ${tag(start)}` : ''}`}
          vorne={stand && stand.gesamt > 0 ? <OfflineKnopf id={id} gesamt={stand.gesamt} offline={stand.offline} bytes={stand.bytes} /> : null}
        />
      </View>

      {dateien.length ? (
        <Abschnitt titel="Unterlagen">
          <Unterlagen dateien={dateien} einzug={rand} />
        </Abschnitt>
      ) : null}

      <Abschnitt titel="Tagesordnung">
        {tops.length ? (
          <Mappe tops={tops} />
        ) : (
          <T rolle="meta" farbe="sekundaer" style={{ paddingHorizontal: rand }}>
            Die Tagesordnung ist noch nicht veröffentlicht.
          </T>
        )}
      </Abschnitt>
    </Seite>
  );
}

function OfflineKnopf({ id, gesamt, offline, bytes }: { id: string; gesamt: number; offline: number; bytes: number }) {
  const [lauf, setLauf] = useState<{ fertig: number; gesamt: number } | null>(null);
  const [fehler, setFehler] = useState<number>(0);
  // Auf dem Telefon passt die Größe nicht neben Merken, Teilen und Browser; sie steht dann an den Unterlagen.
  const { klasse } = useFensterklasse();
  if (offline >= gesamt && !lauf) return <StatusPunkt ton="akzent" text={`Unterlagen offline (${gesamt})`} />;
  if (lauf) return <StatusPunkt ton="neutral" text={`Lädt ${lauf.fertig} von ${lauf.gesamt}`} />;
  return (
    <View style={{ gap: 2 }}>
      <Button
        variante="zweit"
        icon={Download}
        titel={`Offline speichern${bytes && klasse !== 'kompakt' ? ` (${groesse(bytes)})` : ''}`}
        onPress={async () => {
          setLauf({ fertig: 0, gesamt });
          const r = await sitzungOffline(id, (fertig, g) => setLauf({ fertig, gesamt: g }));
          setFehler(r.fehler);
          setLauf(null);
        }}
      />
      {fehler ? (
        <T rolle="klein" farbe="fehler">
          {fehler === 1 ? 'Eine Unterlage' : `${fehler} Unterlagen`} ließen sich nicht laden.
        </T>
      ) : null}
    </View>
  );
}

/** Ergebnisse, die als erledigt gelten (Wortlaut der Ratsinformationssysteme) */
export function ergebnisTon(text: string): 'erfolg' | 'fehler' | 'neutral' {
  const t = text.toLowerCase();
  if (/abgelehnt|zurückgezogen|nicht beschlossen/.test(t)) return 'fehler';
  if (/beschlossen|angenommen|zugestimmt|zur kenntnis|empfohlen|einstimmig/.test(t)) return 'erfolg';
  return 'neutral';
}

function Mappe({ tops }: { tops: TopZeile[] }) {
  const { f } = useTheme();
  const { rand } = useFensterklasse();
  return (
    <View accessibilityRole="list">
      {tops.map((t, i) => {
        const unter = !!t.number && t.number.includes('.');
        return (
          <Pressable
            key={t.id}
            accessibilityRole="button"
            accessibilityLabel={`TOP ${t.number ?? ''}: ${t.name ?? ''}${t.public ? '' : ', nichtöffentlich'}${t.result ? `, ${t.result}` : ''}`}
            onPress={() => zuTop(t.id)}
            style={({ pressed }) => [styles.top, { paddingLeft: rand }, pressed && { backgroundColor: f.gedrueckt }]}
          >
            <View style={styles.nummer}>
              <T rolle="ziffer" style={{ color: unter ? f.textSekundaer : f.text }}>
                {t.number ?? ''}
              </T>
            </View>
            <View
              style={[
                styles.topText,
                { paddingRight: rand },
                i < tops.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: f.linie },
              ]}
            >
              <T rolle={unter ? 'text' : 'zeile'} style={unter ? { fontFamily: schrift.normal } : undefined}>
                {t.name ?? 'Ohne Titel'}
              </T>
              {t.paper_reference || !t.public || t.result ? (
                <View style={styles.zusatz}>
                  {t.paper_reference && t.paper_id ? (
                    <Pressable
                      accessibilityRole="link"
                      accessibilityLabel={`Vorlage ${t.paper_reference}`}
                      hitSlop={8}
                      onPress={() => t.paper_id && zuVorlage(t.paper_id)}
                    >
                      <T rolle="klein" farbe="akzent" style={{ fontFamily: schrift.mittel }}>
                        {t.paper_reference}
                      </T>
                    </Pressable>
                  ) : null}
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
  top: { flexDirection: 'row', alignItems: 'stretch', minHeight: 48 },
  nummer: { width: 52, paddingTop: abstand[3] },
  topText: { flex: 1, paddingVertical: abstand[3], gap: abstand[1] },
  zusatz: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: abstand[3], rowGap: abstand[1] },
});
