/**
 * Eine Aufgabe aus Work: ansehen, Stand ändern, bearbeiten, löschen; dazu das Formular für neue Aufgaben.
 * Änderungen wirken sofort lokal und gehen als Befehl in die Ausgangswarteschlange (siehe sync/ausgang.ts).
 * Neue Aufgaben stehen bis zum Senden als Platzhalter mit der Kennung `neu:…` in der Liste.
 */
import * as Crypto from 'expo-crypto';
import { router, Stack } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, View } from 'react-native';

import { Check } from 'lucide-react-native';

import type { WorkAufgabe, WorkAufgabeMitDetails, WorkMitglied, WorkOrganisation } from '@/api/typen';
import { aufgabeLesen, mitgliederLesen } from '@/api/work';
import { zugriff } from '@/auth/tokens';
import { useAbfrage } from '@/data/abfrage';
import { useKv } from '@/data/kv';
import {
  aufgabeLokalAendern,
  aufgabeLokalLoeschen,
  aufgabeLokalNeu,
  ausstehend,
  workEintrag,
  workOrganisationen,
} from '@/data/repo';
import { Bereichsfarbe, useFensterklasse, useTheme } from '@/design/theme';
import { abstand } from '@/design/tokens';
import { kurz, relativ, zuDatum } from '@/lib/format';
import { useJetzt } from '@/lib/zeit';
import { zuAntrag, zuFraktionssitzung } from '@/navigation/wege';
import { ausgangSenden, befehlEinreihen } from '@/sync/ausgang';
import { Abschnitt, Beschreibung, Haken, Hinweis, Laden, Leer, Segment, StatusPunkt } from '@/ui/bausteine';
import { Button } from '@/ui/button';
import { DatumWahl, Feld } from '@/ui/formular';
import { Zeile } from '@/ui/liste';
import { zeigeMeldung } from '@/ui/meldung';
import { Seite, Spalte } from '@/ui/seite';
import { T } from '@/ui/text';

import { SchreibHinweis, useNachladen } from './work';

type MitOrg<T> = T & { org: string };
/** Lokal gespeicherte Aufgabe; Einzelheiten kommen nur von Servern ab mandari 0.16 dazu. */
type Aufgabe = WorkAufgabe & Partial<WorkAufgabeMitDetails>;
type Stand = 'todo' | 'in_progress' | 'done';
type Prioritaet = 'low' | 'medium' | 'high' | 'urgent';
type Sichtbarkeit = 'private' | 'organization';

const STAND: Record<string, string> = { todo: 'Zu erledigen', in_progress: 'In Arbeit', done: 'Erledigt' };
const PRIORITAET: Record<string, string> = { low: 'Niedrig', medium: 'Mittel', high: 'Hoch', urgent: 'Dringend' };
const SICHTBARKEIT: Record<string, string> = { private: 'Nur für dich', shared: 'Geteilt', organization: 'Für alle in der Organisation' };

export const istNeu = (id: string) => id.startsWith('neu:');

/** Darf die Person in der Organisation Aufgaben anlegen? Ohne Rechteliste entscheidet der Server. */
export const darfAufgabenAnlegen = (o: WorkOrganisation) =>
  !!o.befehle && !o.gast && (o.rechte.length === 0 || o.rechte.some((r) => r === 'tasks.create' || r === 'tasks.manage'));

function sendeStand(status: { status: string; last_error: string | null } | null | undefined): string | null {
  if (!status) return null;
  if (status.status === 'wartet-anmeldung') return 'Wartet auf deine Bestätigung';
  if (status.status === 'abgelehnt') return `Nicht übernommen: ${status.last_error ?? 'vom Server abgelehnt'}`;
  return 'Wird gesendet';
}

