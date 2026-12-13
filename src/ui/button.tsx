import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { useTheme } from '@/design/theme';
import { abstand } from '@/design/tokens';

import { T } from './text';

type Variante = 'haupt' | 'zweit' | 'still' | 'gefahr';

type Props = {
  titel: string;
  onPress: () => void;
  variante?: Variante;
  icon?: LucideIcon;
  laedt?: boolean;
  deaktiviert?: boolean;
  /** Volle Breite (nur auf schmalen Bildschirmen sinnvoll) */
  breit?: boolean;
  hinweis?: string;
  /** Stiller Knopf unter Text: Die Schrift steht bündig mit dem Text darüber statt um den Innenabstand eingerückt. */
  buendig?: boolean;
  /** Kleiner Knopf in Kopfzeilen von Abschnitten; die Zielfläche bleibt über hitSlop groß genug. */
  klein?: boolean;
  style?: ViewStyle;
};

/** Knopf mit einer klaren Aufgabe. Höhe 44 pt; die Zielfläche bleibt mindestens 48 dp. */
export function Button({ titel, onPress, variante = 'zweit', icon: Icon, laedt, deaktiviert, breit, hinweis, buendig, klein, style }: Props) {
  const { f } = useTheme();
  const aus = deaktiviert || laedt;
  const farbe =
    variante === 'haupt' ? f.aufAkzent : variante === 'gefahr' ? f.fehler.text : f.akzentText;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={titel}
      accessibilityHint={hinweis}
      accessibilityState={{ disabled: !!aus, busy: !!laedt }}
      disabled={aus}
      onPress={onPress}
      hitSlop={klein ? 8 : 4}
      style={({ pressed }) => [
        styles.knopf,
        klein && styles.klein,
        breit && styles.breit,
        variante === 'haupt' && { backgroundColor: f.akzent },
        variante === 'zweit' && { backgroundColor: f.akzentFlaeche },
        variante === 'gefahr' && { borderWidth: 1, borderColor: f.fehler.text },
        variante === 'still' && styles.still,
        buendig && styles.buendig,
        pressed && { opacity: 0.75 },
        aus && { opacity: 0.5 },
        style,
      ]}
    >
      <View style={styles.innen}>
        {laedt ? <ActivityIndicator size="small" color={farbe} /> : Icon ? <Icon size={klein ? 16 : 18} color={farbe} /> : null}
        <T rolle="zeile" style={{ color: farbe, fontSize: klein ? 14 : 15 }} numberOfLines={1}>
          {titel}
        </T>
      </View>
    </Pressable>
  );
}

/** Nur ein Symbol, mit Beschriftung für den Screenreader. */
export function SymbolKnopf({
  icon: Icon,
  beschriftung,
  onPress,
  aktiv,
  farbe,
}: {
  icon: LucideIcon;
  beschriftung: string;
  onPress: () => void;
  aktiv?: boolean;
  /** Farbe des Symbols, wenn es nicht aktiv ist (in Kopfleisten die Farbe der Leiste) */
  farbe?: string;
}) {
  const { f } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={beschriftung}
      accessibilityState={{ selected: !!aktiv }}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.symbol, pressed && { backgroundColor: f.gedrueckt }]}
    >
      <Icon size={22} color={aktiv ? f.akzentText : (farbe ?? f.textSekundaer)} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Knöpfe rund wie in Material 3 und iOS; 44 hoch, damit sie sich gut treffen lassen
  knopf: {
    minHeight: 44,
    paddingHorizontal: abstand[5],
    borderRadius: 22,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  klein: { minHeight: 32, paddingHorizontal: abstand[3], borderRadius: 16 },
  breit: { alignSelf: 'stretch' },
  still: { paddingHorizontal: abstand[2] },
  buendig: { marginLeft: -abstand[2], alignSelf: 'flex-start' },
  innen: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: abstand[2] },
  symbol: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
