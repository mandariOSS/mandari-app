import { Check, Search, X } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View, type ViewStyle } from 'react-native';

import { useFensterklasse, useTheme } from '@/design/theme';
import { abstand, radius, schrift } from '@/design/tokens';

import { Button } from './button';
import { T } from './text';

/**
 * Abschnitt: Überschrift über einer Gruppe. Die Gruppe ist eine ruhige Fläche auf dem Seitengrund, wie in den
 * Listen der Systeme; so bleiben Bereiche auch auf dem Telefon klar getrennt. Eine Ebene, keine Kästen in Kästen.
 * `text` gibt der Gruppe Luft oben und unten für Fließtext; `frei` lässt die Gruppe weg (Leerzustände, Knöpfe).
 */
export function Abschnitt({
  titel,
  aktion,
  rechts,
  text,
  frei,
  children,
  style,
}: {
  titel?: string;
  aktion?: { titel: string; onPress: () => void };
  /** Eigenes Element rechts neben der Überschrift (z. B. Offline-Stand) */
  rechts?: ReactNode;
  text?: boolean;
  frei?: boolean;
  children: ReactNode;
  style?: ViewStyle;
}) {
  const { rand } = useFensterklasse();
  return (
    <View style={[styles.abschnitt, style]}>
      {titel ? (
        <View style={[styles.kopf, { paddingLeft: rand + 4, paddingRight: rand }]}>
          <T rolle="abschnitt" ueberschrift style={{ flex: 1 }}>
            {titel}
          </T>
          {rechts}
          {aktion ? <Button variante="still" titel={aktion.titel} onPress={aktion.onPress} klein style={{ marginRight: -abstand[2] }} /> : null}
        </View>
      ) : null}
      {frei ? children : <Gruppe text={text}>{children}</Gruppe>}
    </View>
  );
}

/** Ruhige Fläche auf dem Seitengrund, Ecken rund wie die Listen der Systeme. */
export function Gruppe({ children, text, style }: { children: ReactNode; text?: boolean; style?: ViewStyle }) {
  const { f } = useTheme();
  const { rand } = useFensterklasse();
  return (
    <View style={[styles.gruppe, { marginHorizontal: rand, backgroundColor: f.karte }, text && styles.gruppeText, style]}>{children}</View>
  );
}

/** Angaben als Zeilen in einer Gruppe: Name klein darüber, Wert darunter (lange Werte brechen sauber um). */
export function Angaben({ eintraege }: { eintraege: [string, string | null | undefined][] }) {
  const { f } = useTheme();
  const { rand } = useFensterklasse();
  const sichtbar = eintraege.filter(([, wert]) => wert);
  if (!sichtbar.length) return null;
  return (
    <View>
      {sichtbar.map(([name, wert], i) => (
        <View
          key={name}
          accessible
          accessibilityLabel={`${name}: ${wert}`}
          style={[
            styles.angabe,
            { marginLeft: rand, paddingRight: rand },
            i < sichtbar.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: f.linie },
          ]}
        >
          <T rolle="text" farbe="sekundaer">
            {name}
          </T>
          <T rolle="text" selectable style={styles.angabeWert}>
            {wert}
          </T>
        </View>
      ))}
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
      <T rolle="meta" farbe="sekundaer" style={{ flexShrink: 1 }}>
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

/** Datum einer Sitzung als kleine Kachel: Wochentag und Tag auf der Akzentfläche. */
/** Datumskachel; in einer ausgewählten Zeile (Akzentfläche) hebt sie sich hell davon ab. */
export function Kalenderblatt({ datum, abgesagt, aufAkzent }: { datum: Date; abgesagt?: boolean; aufAkzent?: boolean }) {
  const { f } = useTheme();
  const wochentag = datum.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '');
  const farbe = abgesagt ? f.textLeise : f.akzentText;
  const flaeche = aufAkzent ? f.karte : abgesagt ? f.gruppe : f.akzentFlaeche;
  return (
    <View importantForAccessibility="no-hide-descendants" style={[styles.blatt, { backgroundColor: flaeche }]}>
      <T rolle="klein" style={{ color: farbe, fontFamily: schrift.mittel, fontSize: 11, lineHeight: 13 }}>
        {wochentag}
      </T>
      <T rolle="ziffer" style={{ fontFamily: schrift.halbfett, fontSize: 17, lineHeight: 21, color: farbe }}>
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
  abschnitt: { paddingTop: abstand[5] },
  kopf: { flexDirection: 'row', alignItems: 'center', minHeight: 36, marginBottom: abstand[1], gap: abstand[2] },
  gruppe: { borderRadius: radius.gruppe, overflow: 'hidden' },
  gruppeText: { paddingVertical: abstand[3] + 2 },
  // Wie die Einstellungen der Systeme: Name links, Wert rechts; lange Werte brechen rechtsbündig um
  angabe: { flexDirection: 'row', alignItems: 'flex-start', minHeight: 44, paddingVertical: abstand[3] - 1, gap: abstand[4] },
  angabeWert: { flex: 1, textAlign: 'right' },
  hinweis: { borderLeftWidth: 4, borderRadius: 10, padding: abstand[3], gap: abstand[1] },
  // Punkt an der ersten Zeile, auch wenn der Text umbricht (Zeilenhöhe meta 18)
  status: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  punkt: { width: 8, height: 8, borderRadius: 4, marginTop: 5 },
  beschreibung: { flexDirection: 'row', gap: abstand[3] },
  beschreibungName: { width: 128 },
  leer: { paddingVertical: abstand[8], gap: abstand[2], alignItems: 'flex-start' },
  laden: { padding: abstand[6], alignItems: 'center', gap: abstand[2] },
  suche: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: abstand[2],
    minHeight: 44,
    borderRadius: 12,
    paddingHorizontal: abstand[3],
    borderWidth: StyleSheet.hairlineWidth,
  },
  sucheEingabe: { flex: 1, fontFamily: schrift.normal, fontSize: 15, paddingVertical: 9, outlineWidth: 0 },
  segment: { flexDirection: 'row', borderRadius: 12, padding: 3, gap: 3 },
  segmentTeil: { flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 9, paddingHorizontal: 8 },
  blatt: { width: 42, paddingVertical: 5, borderRadius: 10, alignItems: 'center' },
  haken: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