export function AufgabeInhalt({ id }: { id: string }) {
  const { rand } = useFensterklasse();
  const server = useKv('server');
  const jetzt = useJetzt();
  const e = useAbfrage(() => workEintrag<Aufgabe>('aufgabe', id), ['work_item'], [id]);
  const orgs = useAbfrage(workOrganisationen, ['work_org'], []).daten ?? [];
  const senden = useAbfrage(async () => (await ausstehend(id)) ?? (await ausstehend(`aufgabe:${id}`)), ['outbox'], [id]).daten;
  useNachladen(e.daten && !istNeu(e.daten.id) ? e.daten : null, async (x, token) => {
    const o = (await workOrganisationen()).find((w) => w.kurzname === x.org);
    if (!o) return;
    const voll = await aufgabeLesen(o, x.id, token);
    await aufgabeLokalAendern(x.id, voll);
  });
  if (e.laedt && !e.daten) return <Laden />;
  if (!e.daten) return <Leer titel="Aufgabe nicht gefunden" text="Sie wurde gelöscht oder ist dir nicht mehr zugeordnet." />;
  const a = e.daten;
  const org = orgs.find((o) => o.kurzname === a.org);
  const faellig = zuDatum(a.faellig_am);
  const ueberfaellig = !!faellig && faellig.getTime() < jetzt && !a.erledigt;
  const neu = istNeu(a.id);
  const stand = sendeStand(senden);

  async function befehlsAdresse(): Promise<string | null> {
    return (await workOrganisationen()).find((o) => o.kurzname === a.org)?.befehle ?? null;
  }

  async function standSetzen(s: Stand) {
    const adresse = await befehlsAdresse();
    if (!adresse || s === a.status) return;
    await aufgabeLokalAendern(a.id, { status: s, erledigt_am: s === 'done' ? new Date().toISOString() : null });
    await befehlEinreihen(adresse, 'work.task.change_status', { task: a.id, status: s }, `aufgabe:${a.id}`);
    void ausgangSenden();
  }

  async function punktUmschalten(punkt: { id: string; erledigt: boolean }) {
    const adresse = await befehlsAdresse();
    if (!adresse || !a.checkliste) return;
    const checkliste = a.checkliste.map((p) => (p.id === punkt.id ? { ...p, erledigt: !p.erledigt } : p));
    await aufgabeLokalAendern(a.id, { checkliste });
    await befehlEinreihen(adresse, 'work.task_checklist_item.toggle', { task_checklist_item: punkt.id }, `checkliste:${punkt.id}`);
    void ausgangSenden();
  }

  function loeschenFragen() {
    const los = async () => {
      const adresse = await befehlsAdresse();
      if (!adresse) return;
      await aufgabeLokalLoeschen(a.id);
      await befehlEinreihen(adresse, 'work.task.delete', { task: a.id }, `aufgabe:${a.id}`);
      void ausgangSenden();
      router.back();
      zeigeMeldung('Aufgabe gelöscht');
    };
    if (Platform.OS === 'web') {
      void los();
      return;
    }
    Alert.alert('Aufgabe löschen?', 'Die Aufgabe verschwindet mit Checkliste, Anhängen und Verlauf auch in Work.', [
      { text: 'Abbrechen', style: 'cancel' },
      { text: 'Löschen', style: 'destructive', onPress: () => void los() },
    ]);
  }

  return (
    <Bereichsfarbe bereich="mandat">
      <Seite>
        <View style={{ paddingHorizontal: rand, paddingTop: abstand[4], gap: abstand[4] }}>
          <Spalte>
            <View style={{ gap: abstand[1] }}>
              {orgs.length > 1 && org ? (
                <T rolle="meta" farbe="sekundaer">
                  {org.name}
                </T>
              ) : null}
              <T rolle="titel" ueberschrift selectable>
                {a.titel}
              </T>
              {faellig || ueberfaellig || a.prioritaet === 'urgent' ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: abstand[3], alignItems: 'center' }}>
                  {faellig ? (
                    <T rolle="text" farbe="sekundaer">
                      fällig {relativ(faellig)}
                    </T>
                  ) : null}
                  {ueberfaellig ? <StatusPunkt ton="fehler" text="überfällig" /> : null}
                  {a.prioritaet === 'urgent' ? <StatusPunkt ton="warnung" text="dringend" /> : null}
                </View>
              ) : null}
            </View>
          </Spalte>

          {neu ? (
            <Hinweis ton="info" titel="Wird angelegt" text={stand ?? 'Sobald Netz da ist, geht die Aufgabe an Work.'} />
          ) : (
            <View style={{ gap: abstand[2] }}>
              <Segment
                beschriftung="Stand der Aufgabe"
                optionen={[
                  { wert: 'todo', titel: 'Zu erledigen' },
                  { wert: 'in_progress', titel: 'In Arbeit' },
                  { wert: 'done', titel: 'Erledigt' },
                ]}
                wert={(a.status in STAND ? a.status : 'todo') as Stand}
                onChange={standSetzen}
              />
              {stand ? (
                <T rolle="meta" farbe={senden?.status === 'abgelehnt' ? 'fehler' : 'sekundaer'}>
                  {stand}
                </T>
              ) : null}
            </View>
          )}
          <SchreibHinweis />

          {a.beschreibung ? (
            <Spalte>
              <T rolle="lesen" selectable>
                {a.beschreibung}
              </T>
            </Spalte>
          ) : null}

          <Beschreibung
            eintraege={[
              ['Zuständig', a.zustaendige?.length ? a.zustaendige.map((z) => z.name).join(', ') : a.zustaendig],
              ['Priorität', PRIORITAET[a.prioritaet] ?? a.prioritaet],
              ['Sichtbar', SICHTBARKEIT[a.sichtbarkeit] ?? a.sichtbarkeit],
              ['Erledigt am', a.erledigt_am ? kurz(a.erledigt_am) : null],
              ['Geändert', neu ? null : kurz(a.geaendert_am)],
            ]}
          />

          {a.antrag || a.fraktionssitzung ? (
            <View style={{ gap: abstand[2], alignItems: 'flex-start' }}>
              {a.antrag ? <Button variante="still" titel="Zum Antrag" buendig onPress={() => zuAntrag(a.antrag as string)} /> : null}
              {a.fraktionssitzung ? (
                <Button variante="still" titel="Zur Fraktionssitzung" buendig onPress={() => zuFraktionssitzung(a.fraktionssitzung as string)} />
              ) : null}
            </View>
          ) : null}
        </View>

        {a.checkliste?.length ? (
          <Abschnitt titel={`Checkliste, ${a.checkliste.filter((p) => p.erledigt).length} von ${a.checkliste.length} erledigt`}>
            {a.checkliste.map((p, i) => (
              <Zeile
                key={p.id}
                titel={p.titel}
                titelZeilen={3}
                vorne={<Haken an={p.erledigt} onPress={() => void punktUmschalten(p)} beschriftung={`${p.titel} ${p.erledigt ? 'wieder öffnen' : 'abhaken'}`} />}
                onPress={() => void punktUmschalten(p)}
                ohneLinie={i === (a.checkliste?.length ?? 0) - 1}
                einzug={rand}
              />
            ))}
          </Abschnitt>
        ) : null}

        <View style={{ paddingHorizontal: rand, paddingTop: abstand[4], gap: abstand[4] }}>
          {!neu ? (
            <View style={{ gap: abstand[2], alignItems: 'flex-start' }}>
              <Button variante="zweit" titel="Bearbeiten" onPress={() => router.push({ pathname: '/aufgabe/bearbeiten', params: { id: a.id } })} />
              {server ? (
                <Button
                  variante="still"
                  titel="In Work öffnen"
                  buendig
                  onPress={() => WebBrowser.openBrowserAsync(a.web ?? `${server}/work/${a.org}/tasks/`)}
                />
              ) : null}
              <Button variante="gefahr" titel="Löschen" buendig onPress={loeschenFragen} />
            </View>
          ) : null}
        </View>
      </Seite>
    </Bereichsfarbe>
  );
}

