/**
 * Mandatsbereich aus Work: Aufgaben, Fraktionssitzungen, Termine, Anträge. Lesen kommt aus der lokalen Kopie;
 * Änderungen gehen als Befehl in die Ausgangswarteschlange und wirken sofort lokal.
 */
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { antragLesen, fraktionssitzungLesen } from '@/api/work';
import type { WorkAufgabe, WorkTermin } from '@/api/typen';
import { anmelden } from '@/auth/anmeldung';
import { useAnmeldung } from '@/auth/konto';
import { zugriff } from '@/auth/tokens';
import { useAbfrage } from '@/data/abfrage';
import { ausfuehren, melden } from '@/data/db';
import { useKv } from '@/data/kv';
import {
  aufgabeLokalSetzen,
  aufgaben,
  ausstehend,
  type Fraktionssitzung,
  terminAntwortLokal,
  wartendeBefehle,
  workEintrag,
  workOrganisationen,
} from '@/data/repo';
import { Bereichsfarbe, useFensterklasse } from '@/design/theme';
import { abstand } from '@/design/tokens';
import { kurz, relativ, tag, uhrzeit, zuDatum } from '@/lib/format';
import { useJetzt } from '@/lib/zeit';
import { zuAufgabe } from '@/navigation/wege';
import { useAbgleich } from '@/sync/abgleich';
import { ausgangSenden, befehlEinreihen } from '@/sync/ausgang';
import { Abschnitt, Beschreibung, Haken, Hinweis, Laden, Leer, Segment, StatusPunkt } from '@/ui/bausteine';
import { Button } from '@/ui/button';
import { Zeile } from '@/ui/liste';
import { Seite, Spalte } from '@/ui/seite';
import { T } from '@/ui/text';

type MitOrg<T> = T & { org: string };

async function befehle(org: string): Promise<string | null> {
  const o = (await workOrganisationen()).find((x) => x.kurzname === org);
  return o?.befehle ?? null;
}

/** Hinweis, wenn Befehle auf die Bestätigung mit zweitem Faktor warten */
export function SchreibHinweis() {
  const anzahl = useAbfrage(wartendeBefehle, ['outbox'], []).daten;
  const server = useKv('server');
  const [laeuft, setLaeuft] = useState(false);
  if (!anzahl || !server) return null;
  return (
    <Hinweis
      ton="info"
      titel={anzahl === 1 ? 'Eine Änderung wartet auf deine Bestätigung' : `${anzahl} Änderungen warten auf deine Bestätigung`}
      text="Zum Ändern in Work (abhaken, zusagen) bestätigst du einmal mit deinem zweiten Faktor. Das gilt dann 7 Tage."
      aktion={{
        titel: laeuft ? 'Wird geöffnet …' : 'Bestätigen',
        onPress: async () => {
          setLaeuft(true);
          const r = await anmelden(server, 'schreiben');
          setLaeuft(false);
          if (r.ok) await ausgangSenden();
        },
      }}
    />
  );
}

export async function aufgabeUmschalten(a: MitOrg<WorkAufgabe>) {
  const adresse = await befehle(a.org);
  if (!adresse) return;
  await aufgabeLokalSetzen(a.id, !a.erledigt);
  await befehlEinreihen(adresse, 'work.task.toggle_completion', { task: a.id }, a.id);
  void ausgangSenden();
}

export function AufgabenZeile({ a, ohneLinie }: { a: MitOrg<WorkAufgabe>; ohneLinie?: boolean }) {
  const { rand } = useFensterklasse();
  const jetzt = useJetzt();
  const faellig = zuDatum(a.faellig_am);
  const ueberfaellig = !!faellig && faellig.getTime() < jetzt && !a.erledigt;
  return (
    <Zeile
      titel={a.titel}
      untertitel={[faellig ? `fällig ${relativ(faellig)}` : null, a.zustaendig].filter(Boolean).join(', ') || null}
      vorne={<Haken an={a.erledigt} onPress={() => aufgabeUmschalten(a)} beschriftung={`${a.titel} ${a.erledigt ? 'wieder öffnen' : 'erledigen'}`} />}
      onPress={() => zuAufgabe(a.id)}
      hinten={ueberfaellig ? <StatusPunkt ton="fehler" text="überfällig" /> : a.prioritaet === 'urgent' ? <StatusPunkt ton="warnung" text="dringend" /> : undefined}
      ohneLinie={ohneLinie}
      einzug={rand}
      titelZeilen={2}
    />
  );
}

