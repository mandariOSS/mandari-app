import { Check, Search, X } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View, type ViewStyle } from 'react-native';

import { useFensterklasse, useTheme } from '@/design/theme';
import { abstand, radius, schrift } from '@/design/tokens';

import { Button } from './button';
import { T } from './text';

/**
 * Abschnitt mit Überschrift. `band` setzt eine eigene, vollbreite Fläche, damit Bereiche auch auf dem
 * Smartphone klar getrennt sind (keine Kästen in Kästen).
 */
export function Abschnitt({
  titel,
  aktion,
  band,
  children,
  style,
}: {
  titel?: string;
  aktion?: { titel: string; onPress: () => void };
  band?: 'inhalt' | 'gruppe';
  children: ReactNode;
  style?: ViewStyle;
}) {
  const { f } = useTheme();
  const { rand } = useFensterklasse();
  return (
    <View
      style={[
        styles.abschnitt,
        band === 'gruppe' && { backgroundColor: f.gruppe },
        band === 'inhalt' && { backgroundColor: f.inhalt },
        style,
      ]}
    >
      {titel ? (
        <View style={[styles.kopf, { paddingHorizontal: rand }]}>
          <T rolle="abschnitt" ueberschrift style={{ flex: 1 }}>
            {titel}
          </T>
          {aktion ? <Button variante="still" titel={aktion.titel} onPress={aktion.onPress} style={{ marginRight: -abstand[2] }} /> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

type Ton = 'info' | 'erfolg' | 'warnung' | 'fehler';

/** Hinweis nach KERN: Titel, kurzer Text, höchstens eine Aktion. Nur zeigen, wenn man etwas tun kann. */
export function Hinweis({
  ton = 'info',
  titel,
  text,
  aktion,
  style,
}: {
  ton?: Ton;
  titel: string;
  text?: string;
  aktion?: { titel: string; onPress: () => void };
  style?: ViewStyle;
}) {
  const { f } = useTheme();
  const farben = f[ton];
  return (
    <View
      accessibilityRole={ton === 'fehler' ? 'alert' : undefined}
      style={[styles.hinweis, { backgroundColor: farben.flaeche, borderLeftColor: farben.text }, style]}
    >
      <T rolle="zeile" style={{ color: farben.text }}>
        {titel}
      </T>
      {text ? <T rolle="meta">{text}</T> : null}
      {aktion ? <Button variante="still" titel={aktion.titel} onPress={aktion.onPress} buendig /> : null}
    </View>
  );
}

/** Status als Punkt mit Text, nie Farbe allein. */
export function StatusPunkt({ ton, text }: { ton: Ton | 'neutral' | 'akzent'; text: string }) {
  const { f } = useTheme();
  const farbe = ton === 'neutral' ? f.textLeise : ton === 'akzent' ? f.akzent : f[ton].text;
  return (
    <View style={styles.status}>
      <View style={[styles.punkt, { backgroundColor: farbe }]} />
      <T rolle="meta" farbe="sekundaer">
        {text}
      </T>
    </View>
  );
}

/** Beschreibungsliste (KERN „Description List“) für Metadaten. */
/** Name und Wert untereinander; steht immer in einem schon eingerückten Bereich. */
export function Beschreibung({ eintraege }: { eintraege: [string, string | null | undefined][] }) {
  const sichtbar = eintraege.filter(([, wert]) => wert);
  if (!sichtbar.length) return null;
  return (
    <View style={{ gap: abstand[2] }}>
      {sichtbar.map(([name, wert]) => (
        <View key={name} style={styles.beschreibung} accessible accessibilityLabel={`${name}: ${wert}`}>
          <T rolle="meta" farbe="sekundaer" style={styles.beschreibungName}>
            {name}
          </T>
          <T rolle="meta" style={{ flex: 1 }}>
            {wert}
          </T>
        </View>
      ))}
    </View>
  );
}

/** Leerer Zustand: sagt, was fehlt und was man tun kann. */
export function Leer({ titel, text, aktion }: { titel: string; text?: string; aktion?: { titel: string; onPress: () => void } }) {
  const { rand } = useFensterklasse();
  return (
    <View style={[styles.leer, { paddingHorizontal: rand }]}>
      <T rolle="abschnitt">{titel}</T>
      {text ? (
        <T rolle="text" farbe="sekundaer">
          {text}
        </T>
      ) : null}
      {aktion ? <Button variante="haupt" titel={aktion.titel} onPress={aktion.onPress} style={{ marginTop: 8 }} /> : null}
    </View>
  );
}

export function Laden({ text }: { text?: string }) {
  const { f } = useTheme();
  return (
    <View style={styles.laden} accessibilityRole="progressbar" accessibilityLabel={text ?? 'Wird geladen'}>
      <ActivityIndicator color={f.textSekundaer} />
      {text ? (
        <T rolle="meta" farbe="sekundaer">
          {text}
        </T>
      ) : null}
    </View>
  );
}

export function Suchfeld({
  wert,
  onChange,
  platzhalter,
  autoFocus,
  beschriftung,
  onSubmit,
}: {
  wert: string;
  onChange: (text: string) => void;
  platzhalter: string;
  autoFocus?: boolean;
  beschriftung: string;
  onSubmit?: () => void;
}) {
  const { f } = useTheme();
  // Der Fokus zeigt sich am ganzen Feld (mit Lupe und Leeren), nicht nur an der inneren Eingabe.
  const [fokus, setFokus] = useState(false);
  return (
    <View
      style={[
        styles.suche,
        { backgroundColor: f.gruppe, borderColor: fokus ? f.fokus : f.feldrand, outlineColor: f.fokus, outlineWidth: fokus ? 1 : 0 },
      ]}
    >
      <Search size={18} color={f.textSekundaer} />
      <TextInput
        accessibilityLabel={beschriftung}
        value={wert}
        onChangeText={onChange}
        placeholder={platzhalter}
        placeholderTextColor={f.textLeise}
        autoFocus={autoFocus}
        autoCorrect={false}
        returnKeyType="search"
        onSubmitEditing={onSubmit}
        onFocus={() => setFokus(true)}
        onBlur={() => setFokus(false)}
        style={[styles.sucheEingabe, { color: f.text }]}
        maxFontSizeMultiplier={2}
      />
      {wert ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Suche leeren" onPress={() => onChange('')} hitSlop={10}>
          <X size={18} color={f.textSekundaer} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Umschalter zwischen wenigen gleichrangigen Ansichten. */
export function Segment<W extends string>({
  optionen,
  wert,
  onChange,
  beschriftung,
}: {
  optionen: { wert: W; titel: string }[];
  wert: W;
  onChange: (w: W) => void;
  beschriftung: string;
}) {
  const { f } = useTheme();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={beschriftung} style={[styles.segment, { backgroundColor: f.gruppe }]}>
      {optionen.map((o) => {
        const aktiv = o.wert === wert;
        return (
          <Pressable
            key={o.wert}
            accessibilityRole="tab"
            accessibilityState={{ selected: aktiv }}
            onPress={() => onChange(o.wert)}
            style={[styles.segmentTeil, aktiv && { backgroundColor: f.erhoeht, borderColor: f.linie, borderWidth: 1 }]}
          >
            <T rolle="meta" style={{ fontFamily: aktiv ? schrift.halbfett : schrift.mittel, color: aktiv ? f.text : f.textSekundaer }}>
              {o.titel}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Kalenderblatt-Kopf einer Sitzung: Wochentag und Tag, wie in der Terminumfrage von Work. */
export function Kalenderblatt({ datum, abgesagt }: { datum: Date; abgesagt?: boolean }) {
  const { f } = useTheme();
  const wochentag = datum.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '');
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={[styles.blatt, { borderColor: abgesagt ? f.linie : f.akzent, backgroundColor: f.inhalt }]}
    >
      <View style={[styles.blattKopf, { backgroundColor: abgesagt ? f.gruppe : f.akzent }]}>
        <T rolle="klein" style={{ color: abgesagt ? f.textSekundaer : f.aufAkzent, fontFamily: schrift.halbfett, fontSize: 11, lineHeight: 14 }}>
          {wochentag}
        </T>
      </View>
      <T rolle="ziffer" style={{ fontSize: 18, lineHeight: 24, color: abgesagt ? f.textLeise : f.text }}>
        {datum.getDate()}
      </T>
    </View>
  );
}

/** Erledigt-Haken einer Aufgabe; Zielfläche 48. */
export function Haken({ an, onPress, beschriftung }: { an: boolean; onPress: () => void; beschriftung: string }) {
  const { f } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: an }}
      accessibilityLabel={beschriftung}
      onPress={onPress}
      hitSlop={12}
      style={[styles.haken, { borderColor: an ? f.akzent : f.feldrand, backgroundColor: an ? f.akzent : 'transparent' }]}
    >
      {an ? <Check size={16} color={f.aufAkzent} strokeWidth={3} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  abschnitt: { paddingVertical: abstand[4] },
  kopf: { flexDirection: 'row', alignItems: 'center', minHeight: 44, marginBottom: abstand[1] },
  hinweis: { borderLeftWidth: 4, borderRadius: radius.klein, padding: abstand[3], gap: abstand[1] },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  punkt: { width: 8, height: 8, borderRadius: 4 },
  beschreibung: { flexDirection: 'row', gap: abstand[3] },
  beschreibungName: { width: 128 },
  leer: { paddingVertical: abstand[8], gap: abstand[2], alignItems: 'flex-start' },
  laden: { padding: abstand[6], alignItems: 'center', gap: abstand[2] },
  suche: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: abstand[2],
    minHeight: 44,
    borderRadius: radius.gross,
    paddingHorizontal: abstand[3],
    borderWidth: StyleSheet.hairlineWidth,
  },
  sucheEingabe: { flex: 1, fontFamily: schrift.normal, fontSize: 16, paddingVertical: 10, outlineWidth: 0 },
  segment: { flexDirection: 'row', borderRadius: radius.gross, padding: 3, gap: 3 },
  segmentTeil: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: radius.normal, paddingHorizontal: 8 },
  blatt: { width: 44, borderWidth: 1, borderRadius: radius.normal, overflow: 'hidden', alignItems: 'center' },
  blattKopf: { alignSelf: 'stretch', alignItems: 'center', paddingVertical: 1 },
  haken: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
