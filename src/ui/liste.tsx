import { ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { abstand, zielflaeche } from '@/design/tokens';

import { T } from './text';

type ZeileProps = {
  titel: string;
  untertitel?: string | null;
  /** Dritte Zeile: leiser Text oder ein Element (z. B. Ergebnis mit Statuspunkt) */
  meta?: ReactNode;
  vorne?: ReactNode;
  hinten?: ReactNode;
  onPress?: () => void;
  /** Ausgewählt (Liste und Detail nebeneinander) */
  gewaehlt?: boolean;
  /** Ohne Trennlinie (letzte Zeile eines Abschnitts) */
  ohneLinie?: boolean;
  titelZeilen?: number;
  untertitelZeilen?: number;
  beschriftung?: string;
  /** Vorlesetext der dritten Zeile, wenn sie ein Element ist */
  metaText?: string | null;
  einzug?: number;
  /** Pfeil rechts: nur in Menüs (Mehr, Konto), nicht in Inhaltslisten, wie in den Listen der Systeme */
  pfeil?: boolean;
};

/**
 * Eine Listenzeile. Ganze Zeile ist die Zielfläche; die Trennlinie beginnt am Text, damit Listen ruhig bleiben.
 */
export function Zeile({
  titel,
  untertitel,
  meta,
  vorne,
  hinten,
  onPress,
  gewaehlt,
  ohneLinie,
  titelZeilen = 3,
  untertitelZeilen = 2,
  beschriftung,
  metaText,
  einzug = 16,
  pfeil,
}: ZeileProps) {
  const { f } = useTheme();
  const inhalt = (
    <View style={[styles.zeile, { paddingLeft: einzug }]}>
      {vorne ? <View style={styles.vorne}>{vorne}</View> : null}
      <View
        style={[
          styles.mitte,
          { paddingRight: einzug },
          !ohneLinie && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: f.linie },
        ]}
      >
        <View style={styles.texte}>
          <T rolle="zeile" numberOfLines={titelZeilen}>
            {titel}
          </T>
          {untertitel ? (
            <T rolle="meta" farbe="sekundaer" numberOfLines={untertitelZeilen} style={{ marginTop: 1 }}>
              {untertitel}
            </T>
          ) : null}
          {typeof meta === 'string' ? (
            <T rolle="klein" farbe="leise" numberOfLines={1}>
              {meta}
            </T>
          ) : meta ? (
            <View style={{ marginTop: 2 }}>{meta}</View>
          ) : null}
        </View>
        {hinten}
        {onPress && pfeil && !hinten ? <ChevronRight size={18} color={f.textLeise} /> : null}
      </View>
    </View>
  );
  if (!onPress) {
    return <View accessible accessibilityLabel={beschriftung}>{inhalt}</View>;
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={beschriftung ?? [titel, untertitel, typeof meta === 'string' ? meta : metaText].filter(Boolean).join(', ')}
      accessibilityState={{ selected: !!gewaehlt }}
      onPress={onPress}
      style={({ pressed }) => [
        { backgroundColor: gewaehlt ? f.akzentFlaeche : 'transparent' },
        pressed && { backgroundColor: f.gedrueckt },
      ]}
    >
      {inhalt}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  zeile: { flexDirection: 'row', alignItems: 'stretch', minHeight: zielflaeche },
  vorne: { paddingVertical: abstand[3] - 1, paddingRight: abstand[3], justifyContent: 'center' },
  mitte: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: abstand[3] - 1, gap: abstand[2] },
  texte: { flex: 1, gap: 1 },
});