export function AufgabenInhalt() {
  const { rand } = useFensterklasse();
  const { abgleichen, laeuft } = useAbgleich();
  const liste = useAbfrage(aufgaben, ['work_item'], []);
  const [zeigen, setZeigen] = useState<'offen' | 'erledigt'>('offen');
  const alle = liste.daten ?? [];
  const sichtbar = alle.filter((a) => (zeigen === 'offen' ? !a.erledigt : a.erledigt));
  return (
    <Bereichsfarbe bereich="mandat">
      <Seite onRefresh={abgleichen} aktualisiert={laeuft}>
        <View style={{ paddingHorizontal: rand, paddingTop: abstand[3], gap: abstand[3] }}>
          <SchreibHinweis />
          <Segment
            beschriftung="Aufgaben anzeigen"
            optionen={[
              { wert: 'offen', titel: 'Offen' },
              { wert: 'erledigt', titel: 'Gerade erledigt' },
            ]}
            wert={zeigen}
            onChange={setZeigen}
          />
        </View>
        {liste.laedt && !liste.daten ? (
          <Laden />
        ) : sichtbar.length ? (
          <View style={{ marginTop: abstand[2] }}>
            {sichtbar.map((a, i) => (
              <AufgabenZeile key={`${a.org}-${a.id}`} a={a} ohneLinie={i === sichtbar.length - 1} />
            ))}
          </View>
        ) : (
          <Leer
            titel={zeigen === 'offen' ? 'Keine offenen Aufgaben' : 'Nichts erledigt seit dem letzten Abgleich'}
            text={zeigen === 'offen' ? 'Aufgaben, die dir zugewiesen sind oder die du angelegt hast, erscheinen hier.' : undefined}
          />
        )}
      </Seite>
    </Bereichsfarbe>
  );
}

const TEILNAHME: Record<string, string> = { confirmed: 'Zugesagt', tentative: 'Vielleicht', declined: 'Abgesagt' };

export function FraktionssitzungInhalt({ id }: { id: string }) {
  const { rand } = useFensterklasse();
  const e = useAbfrage(() => workEintrag<Fraktionssitzung>('fraktionssitzung', id), ['work_item'], [id]);
  const status = useAbfrage(() => ausstehend(`teilnahme:${id}`), ['outbox'], [id]).daten;
  const [antwort, setAntwort] = useState<string | null>(null);
  const jetzt = useJetzt();
  useNachladen(e.daten, async (s, token) => {
    if (s.tagesordnung) return;
    const voll = await fraktionssitzungLesen(s.adresse, token);
    await ausfuehren("UPDATE work_item SET json = ? WHERE art = 'fraktionssitzung' AND id = ?", JSON.stringify(voll), s.id);
    melden('work_item');
  });
  if (e.laedt && !e.daten) return <Laden />;
  if (!e.daten) return <Leer titel="Fraktionssitzung nicht gefunden" />;
  const s = e.daten;
  const beginn = zuDatum(s.beginn);
  // Eigene Antwort vom Server (mandari ab 0.16), bis man selbst etwas wählt
  const gewaehlt = antwort ?? s.meine_antwort ?? null;
  async function antworten(st: 'confirmed' | 'tentative' | 'declined') {
    const adresse = await befehle(s.org);
    if (!adresse) return;
    setAntwort(st);
    await befehlEinreihen(adresse, 'work.factionattendance.respond', { meeting: s.id, status: st }, `teilnahme:${s.id}`);
    void ausgangSenden();
  }
  return (
    <Bereichsfarbe bereich="mandat">
      <Seite>
        <View style={{ paddingHorizontal: rand, paddingTop: abstand[4], gap: abstand[3] }}>
          <Spalte>
            <T rolle="meta" farbe="sekundaer">
              {s.art || 'Fraktionssitzung'}
              {s.nummer ? ` Nr. ${s.nummer}` : ''}
            </T>
            <T rolle="titel" ueberschrift>
              {s.titel}
            </T>
            <T rolle="text" farbe="sekundaer">
              {beginn ? [tag(beginn), uhrzeit(beginn)].filter(Boolean).join(', ') : ''}
            </T>
          </Spalte>
          {s.abgesagt ? <Hinweis ton="warnung" titel="Diese Sitzung ist abgesagt." text={s.absagegrund || undefined} /> : null}
          <Beschreibung eintraege={[['Ort', s.ort || (s.online ? 'online' : null)]]} />
          {s.videolink ? <Button variante="zweit" titel="Videokonferenz öffnen" onPress={() => s.videolink && WebBrowser.openBrowserAsync(s.videolink)} /> : null}
          {!s.abgesagt && beginn && beginn.getTime() > jetzt ? (
            <View style={{ gap: abstand[2] }}>
              <T rolle="meta" farbe="sekundaer">
                Deine Teilnahme{gewaehlt ? `: ${TEILNAHME[gewaehlt] ?? gewaehlt}` : ''}
                {status ? (status.status === 'wartet-anmeldung' ? ' (wartet auf Bestätigung)' : status.status === 'abgelehnt' ? ` (nicht übernommen: ${status.last_error ?? ''})` : ' (wird gesendet)') : ''}
              </T>
              <Segment
                beschriftung="Teilnahme"
                optionen={[
                  { wert: 'confirmed', titel: 'Zusagen' },
                  { wert: 'tentative', titel: 'Vielleicht' },
                  { wert: 'declined', titel: 'Absagen' },
                ]}
                wert={(gewaehlt ?? '') as 'confirmed'}
                onChange={antworten}
              />
            </View>
          ) : null}
          {!s.abgesagt && beginn && beginn.getTime() > jetzt ? (
            <View style={{ alignItems: 'flex-start' }}>
              <Button
                variante="still"
                titel="Tagesordnungspunkt vorschlagen"
                buendig
                onPress={() => router.push({ pathname: '/fraktionssitzung/vorschlag', params: { id: s.id } })}
              />
            </View>
          ) : null}
          <SchreibHinweis />
        </View>
        <Abschnitt titel="Tagesordnung">
          {s.tagesordnung?.length ? (
            s.tagesordnung.map((t) => (
              <View key={t.id} style={[styles.to, { paddingHorizontal: rand }]}>
                <T rolle="ziffer" style={styles.nr}>
                  {t.nummer}
                </T>
                <View style={{ flex: 1, gap: abstand[1] }}>
                  <T rolle="zeile">{t.titel}</T>
                  {t.beschreibung ? (
                    <T rolle="meta" farbe="sekundaer">
                      {t.beschreibung}
                    </T>
                  ) : null}
                  {t.unterpunkte.map((u) => (
                    <View key={u.id} style={styles.unter}>
                      <T rolle="ziffer" farbe="sekundaer" style={styles.nr}>
                        {u.nummer}
                      </T>
                      <T rolle="text" style={{ flex: 1 }}>
                        {u.titel}
                      </T>
                    </View>
                  ))}
                </View>
              </View>
            ))
          ) : (
            <T rolle="meta" farbe="sekundaer" style={{ paddingHorizontal: rand }}>
              {s.tagesordnung ? 'Noch keine Tagesordnung.' : 'Die Tagesordnung lädt, sobald Netz da ist.'}
            </T>
          )}
        </Abschnitt>
      </Seite>
    </Bereichsfarbe>
  );
}

