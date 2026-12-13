/** Wiederkehrende Zeilen: Sitzung mit Kalenderblatt, Vorlage, Unterlage. */
import { Check, FileText, Lock } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { DateiZeile, SitzungZeile, VorlageZeile } from '@/data/repo';
import { useTheme } from '@/design/theme';
import { abstand, schrift } from '@/design/tokens';
import { groesse, kurz, seiten, tagKurz, uhrzeit, vorlagenart, wann, zuDatum } from '@/lib/format';
import { zuDokument } from '@/navigation/wege';
import { dateiVorhanden } from '@/sync/dateien';
import { Kalenderblatt, StatusPunkt } from '@/ui/bausteine';
import { Zeile } from '@/ui/liste';
import { T } from '@/ui/text';

export function SitzungsZeile({
  s,
  onPress,
  gewaehlt,
  ohneLinie,
  einzug,
  mitTag,
}: {
  s: SitzungZeile;
  onPress: () => void;
  gewaehlt?: boolean;
  ohneLinie?: boolean;
  einzug?: number;
  /** Ohne Monatsköpfe darüber (Start): „morgen“ oder „11. Jan.“ vor die Uhrzeit. */
  mitTag?: boolean;
}) {
  const start = zuDatum(s.start);
  const ort = [uhrzeit(s.start), s.room].filter(Boolean).join(', ');
  const meta = [mitTag && start ? wann(start) : null, ort].filter(Boolean).join(', ');
  return (
    <Zeile
      titel={s.name ?? 'Sitzung'}
      untertitel={meta || null}
      titelZeilen={2}
      untertitelZeilen={1}
      vorne={start ? <Kalenderblatt datum={start} abgesagt={!!s.cancelled} aufAkzent={gewaehlt} /> : null}
      hinten={s.cancelled ? <StatusPunkt ton="fehler" text="abgesagt" /> : s.offline ? <StatusPunkt ton="akzent" text="offline" /> : undefined}
      onPress={onPress}
      gewaehlt={gewaehlt}
      ohneLinie={ohneLinie}
      einzug={einzug}
      beschriftung={[s.name ?? 'Sitzung', start ? start.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }) : null, ort, s.cancelled ? 'abgesagt' : null]
        .filter(Boolean)
        .join(', ')}
    />
  );
}

export function VorlagenZeile({
  v,
  onPress,
  gewaehlt,
  ohneLinie,
  einzug,
}: {
  v: VorlageZeile;
  onPress: () => void;
  gewaehlt?: boolean;
  ohneLinie?: boolean;
  einzug?: number;
}) {
  return (
    <Zeile
      titel={v.name ?? v.reference ?? 'Vorlage'}
      untertitel={[vorlagenart(v.paper_type), v.date ? tagKurz(new Date(v.date)) : null].filter(Boolean).join(', ') || null}
      onPress={onPress}
      gewaehlt={gewaehlt}
      ohneLinie={ohneLinie}
      einzug={einzug}
    />
  );
}

const ROLLEN: Record<string, string> = {
  einladung: 'Einladung',
  ergebnis: 'Ergebnisprotokoll',
  wortprotokoll: 'Wortprotokoll',
  haupt: 'Vorlage',
  beschluss: 'Beschluss',
};

/** Unterlagen als Liste; offline vorhandene tragen einen Haken. */
/** Ab so vielen Unterlagen zeigt die Liste zuerst nur die ersten und darunter „Alle … anzeigen“. */
const KURZ = 4;

/** Dateinamen lesbar machen: „Lageplan_11552_LP_1“ wird „Lageplan 11552 LP 1“. */
function lesbar(name: string) {
  return name.replace(/_+/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

const nameSortierung = new Intl.Collator('de-DE', { numeric: true, sensitivity: 'base' });

/**
 * Hauptunterlagen (Einladung, Vorlage, Protokolle) in der Reihenfolge der Quelle zuerst,
 * danach Dokumente wie „Beschlussvorlage“ und zuletzt die Anlagen, jeweils in natürlicher Reihenfolge
 * (1.1, 1.2, 3.1 statt der Abrufreihenfolge).
 */
function ordnen<D extends DateiZeile & { role?: string }>(dateien: D[]): D[] {
  const haupt = dateien.filter((d) => d.role && ROLLEN[d.role]);
  const rest = dateien.filter((d) => !(d.role && ROLLEN[d.role]));
  const name = (d: D) => d.name ?? d.file_name ?? '';
  const anlage = (d: D) => (/^anlage/i.test(name(d).trim()) ? 1 : 0);
  rest.sort((a, b) => anlage(a) - anlage(b) || nameSortierung.compare(name(a), name(b)));
  return [...haupt, ...rest];
}

export function Unterlagen({ dateien, einzug }: { dateien: (DateiZeile & { role?: string })[]; einzug?: number }) {
  const { f } = useTheme();
  const [alle, setAlle] = useState(false);
  if (!dateien.length) return null;
  const geordnet = ordnen(dateien);
  const gekuerzt = !alle && geordnet.length > KURZ + 1;
  const sichtbar = gekuerzt ? geordnet.slice(0, KURZ) : geordnet;
  return (
    <View>
      {sichtbar.map((d, i) => {
        const offline = dateiVorhanden(d);
        const art = d.role && ROLLEN[d.role] ? ROLLEN[d.role] : null;
        const titel = lesbar(d.name ?? d.file_name ?? 'Unterlage');
        return (
          <Zeile
            key={d.id}
            titel={art && !titel.toLowerCase().includes(art.toLowerCase()) ? `${art}: ${titel}` : titel}
            untertitel={[seiten(d.page_count), groesse(d.size), d.date ? kurz(d.date) : null].filter(Boolean).join(', ') || null}
            vorne={<FileText size={20} color={f.textSekundaer} />}
            hinten={offline ? <Check size={18} color={f.akzentText} accessibilityLabel="offline verfügbar" /> : undefined}
            onPress={() => zuDokument(d.id)}
            ohneLinie={i === sichtbar.length - 1 && !gekuerzt}
            titelZeilen={2}
            einzug={einzug}
            beschriftung={`${titel}${offline ? ', offline verfügbar' : ''}`}
          />
        );
      })}
      {gekuerzt ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setAlle(true)}
          style={({ pressed }) => [styles.mehr, { paddingHorizontal: einzug ?? 16 }, pressed && { backgroundColor: f.gedrueckt }]}
        >
          <T rolle="text" farbe="akzent" style={{ fontFamily: schrift.mittel }}>
            Alle {dateien.length} Unterlagen anzeigen
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Nichtoeffentlich() {
  const { f } = useTheme();
  return (
    <View style={styles.np}>
      <Lock size={13} color={f.textLeise} />
      <T rolle="klein" farbe="leise">
        nichtöffentlich
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  mehr: { minHeight: 48, justifyContent: 'center' },
  np: { flexDirection: 'row', alignItems: 'center', gap: abstand[1] },
});
