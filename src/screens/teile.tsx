/** Wiederkehrende Zeilen: Sitzung mit Kalenderblatt, Vorlage, Unterlage. */
import { Check, FileText, Lock } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { DateiZeile, SitzungZeile, VorlageZeile } from '@/data/repo';
import { useTheme } from '@/design/theme';
import { abstand } from '@/design/tokens';
import { groesse, kurz, seiten, uhrzeit, vorlagenart, wann, zuDatum } from '@/lib/format';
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
      vorne={start ? <Kalenderblatt datum={start} abgesagt={!!s.cancelled} /> : null}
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
      untertitel={[v.reference, vorlagenart(v.paper_type), v.date ? kurz(v.date) : null].filter(Boolean).join(', ') || null}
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
export function Unterlagen({ dateien, einzug }: { dateien: (DateiZeile & { role?: string })[]; einzug?: number }) {
  const { f } = useTheme();
  if (!dateien.length) return null;
  return (
    <View>
      {dateien.map((d, i) => {
        const offline = dateiVorhanden(d);
        const art = d.role && ROLLEN[d.role] ? ROLLEN[d.role] : null;
        const titel = d.name ?? d.file_name ?? 'Unterlage';
        return (
          <Zeile
            key={d.id}
            titel={art && !titel.toLowerCase().includes(art.toLowerCase()) ? `${art}: ${titel}` : titel}
            untertitel={[seiten(d.page_count), groesse(d.size), d.date ? kurz(d.date) : null].filter(Boolean).join(', ') || null}
            vorne={<FileText size={20} color={f.textSekundaer} />}
            hinten={offline ? <Check size={18} color={f.akzentText} accessibilityLabel="offline verfügbar" /> : undefined}
            onPress={() => zuDokument(d.id)}
            ohneLinie={i === dateien.length - 1}
            titelZeilen={2}
            einzug={einzug}
            beschriftung={`${titel}${offline ? ', offline verfügbar' : ''}`}
          />
        );
      })}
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
  np: { flexDirection: 'row', alignItems: 'center', gap: abstand[1] },
});