const ANTWORT: Record<string, string> = { zugesagt: 'Zugesagt', vielleicht: 'Vielleicht', abgesagt: 'Abgesagt' };

export function TerminInhalt({ id }: { id: string }) {
  const { rand } = useFensterklasse();
  const e = useAbfrage(() => workEintrag<WorkTermin>('termin', id), ['work_item'], [id]);
  const status = useAbfrage(() => ausstehend(`termin:${id}`), ['outbox'], [id]).daten;
  if (e.laedt && !e.daten) return <Laden />;
  if (!e.daten) return <Leer titel="Termin nicht gefunden" />;
  const t = e.daten;
  const beginn = zuDatum(t.beginn);
  const ende = zuDatum(t.ende);
  async function antworten(a: 'zugesagt' | 'vielleicht' | 'abgesagt') {
    const adresse = await befehle(t.org);
    if (!adresse) return;
    await terminAntwortLokal(t.id, a);
    await befehlEinreihen(adresse, 'work.appointment.respond', { appointment: t.id, response: a }, `termin:${t.id}`);
    void ausgangSenden();
  }
  return (
    <Bereichsfarbe bereich="mandat">
      <Seite>
        <View style={{ paddingHorizontal: rand, paddingTop: abstand[4], gap: abstand[3] }}>
          <Spalte>
            <T rolle="titel" ueberschrift>
              {t.titel}
            </T>
            <T rolle="text" farbe="sekundaer">
              {beginn ? (t.ganztaegig ? `${tag(beginn)}, ganztägig` : `${tag(beginn)}, ${uhrzeit(beginn)}${ende ? ` bis ${uhrzeit(ende)}` : ''}`) : ''}
            </T>
          </Spalte>
          <Beschreibung eintraege={[['Ort', t.ort || null]]} />
          {t.videolink ? <Button variante="zweit" titel="Videokonferenz öffnen" onPress={() => WebBrowser.openBrowserAsync(t.videolink)} /> : null}
          {t.meine_antwort !== null ? (
            <View style={{ gap: abstand[2] }}>
              <T rolle="meta" farbe="sekundaer">
                Deine Antwort: {t.meine_antwort ? (ANTWORT[t.meine_antwort] ?? t.meine_antwort) : 'noch offen'}
                {status ? (status.status === 'wartet-anmeldung' ? ' (wartet auf Bestätigung)' : status.status === 'abgelehnt' ? ` (nicht übernommen: ${status.last_error ?? ''})` : ' (wird gesendet)') : ''}
              </T>
              <Segment
                beschriftung="Antwort"
                optionen={[
                  { wert: 'zugesagt', titel: 'Zusagen' },
                  { wert: 'vielleicht', titel: 'Vielleicht' },
                  { wert: 'abgesagt', titel: 'Absagen' },
                ]}
                wert={(t.meine_antwort ?? '') as 'zugesagt'}
                onChange={antworten}
              />
            </View>
          ) : null}
          <SchreibHinweis />
          {t.beschreibung ? (
            <Spalte>
              <T rolle="lesen" selectable>
                {t.beschreibung}
              </T>
            </Spalte>
          ) : null}
        </View>
      </Seite>
    </Bereichsfarbe>
  );
}

