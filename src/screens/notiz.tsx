/**
 * Eigene Notiz zu einem TOP oder einer Vorlage. Sie bleibt auf dem Gerät; wer in Work angemeldet ist, kann sie
 * als private Notiz zur Sitzungsvorbereitung in Work übernehmen (Befehl work.agenda_private_note.save).
 */
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { uuidAus } from '@/api/oparl';
import { useAnmeldung } from '@/auth/konto';
import { useAbfrage } from '@/data/abfrage';
import { useKv } from '@/data/kv';
import { ausstehend, notiz, notizSpeichern, workOrganisationen } from '@/data/repo';
import { useTheme } from '@/design/theme';
import { abstand, schrift } from '@/design/tokens';
import { vorZeit } from '@/lib/format';
import { ausgangSenden, befehlEinreihen } from '@/sync/ausgang';
import { Segment } from '@/ui/bausteine';
import { Button } from '@/ui/button';
import { T } from '@/ui/text';

export function Notiz({ bezug, art, top }: { bezug: string; art: 'top' | 'vorlage'; top?: boolean }) {
  const { f } = useTheme();
  const gespeichert = useAbfrage(() => notiz(bezug), ['note'], [bezug]).daten;
  const [text, setText] = useState<string | null>(null);
  const uhr = useRef<ReturnType<typeof setTimeout> | null>(null);
  const anmeldung = useAnmeldung();
  const workDa = useKv('work.verfuegbar') === '1';
  const orgs = useAbfrage(workOrganisationen, ['work_org'], []).daten ?? [];
  const [org, setOrg] = useState<string | null>(null);
  const status = useAbfrage(() => ausstehend(`notiz:${bezug}`), ['outbox'], [bezug]).daten;

  useEffect(
    () => () => {
      if (uhr.current) clearTimeout(uhr.current);
    },
    [],
  );

  function aendern(neu: string) {
    setText(neu);
    if (uhr.current) clearTimeout(uhr.current);
    uhr.current = setTimeout(() => void notizSpeichern(bezug, art, neu), 600);
  }

  const zielOrg = org ?? orgs[0]?.kurzname ?? null;
  const aktuell = text ?? gespeichert?.text ?? '';
  const kannSenden = top && workDa && !!anmeldung.lesen && orgs.length > 0 && !!aktuell.trim();

  async function senden() {
    const o = orgs.find((x) => x.kurzname === zielOrg);
    if (!o || !aktuell) return;
    await notizSpeichern(bezug, art, aktuell);
    await befehlEinreihen(o.befehle, 'work.agenda_private_note.save', { agenda_item: uuidAus(bezug), content: aktuell }, `notiz:${bezug}`);
    await ausgangSenden();
  }

  return (
    <View style={{ gap: abstand[2] }}>
      <TextInput
        accessibilityLabel="Eigene Notiz"
        multiline
        value={text ?? gespeichert?.text ?? ''}
        onChangeText={aendern}
        onBlur={() => text !== null && void notizSpeichern(bezug, art, text)}
        placeholder="Nur für dich, gespeichert auf diesem Gerät"
        placeholderTextColor={f.textLeise}
        textAlignVertical="top"
        style={[styles.feld, { color: f.text }]}
        maxFontSizeMultiplier={2}
      />
      {gespeichert ? (
        <T rolle="klein" farbe="leise">
          Gespeichert {vorZeit(gespeichert.updated_at)}
          {status ? (status.status === 'wartet-anmeldung' ? ', zum Senden an Work bitte unter „Mehr“ bestätigen' : status.status === 'abgelehnt' ? `, Work hat abgelehnt: ${status.last_error ?? ''}` : ', wird an Work gesendet') : ''}
        </T>
      ) : null}
      {kannSenden ? (
        <View style={{ gap: abstand[2], alignItems: 'flex-start' }}>
          {orgs.length > 1 ? (
            <Segment
              beschriftung="Organisation"
              optionen={orgs.map((o) => ({ wert: o.kurzname, titel: o.name }))}
              wert={zielOrg ?? ''}
              onChange={setOrg}
            />
          ) : null}
          <Button variante="zweit" titel="In Work übernehmen" onPress={senden} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Das Feld ist die Gruppe selbst: ohne eigenen Rahmen, damit kein Kasten im Kasten entsteht
  feld: {
    minHeight: 88,
    padding: 0,
    fontSize: 15,
    lineHeight: 22,
    fontFamily: schrift.normal,
    outlineWidth: 0,
  },
});
