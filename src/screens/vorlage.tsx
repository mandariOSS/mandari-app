import { StyleSheet, View } from 'react-native';

import { useAbfrage } from '@/data/abfrage';
import { beratungen, dateienVon, vorlage, vorlagenJson } from '@/data/repo';
import { useFensterklasse, useTheme } from '@/design/theme';
import { abstand } from '@/design/tokens';
import { kurz, vorlagenart, wann, zuDatum } from '@/lib/format';
import { zuSitzung } from '@/navigation/wege';
import { useAbgleich } from '@/sync/abgleich';
import { Abschnitt, Beschreibung, Kalenderblatt, Laden, Leer, StatusPunkt } from '@/ui/bausteine';
import { Zeile } from '@/ui/liste';
import { Seite, Spalte } from '@/ui/seite';
import { T } from '@/ui/text';

import { Aktionen } from './aktionen';
import { Notiz } from './notiz';
import { ergebnisTon } from './sitzung';
import { Unterlagen } from './teile';

export function VorlageInhalt({ id }: { id: string }) {
  const { f } = useTheme();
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

  return (
    <Seite onRefresh={abgleichen} aktualisiert={laeuft}>
      <View style={{ paddingHorizontal: rand, paddingTop: abstand[4], gap: abstand[2] }}>
        <Spalte>
          <T rolle="meta" farbe="sekundaer" selectable>
            {[vorlagenart(z.paper_type), z.reference].filter(Boolean).join(' ')}
          </T>
          <T rolle="titel" ueberschrift selectable>
            {z.name ?? z.reference ?? 'Vorlage'}
          </T>
        </Spalte>
        <Beschreibung
          eintraege={[
            ['Datum', z.date ? kurz(z.date) : null],
            ['Eingebracht von', urheber],
          ]}
        />
        <Aktionen
          merk={{ ref: z.id, art: 'vorlage', titel: z.name ?? z.reference ?? 'Vorlage', untertitel: z.reference, body: z.body }}
          web={(j as { web?: string }).web ?? null}
          titel={`${z.reference ?? ''} ${z.name ?? ''}`.trim()}
        />
      </View>

      {zusammenfassung ? (
        <Abschnitt titel="Zusammenfassung">
          <View style={{ paddingHorizontal: rand, gap: abstand[2] }}>
            <Spalte>
              <T rolle="lesen" selectable>
                {zusammenfassung}
              </T>
              {ki ? (
                <T rolle="klein" farbe="leise" style={{ marginTop: abstand[2] }}>
                  Automatisch aus den Unterlagen erstellt. Maßgeblich ist die Vorlage selbst.
                </T>
              ) : null}
            </Spalte>
          </View>
        </Abschnitt>
      ) : null}

      {dateien.length ? (
        <Abschnitt titel="Unterlagen">
          <Unterlagen dateien={dateien} einzug={rand} />
        </Abschnitt>
      ) : null}

      {folge.length ? (
        <Abschnitt titel="Beratungsfolge">
          {folge.map((b, i) => {
            const d = zuDatum(b.meeting_start);
            return (
              <Zeile
                key={b.id}
                titel={b.meeting_name ?? 'Sitzung'}
                untertitel={
                  [d ? wann(d) : null, b.role, b.authoritative ? 'entscheidet' : null, b.top_number ? `TOP ${b.top_number}` : null]
                    .filter(Boolean)
                    .join(', ') || null
                }
                vorne={d ? <Kalenderblatt datum={d} abgesagt={!!b.cancelled} /> : <View style={[styles.ohneDatum, { borderColor: f.linie }]} />}
                meta={b.result ? <StatusPunkt ton={ergebnisTon(b.result)} text={b.result} /> : null}
                metaText={b.result}
                onPress={b.meeting && b.meeting_name ? () => b.meeting && zuSitzung(b.meeting) : undefined}
                ohneLinie={i === folge.length - 1}
                einzug={rand}
              />
            );
          })}
        </Abschnitt>
      ) : null}

      <Abschnitt titel="Notiz">
        <View style={{ paddingHorizontal: rand }}>
          <Spalte>
            <Notiz bezug={z.id} art="vorlage" />
          </Spalte>
        </View>
      </Abschnitt>
    </Seite>
  );
}

const styles = StyleSheet.create({
  ohneDatum: { width: 44, height: 48, borderWidth: 1, borderRadius: 6, borderStyle: 'dashed' },
});