/** HTML aus dem Editor von Work als lesbarer Text (Absätze, Listen) */
function textAusHtml(html: string): string {
  return html
    .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function AntragInhalt({ id }: { id: string }) {
  const { rand } = useFensterklasse();
  const e = useAbfrage(() => workEintrag<import('@/api/typen').WorkAntragMitInhalt>('antrag', id), ['work_item'], [id]);
  useNachladen(e.daten, async (a, token) => {
    if (a.inhalt !== undefined) return;
    const voll = await antragLesen(a.adresse, token);
    await ausfuehren("UPDATE work_item SET json = ? WHERE art = 'antrag' AND id = ?", JSON.stringify(voll), a.id);
    melden('work_item');
  });
  if (e.laedt && !e.daten) return <Laden />;
  if (!e.daten) return <Leer titel="Antrag nicht gefunden" />;
  const a = e.daten;
  return (
    <Bereichsfarbe bereich="mandat">
      <Seite>
        <View style={{ paddingHorizontal: rand, paddingTop: abstand[4], gap: abstand[3] }}>
          <Spalte>
            <T rolle="meta" farbe="sekundaer">
              {a.art}
            </T>
            <T rolle="titel" ueberschrift selectable>
              {a.titel}
            </T>
          </Spalte>
          <Beschreibung
            eintraege={[
              ['Stand', a.status_text || a.status],
              ['Verfasst von', a.autor],
              ['Federführung', a.federfuehrung],
              ['Frist', a.frist ? kurz(a.frist) : null],
              ['Eingereicht', a.eingereicht_am ? kurz(a.eingereicht_am) : null],
              ['Geändert', kurz(a.geaendert_am)],
            ]}
          />
          {a.zusammenfassung ? (
            <Spalte>
              <T rolle="lesen" farbe="sekundaer" selectable>
                {a.zusammenfassung}
              </T>
            </Spalte>
          ) : null}
        </View>
        <Abschnitt titel="Text" text>
          <View style={{ paddingHorizontal: rand }}>
            <Spalte>
              {a.inhalt === undefined ? (
                <T rolle="meta" farbe="sekundaer">
                  Der Text lädt, sobald Netz da ist.
                </T>
              ) : (
                <T rolle="lesen" selectable>
                  {textAusHtml(a.inhalt) || 'Noch kein Text.'}
                </T>
              )}
            </Spalte>
          </View>
        </Abschnitt>
      </Seite>
    </Bereichsfarbe>
  );
}

/** Lädt Einzelheiten einmal je Ansicht online nach (Tagesordnung, Antragstext, Checkliste); offline bleibt der lokale Stand. */
export function useNachladen<T>(eintrag: T | null | undefined, laden: (e: T, token: string) => Promise<void>) {
  const angemeldet = useAnmeldung().lesen;
  const versucht = useRef(false);
  useEffect(() => {
    if (!eintrag || versucht.current || !angemeldet) return;
    versucht.current = true;
    void (async () => {
      try {
        const token = await zugriff('lesen');
        if (token) await laden(eintrag, token);
      } catch {
        // offline: bleibt beim lokalen Stand
      }
    })();
  }, [eintrag, angemeldet, laden]);
}

export function zuAufgaben() {
  router.push('/aufgaben');
}

const styles = StyleSheet.create({
  to: { flexDirection: 'row', gap: abstand[2], paddingVertical: abstand[3] },
  nr: { width: 40 },
  unter: { flexDirection: 'row', gap: abstand[2], marginTop: abstand[1] },
});
