/**
 * Tagesordnungspunkt: Nummer, Titel und Ergebnis oben; darunter, wohin er gehört (Sitzung, Vorlage), Beschluss,
 * Unterlagen und die eigene Notiz.
 */
import { CalendarDays, FileText } from 'lucide-react-native';
import { View } from 'react-native';

import { useAbfrage } from '@/data/abfrage';
import { dateienVon, top } from '@/data/repo';
import { useFensterklasse, useTheme } from '@/design/theme';
import { kurz, tag, vorlagenart, zuDatum } from '@/lib/format';
import { zuSitzung, zuVorlage } from '@/navigation/wege';
import { Abschnitt, Laden, Leer, StatusPunkt } from '@/ui/bausteine';
import { Zeile } from '@/ui/liste';
import { Kopf, Seite, Spalte } from '@/ui/seite';
import { T } from '@/ui/text';

import { Aktionen } from './aktionen';
import { Notiz } from './notiz';
import { ergebnisTon } from './sitzung';
import { Nichtoeffentlich, Unterlagen } from './teile';

export function TopInhalt({ id }: { id: string }) {
  const { f } = useTheme();
  const { rand } = useFensterklasse();
  const t = useAbfrage(() => top(id), ['agenda_item', 'meeting', 'paper', 'consultation'], [id]);
  const dateien = useAbfrage(() => dateienVon(id), ['file', 'file_link'], [id]).daten ?? [];
  if (t.laedt && !t.daten) return <Laden />;
  if (!t.daten) return <Leer titel="Tagesordnungspunkt nicht gefunden" />;
  const z = t.daten;
  const start = zuDatum(z.meeting_start);
  const symbol = (Icon: typeof FileText) => <Icon size={20} color={f.textSekundaer} />;
  return (
    <Seite>
      <Aktionen
        merk={{ ref: z.id, art: 'top', titel: z.name ?? 'TOP', untertitel: `${z.meeting_name ?? ''}${start ? `, ${tag(start)}` : ''}`, body: null }}
        titel={z.name ?? 'TOP'}
      />
      <Kopf ueber={z.number ? `TOP ${z.number}` : 'Tagesordnungspunkt'} titel={z.name ?? 'Ohne Titel'}>
        {!z.public || z.result ? (
          <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap', marginTop: 2 }}>
            {!z.public ? <Nichtoeffentlich /> : null}
            {z.result ? <StatusPunkt ton={ergebnisTon(z.result)} text={z.result} /> : null}
          </View>
        ) : null}
      </Kopf>
      <Abschnitt>
        <Zeile
          titel={z.meeting_name ?? 'Sitzung'}
          untertitel={start ? tag(start) : null}
          vorne={symbol(CalendarDays)}
          onPress={() => zuSitzung(z.meeting)}
          ohneLinie={!z.paper_id}
          einzug={rand}
          beschriftung={`Sitzung: ${z.meeting_name ?? ''}${start ? `, ${tag(start)}` : ''}`}
        />
        {z.paper_id ? (
          <Zeile
            titel={vorlagenart(z.paper_type) ?? 'Vorlage'}
            untertitel={[z.paper_reference, z.paper_date ? kurz(z.paper_date) : null].filter(Boolean).join(', ') || null}
            vorne={symbol(FileText)}
            onPress={() => z.paper_id && zuVorlage(z.paper_id)}
            ohneLinie
            einzug={rand}
            beschriftung={`Vorlage ${z.paper_reference ?? ''} öffnen`}
          />
        ) : null}
      </Abschnitt>
      {z.resolution_text ? (
        <Abschnitt titel="Beschluss" text>
          <View style={{ paddingHorizontal: rand }}>
            <Spalte>
              <T rolle="lesen" selectable>
                {z.resolution_text}
              </T>
            </Spalte>
          </View>
        </Abschnitt>
      ) : null}
      {dateien.length ? (
        <Abschnitt titel="Unterlagen">
          <Unterlagen dateien={dateien} einzug={rand} />
        </Abschnitt>
      ) : null}
      <Abschnitt titel="Notiz" text>
        <View style={{ paddingHorizontal: rand }}>
          <Spalte>
            <Notiz bezug={z.id} art="top" top />
          </Spalte>
        </View>
      </Abschnitt>
    </Seite>
  );
}
