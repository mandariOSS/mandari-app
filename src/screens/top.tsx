import { View } from 'react-native';

import { useAbfrage } from '@/data/abfrage';
import { dateienVon, top } from '@/data/repo';
import { useFensterklasse } from '@/design/theme';
import { abstand } from '@/design/tokens';
import { tag, zuDatum } from '@/lib/format';
import { zuSitzung, zuVorlage } from '@/navigation/wege';
import { Abschnitt, Laden, Leer, StatusPunkt } from '@/ui/bausteine';
import { Zeile } from '@/ui/liste';
import { Seite, Spalte } from '@/ui/seite';
import { T } from '@/ui/text';

import { Aktionen } from './aktionen';
import { Notiz } from './notiz';
import { Nichtoeffentlich, Unterlagen } from './teile';

export function TopInhalt({ id }: { id: string }) {
  const { rand } = useFensterklasse();
  const t = useAbfrage(() => top(id), ['agenda_item', 'meeting', 'paper', 'consultation'], [id]);
  const dateien = useAbfrage(() => dateienVon(id), ['file', 'file_link'], [id]).daten ?? [];
  if (t.laedt && !t.daten) return <Laden />;
  if (!t.daten) return <Leer titel="Tagesordnungspunkt nicht gefunden" />;
  const z = t.daten;
  const start = zuDatum(z.meeting_start);
  return (
    <Seite>
      <View style={{ paddingHorizontal: rand, paddingTop: abstand[4], gap: abstand[2] }}>
        <Spalte>
          <T rolle="meta" farbe="sekundaer">
            TOP {z.number ?? ''}
          </T>
          <T rolle="titel" ueberschrift selectable>
            {z.name ?? 'Ohne Titel'}
          </T>
        </Spalte>
        <View style={{ flexDirection: 'row', gap: abstand[3], flexWrap: 'wrap' }}>
          {!z.public ? <Nichtoeffentlich /> : null}
          {z.result ? <StatusPunkt ton="neutral" text={z.result} /> : null}
        </View>
        <Aktionen
          merk={{ ref: z.id, art: 'top', titel: z.name ?? 'TOP', untertitel: `${z.meeting_name ?? ''}${start ? `, ${tag(start)}` : ''}`, body: null }}
          titel={z.name ?? 'TOP'}
        />
      </View>
      <Abschnitt titel={z.paper_id ? 'Sitzung und Vorlage' : 'Sitzung'}>
        <Zeile titel={z.meeting_name ?? 'Sitzung'} untertitel={start ? tag(start) : null} onPress={() => zuSitzung(z.meeting)} ohneLinie={!z.paper_id} einzug={rand} />
        {z.paper_id ? (
          <Zeile titel={z.paper_name ?? 'Vorlage'} untertitel={z.paper_reference ? `Vorlage ${z.paper_reference}` : 'Vorlage'} onPress={() => z.paper_id && zuVorlage(z.paper_id)} ohneLinie einzug={rand} />
        ) : null}
      </Abschnitt>
      {z.resolution_text ? (
        <Abschnitt titel="Beschluss">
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
      <Abschnitt titel="Notiz">
        <View style={{ paddingHorizontal: rand }}>
          <Spalte>
            <Notiz bezug={z.id} art="top" top />
          </Spalte>
        </View>
      </Abschnitt>
    </Seite>
  );
}