/** Neue Aufgabe (ohne `id`) oder Änderung einer bestehenden. */
export function AufgabeFormular({ id }: { id?: string }) {
  const { rand } = useFensterklasse();
  const orgs = (useAbfrage(workOrganisationen, ['work_org'], []).daten ?? []).filter(darfAufgabenAnlegen);
  const alt = useAbfrage(() => (id ? workEintrag<Aufgabe>('aufgabe', id) : Promise.resolve(null)), [], [id ?? '']);
  if (id && alt.laedt) return <Laden />;
  if (id && !alt.daten) return <Leer titel="Aufgabe nicht gefunden" />;
  if (!id && !orgs.length) {
    return <Leer titel="Hier kannst du keine Aufgaben anlegen" text="Dafür fehlt dir in Work das Recht „Aufgaben erstellen“." />;
  }
  return <Formular key={id ?? 'neu'} alt={alt.daten ?? null} orgs={orgs} rand={rand} />;
}

function Formular({ alt, orgs, rand }: { alt: MitOrg<Aufgabe> | null; orgs: WorkOrganisation[]; rand: number }) {
  const [org, setOrg] = useState(alt?.org ?? orgs[0]?.kurzname ?? '');
  const [titel, setTitel] = useState(alt?.titel ?? '');
  const [beschreibung, setBeschreibung] = useState(alt?.beschreibung ?? '');
  const [faellig, setFaellig] = useState<string | null>(alt?.faellig_am ?? null);
  const [prioritaet, setPrioritaet] = useState<Prioritaet>((alt?.prioritaet as Prioritaet) ?? 'medium');
  const [sichtbar, setSichtbar] = useState<Sichtbarkeit>(alt?.sichtbarkeit === 'organization' ? 'organization' : 'private');
  const [versucht, setVersucht] = useState(false);
  const [laeuft, setLaeuft] = useState(false);
  const mitglieder = useMitglieder(alt?.org ?? org);
  // undefined: nicht geändert. Bisherige Zuständigkeit kennt die App nur, wenn die Einzelheiten geladen sind.
  const [zustaendig, setZustaendig] = useState<string | null | undefined>(undefined);
  const bisher = alt ? (alt.zustaendige ? (alt.zustaendige[0]?.mitgliedschaft ?? null) : undefined) : undefined;
  const zustaendigName = (kennung: string | null | undefined) => (kennung ? (mitglieder?.find((m) => m.mitgliedschaft === kennung)?.name ?? null) : null);
  const titelFehler = versucht && !titel.trim() ? 'Bitte einen Titel eingeben.' : null;

  async function speichern() {
    setVersucht(true);
    if (!titel.trim()) return;
    const o = (await workOrganisationen()).find((x) => x.kurzname === (alt?.org ?? org));
    if (!o?.befehle) return;
    setLaeuft(true);
    try {
      if (!alt) {
        const neuId = `neu:${Crypto.randomUUID()}`;
        await aufgabeLokalNeu(o.kurzname, neuId, {
          titel: titel.trim(),
          beschreibung: beschreibung.trim(),
          status: 'todo',
          prioritaet,
          erledigt: false,
          erledigt_am: null,
          faellig_am: faellig,
          sichtbarkeit: sichtbar,
          zustaendig: zustaendigName(zustaendig),
          meine: true,
          geaendert_am: new Date().toISOString(),
        });
        await befehlEinreihen(
          o.befehle,
          'work.task.create',
          {
            title: titel.trim(),
            description: beschreibung.trim(),
            priority: prioritaet,
            due_date: faellig,
            visibility: sichtbar,
            ...(zustaendig !== undefined ? { assigned_to: zustaendig } : {}),
          },
          neuId,
        );
        zeigeMeldung('Aufgabe angelegt');
      } else {
        // Nur geänderte Felder senden: Work trägt sie so in den Verlauf ein
        const geaendert: Record<string, unknown> = {};
        const lokal: Partial<WorkAufgabeMitDetails> = {};
        if (titel.trim() !== alt.titel) [geaendert.title, lokal.titel] = [titel.trim(), titel.trim()];
        if (beschreibung.trim() !== (alt.beschreibung ?? '')) [geaendert.description, lokal.beschreibung] = [beschreibung.trim(), beschreibung.trim()];
        if (faellig !== (alt.faellig_am ?? null)) [geaendert.due_date, lokal.faellig_am] = [faellig, faellig];
        if (prioritaet !== alt.prioritaet) [geaendert.priority, lokal.prioritaet] = [prioritaet, prioritaet];
        if (sichtbar !== alt.sichtbarkeit && !(alt.sichtbarkeit === 'shared' && sichtbar === 'private')) {
          [geaendert.visibility, lokal.sichtbarkeit] = [sichtbar, sichtbar];
        }
        if (zustaendig !== undefined && zustaendig !== bisher) {
          const name = zustaendigName(zustaendig);
          geaendert.assigned_to = zustaendig;
          lokal.zustaendig = name;
          lokal.zustaendige = zustaendig && name ? [{ mitgliedschaft: zustaendig, name }] : [];
        }
        if (Object.keys(geaendert).length) {
          await aufgabeLokalAendern(alt.id, lokal);
          await befehlEinreihen(o.befehle, 'work.task.update', { task: alt.id, ...geaendert }, `aufgabe:${alt.id}`);
          zeigeMeldung('Gespeichert');
        }
      }
      void ausgangSenden();
      router.back();
    } finally {
      setLaeuft(false);
    }
  }

  const orgName = orgs.find((o) => o.kurzname === org)?.name ?? 'der Organisation';
  return (
    <Bereichsfarbe bereich="mandat">
      <Stack.Screen options={{ title: alt ? 'Aufgabe bearbeiten' : 'Neue Aufgabe' }} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Seite>
          <View style={{ paddingHorizontal: rand, paddingTop: abstand[4], paddingBottom: abstand[8], gap: abstand[5] }}>
            <Spalte>
              <View style={{ gap: abstand[5] }}>
                {!alt && orgs.length > 1 ? (
                  <View style={{ gap: abstand[1] }}>
                    <T rolle="meta" farbe="sekundaer">
                      Organisation
                    </T>
                    <Segment
                      beschriftung="Organisation"
                      optionen={orgs.map((o) => ({ wert: o.kurzname, titel: o.name }))}
                      wert={org}
                      onChange={setOrg}
                    />
                  </View>
                ) : null}
                <Feld beschriftung="Titel" wert={titel} onChange={setTitel} max={200} fehler={titelFehler} autoFocus={!alt} />
                <Feld beschriftung="Beschreibung" wert={beschreibung} onChange={setBeschreibung} mehrzeilig max={2000} platzhalter="Optional" />
                <DatumWahl beschriftung="Fällig" wert={faellig} onChange={setFaellig} ohne />
                {mitglieder?.length ? (
                  <ZustaendigWahl
                    mitglieder={mitglieder}
                    wert={zustaendig !== undefined ? zustaendig : alt ? bisher : (mitglieder.find((m) => m.ich)?.mitgliedschaft ?? null)}
                    bisherName={alt && bisher === undefined ? alt.zustaendig : null}
                    onChange={setZustaendig}
                  />
                ) : null}
                <View style={{ gap: abstand[1] }}>
                  <T rolle="meta" farbe="sekundaer">
                    Priorität
                  </T>
                  <Segment
                    beschriftung="Priorität"
                    optionen={[
                      { wert: 'low', titel: 'Niedrig' },
                      { wert: 'medium', titel: 'Mittel' },
                      { wert: 'high', titel: 'Hoch' },
                      { wert: 'urgent', titel: 'Dringend' },
                    ]}
                    wert={prioritaet}
                    onChange={setPrioritaet}
                  />
                </View>
                <View style={{ gap: abstand[1] }}>
                  <T rolle="meta" farbe="sekundaer">
                    Sichtbar
                  </T>
                  <Segment
                    beschriftung="Sichtbar"
                    optionen={[
                      { wert: 'private', titel: 'Nur für dich' },
                      { wert: 'organization', titel: 'Für alle' },
                    ]}
                    wert={sichtbar}
                    onChange={setSichtbar}
                  />
                  <T rolle="klein" farbe="leise">
                    {sichtbar === 'private' ? 'Nur du und die Zuständigen sehen die Aufgabe.' : `Alle in ${orgName} sehen die Aufgabe.`}
                  </T>
                </View>
                <View style={{ alignItems: 'flex-start' }}>
                  <Button variante="haupt" titel={alt ? 'Speichern' : 'Anlegen'} onPress={speichern} laedt={laeuft} />
                </View>
              </View>
            </Spalte>
          </View>
        </Seite>
      </KeyboardAvoidingView>
    </Bereichsfarbe>
  );
}

