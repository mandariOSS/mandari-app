/**
 * Bausteine für kurze Formulare (Aufgabe, Vorschlag, Abwesenheit): Beschriftung über dem Feld, eine Linie als
 * Feldrand, keine Kästen in Kästen. Datum ohne Kalenderbibliothek: die üblichen Tage zum Antippen, sonst eintippen.
 */
import { useState } from 'react';
import { StyleSheet, Switch, TextInput, View, type KeyboardTypeOptions } from 'react-native';

import { useTheme } from '@/design/theme';
import { abstand, schrift } from '@/design/tokens';
import { datumAusEingabe, eingabeAusDatum, inTagen } from '@/lib/format';

import { Segment } from './bausteine';
import { T } from './text';

export function Feld({
  beschriftung,
  wert,
  onChange,
  mehrzeilig,
  platzhalter,
  max,
  fehler,
  hinweis,
  tastatur,
  autoFocus,
}: {
  beschriftung: string;
  wert: string;
  onChange: (t: string) => void;
  mehrzeilig?: boolean;
  platzhalter?: string;
  max?: number;
  fehler?: string | null;
  hinweis?: string;
  tastatur?: KeyboardTypeOptions;
  autoFocus?: boolean;
}) {
  const { f } = useTheme();
  const [fokus, setFokus] = useState(false);
  return (
    <View style={styles.feldBlock}>
      <T rolle="meta" farbe="sekundaer" accessibilityElementsHidden importantForAccessibility="no">
        {beschriftung}
      </T>
      <TextInput
        accessibilityLabel={beschriftung}
        accessibilityHint={hinweis}
        value={wert}
        onChangeText={onChange}
        multiline={mehrzeilig}
        maxLength={max}
        placeholder={platzhalter}
        placeholderTextColor={f.textLeise}
        keyboardType={tastatur}
        autoFocus={autoFocus}
        onFocus={() => setFokus(true)}
        onBlur={() => setFokus(false)}
        textAlignVertical={mehrzeilig ? 'top' : 'center'}
        maxFontSizeMultiplier={2}
        style={[
          styles.feld,
          mehrzeilig && styles.mehrzeilig,
          { color: f.text, borderBottomColor: fehler ? f.fehler.text : fokus ? f.fokus : f.feldrand, borderBottomWidth: fokus || fehler ? 2 : 1 },
        ]}
      />
      {fehler ? (
        <T rolle="meta" style={{ color: f.fehler.text }} accessibilityLiveRegion="polite">
          {fehler}
        </T>
      ) : hinweis ? (
        <T rolle="klein" farbe="leise">
          {hinweis}
        </T>
      ) : null}
    </View>
  );
}

type Tag = 'ohne' | 'heute' | 'morgen' | 'woche' | 'eigen';

/** Datum als `2026-12-09` oder null. `ohne` erlaubt „kein Datum“ (Fälligkeit). */
export function DatumWahl({
  beschriftung,
  wert,
  onChange,
  ohne,
  fehler,
}: {
  beschriftung: string;
  wert: string | null;
  onChange: (iso: string | null) => void;
  ohne?: boolean;
  fehler?: string | null;
}) {
  const { f } = useTheme();
  const vorgabe: Tag =
    wert === null ? (ohne ? 'ohne' : 'eigen') : wert === inTagen(0) ? 'heute' : wert === inTagen(1) ? 'morgen' : wert === inTagen(7) ? 'woche' : 'eigen';
  const [wahl, setWahl] = useState<Tag>(vorgabe);
  const [text, setText] = useState(eingabeAusDatum(wert));
  const [ungueltig, setUngueltig] = useState(false);
  const optionen: { wert: Tag; titel: string }[] = [
    ...(ohne ? [{ wert: 'ohne' as const, titel: 'Ohne' }] : []),
    { wert: 'heute', titel: 'Heute' },
    { wert: 'morgen', titel: 'Morgen' },
    { wert: 'woche', titel: 'In 7 Tagen' },
    { wert: 'eigen', titel: 'Datum' },
  ];
  function waehlen(t: Tag) {
    setWahl(t);
    setUngueltig(false);
    if (t === 'ohne') onChange(null);
    else if (t === 'heute') onChange(inTagen(0));
    else if (t === 'morgen') onChange(inTagen(1));
    else if (t === 'woche') onChange(inTagen(7));
    else onChange(datumAusEingabe(text));
  }
  return (
    <View style={styles.feldBlock}>
      <T rolle="meta" farbe="sekundaer">
        {beschriftung}
      </T>
      <Segment beschriftung={beschriftung} optionen={optionen} wert={wahl} onChange={waehlen} />
      {wahl === 'eigen' ? (
        <Feld
          beschriftung={`${beschriftung}, Tag`}
          wert={text}
          onChange={(t) => {
            setText(t);
            const iso = datumAusEingabe(t);
            setUngueltig(!!t.trim() && !iso);
            onChange(iso);
          }}
          platzhalter="TT.MM.JJJJ"
          tastatur="numbers-and-punctuation"
          fehler={fehler ?? (ungueltig ? 'Bitte als TT.MM.JJJJ eingeben, etwa 09.12.2026.' : null)}
        />
      ) : fehler ? (
        <T rolle="meta" style={[styles.fehlerAbstand, { color: f.fehler.text }]}>
          {fehler}
        </T>
      ) : null}
    </View>
  );
}

export function Schalter({
  beschriftung,
  text,
  wert,
  onChange,
}: {
  beschriftung: string;
  text?: string;
  wert: boolean;
  onChange: (w: boolean) => void;
}) {
  const { f } = useTheme();
  return (
    <View style={styles.schalter}>
      <View style={{ flex: 1, gap: 2 }}>
        <T rolle="zeile">{beschriftung}</T>
        {text ? (
          <T rolle="meta" farbe="sekundaer">
            {text}
          </T>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={beschriftung}
        value={wert}
        onValueChange={onChange}
        trackColor={{ true: f.akzent, false: f.gedrueckt }}
        thumbColor={f.erhoeht}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  feldBlock: { gap: abstand[1] },
  feld: { minHeight: 44, paddingVertical: abstand[2], paddingHorizontal: 0, fontSize: 16, fontFamily: schrift.normal, outlineWidth: 0 },
  mehrzeilig: { minHeight: 96, lineHeight: 22 },
  schalter: { flexDirection: 'row', alignItems: 'center', gap: abstand[3], minHeight: 48 },
  fehlerAbstand: { marginTop: abstand[1] },
});