/** Mitglieder der Organisation für „zuständig“, nur online und von Servern ab mandari 0.16. */
function useMitglieder(org: string): WorkMitglied[] | null {
  const [mitglieder, setMitglieder] = useState<{ org: string; liste: WorkMitglied[] } | null>(null);
  useEffect(() => {
    let aktiv = true;
    void (async () => {
      try {
        const o = (await workOrganisationen()).find((x) => x.kurzname === org);
        const token = await zugriff('lesen');
        if (!o || !token) return;
        const liste = await mitgliederLesen(o, token);
        if (aktiv) setMitglieder({ org, liste });
      } catch {
        // offline oder älterer Server: ohne Auswahl
      }
    })();
    return () => {
      aktiv = false;
    };
  }, [org]);
  return mitglieder?.org === org ? mitglieder.liste : null;
}

/** Zuständige Person: zeigt die Wahl, die Liste öffnet sich erst auf „Ändern“. */
function ZustaendigWahl({
  mitglieder,
  wert,
  bisherName,
  onChange,
}: {
  mitglieder: WorkMitglied[];
  wert: string | null | undefined;
  bisherName: string | null;
  onChange: (kennung: string | null) => void;
}) {
  const { f } = useTheme();
  const [offen, setOffen] = useState(false);
  const gewaehlt = wert ? mitglieder.find((m) => m.mitgliedschaft === wert) : null;
  const anzeige = gewaehlt ? (gewaehlt.ich ? `${gewaehlt.name} (du)` : gewaehlt.name) : wert === undefined ? (bisherName ?? 'Unbekannt') : 'Niemand';
  const optionen: { kennung: string | null; name: string }[] = [
    { kennung: null, name: 'Niemand' },
    ...mitglieder.map((m) => ({ kennung: m.mitgliedschaft, name: m.ich ? `${m.name} (du)` : m.name })),
  ];
  return (
    <View style={{ gap: abstand[1] }}>
      <T rolle="meta" farbe="sekundaer">
        Zuständig
      </T>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: abstand[3] }}>
        <T rolle="text" style={{ flex: 1 }}>
          {anzeige}
        </T>
        <Button variante="still" klein titel={offen ? 'Schließen' : 'Ändern'} onPress={() => setOffen(!offen)} />
      </View>
      {offen ? (
        <View accessibilityRole="radiogroup" accessibilityLabel="Zuständig">
          {optionen.map((o, i) => (
            <Zeile
              key={o.kennung ?? 'niemand'}
              titel={o.name}
              titelZeilen={1}
              gewaehlt={o.kennung === (wert ?? null)}
              hinten={o.kennung === (wert ?? null) ? <Check size={16} color={f.akzentText} /> : undefined}
              onPress={() => {
                onChange(o.kennung);
                setOffen(false);
              }}
              ohneLinie={i === optionen.length - 1}
              einzug={0}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}
