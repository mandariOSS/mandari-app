/**
 * Lesen und lokales Ändern. Alle Ansichten lesen nur hier, nie direkt von der Schnittstelle.
 */
import type {
  OParlMeeting,
  OParlPaper,
  WorkAntrag,
  WorkAufgabe,
  WorkAufgabeMitDetails,
  WorkFraktionssitzung,
  WorkFraktionssitzungMitTagesordnung,
  WorkOrganisation,
  WorkTermin,
} from '@/api/typen';
import type { BodyZeile } from '@/sync/kommune';
import type { DateiZeile } from '@/sync/dateien';

import { alle, ausfuehren, eins, hatVolltext, kvLesen, kvSchreiben, melden } from './db';

export type { BodyZeile, DateiZeile };

export type SitzungZeile = {
  id: string;
  uuid: string;
  body: string;
  name: string | null;
  start: string | null;
  end: string | null;
  cancelled: number;
  room: string | null;
  organizations: string;
  offline: number;
  json: string;
  tops?: number;
};

export type TopZeile = {
  id: string;
  uuid: string;
  meeting: string;
  number: string | null;
  ord: number | null;
  name: string | null;
  public: number;
  consultation: string | null;
  result: string | null;
  resolution_text: string | null;
  json: string;
  paper_id?: string | null;
  paper_reference?: string | null;
  paper_name?: string | null;
  paper_type?: string | null;
  paper_date?: string | null;
};

export type VorlageZeile = {
  id: string;
  uuid: string;
  body: string;
  name: string | null;
  reference: string | null;
  date: string | null;
  paper_type: string | null;
  json: string;
};

export type GremiumZeile = {
  id: string;
  body: string;
  name: string;
  short_name: string | null;
  classification: string | null;
  start_date: string | null;
  end_date: string | null;
  json: string;
};

export type Treffer = {
  art: 'sitzung' | 'top' | 'vorlage' | 'gremium';
  ref: string;
  titel: string;
  untertitel: string;
  datum: string;
  /** Nur bei Vorlagen: Art aus der Vorlage selbst, damit die Trefferzeile ohne Aktenzeichen auskommt */
  vorlagenart?: string | null;
};

export type Gemerkt = { ref: string; art: string; titel: string; untertitel: string | null; body: string | null; created_at: string };

const heuteIso = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
};

// Kommunen -----------------------------------------------------------------

export const kommunen = () => alle<BodyZeile>('SELECT * FROM body WHERE followed = 1 ORDER BY display_name');

export async function aktiveKommune(): Promise<BodyZeile | null> {
  const id = await kvLesen('kommune.aktiv');
  const k = id ? await eins<BodyZeile>('SELECT * FROM body WHERE id = ? AND followed = 1', id) : null;
  return k ?? (await eins<BodyZeile>('SELECT * FROM body WHERE followed = 1 ORDER BY followed_at LIMIT 1'));
}

export const kommuneWaehlen = (id: string) => kvSchreiben('kommune.aktiv', id);

// Sitzungen ----------------------------------------------------------------

export function sitzungenKommend(body: string, nurGremien?: string[], grenze = 200): Promise<SitzungZeile[]> {
  const filter = nurGremien?.length ? `AND m.id IN (SELECT meeting FROM meeting_organization WHERE organization IN (${nurGremien.map(() => '?').join(',')}))` : '';
  return alle<SitzungZeile>(
    `SELECT m.*, (SELECT COUNT(*) FROM agenda_item a WHERE a.meeting = m.id) AS tops FROM meeting m
     WHERE m.body = ? AND m.start >= ? ${filter} ORDER BY m.start LIMIT ?`,
    body,
    heuteIso(),
    ...(nurGremien ?? []),
    grenze,
  );
}

export function sitzungenVergangen(body: string, grenze = 100): Promise<SitzungZeile[]> {
  return alle<SitzungZeile>(
    `SELECT m.*, (SELECT COUNT(*) FROM agenda_item a WHERE a.meeting = m.id) AS tops FROM meeting m
     WHERE m.body = ? AND m.start < ? ORDER BY m.start DESC LIMIT ?`,
    body,
    heuteIso(),
    grenze,
  );
}

/** Sitzungen, deren Unterlagen jemand offline gespeichert hat; kommende zuerst. */
export const sitzungenOffline = () =>
  alle<SitzungZeile>(
    `SELECT m.*, (SELECT COUNT(*) FROM agenda_item a WHERE a.meeting = m.id) AS tops FROM meeting m
     WHERE m.offline = 1 ORDER BY CASE WHEN m.start >= ? THEN 0 ELSE 1 END, CASE WHEN m.start >= ? THEN m.start END, m.start DESC`,
    heuteIso(),
    heuteIso(),
  );

export const sitzung = (id: string) => eins<SitzungZeile>('SELECT * FROM meeting WHERE id = ?', id);

export const sitzungsJson = (z: SitzungZeile) => JSON.parse(z.json) as OParlMeeting;

export function tagesordnung(meeting: string): Promise<TopZeile[]> {
  return alle<TopZeile>(
    `SELECT a.*, p.id AS paper_id, p.reference AS paper_reference, p.name AS paper_name
     FROM agenda_item a
     LEFT JOIN consultation c ON c.id = a.consultation
     LEFT JOIN paper p ON p.id = c.paper
     WHERE a.meeting = ? ORDER BY a.ord`,
    meeting,
  );
}

export const top = (id: string) =>
  eins<TopZeile & { meeting_name: string | null; meeting_start: string | null }>(
    `SELECT a.*, p.id AS paper_id, p.reference AS paper_reference, p.name AS paper_name,
            p.paper_type AS paper_type, p.date AS paper_date,
            m.name AS meeting_name, m.start AS meeting_start
     FROM agenda_item a
     JOIN meeting m ON m.id = a.meeting
     LEFT JOIN consultation c ON c.id = a.consultation
     LEFT JOIN paper p ON p.id = c.paper
     WHERE a.id = ?`,
    id,
  );

export const dateienVon = (besitzer: string) =>
  alle<DateiZeile & { role: string }>(
    'SELECT f.*, l.role FROM file f JOIN file_link l ON l.file = f.id WHERE l.owner = ? ORDER BY l.ord',
    besitzer,
  );

export async function dateienEinerSitzung(meeting: string): Promise<{ gesamt: number; offline: number; bytes: number }> {
  const z = await eins<{ gesamt: number; offline: number; bytes: number | null }>(
    `SELECT COUNT(DISTINCT f.id) AS gesamt,
            COUNT(DISTINCT CASE WHEN f.local_path IS NOT NULL THEN f.id END) AS offline,
            SUM(f.size) AS bytes
     FROM file f JOIN file_link l ON l.file = f.id
     WHERE l.owner = ? OR l.owner IN (SELECT id FROM agenda_item WHERE meeting = ?)
        OR l.owner IN (SELECT c.paper FROM consultation c JOIN agenda_item a ON a.consultation = c.id WHERE a.meeting = ?)`,
    meeting,
    meeting,
    meeting,
  );
  return { gesamt: z?.gesamt ?? 0, offline: z?.offline ?? 0, bytes: z?.bytes ?? 0 };
}

export const gremienEinerSitzung = (meeting: string) =>
  alle<GremiumZeile>(
    'SELECT o.* FROM organization o JOIN meeting_organization mo ON mo.organization = o.id WHERE mo.meeting = ?',
    meeting,
  );

// Vorlagen -----------------------------------------------------------------

export function vorlagen(body: string, art?: string | null, grenze = 300): Promise<VorlageZeile[]> {
  return alle<VorlageZeile>(
    `SELECT * FROM paper WHERE body = ? ${art ? 'AND paper_type = ?' : ''} ORDER BY date DESC, reference DESC LIMIT ?`,
    body,
    ...(art ? [art] : []),
    grenze,
  );
}

export const vorlagenArten = (body: string) =>
  alle<{ paper_type: string; n: number }>(
    'SELECT paper_type, COUNT(*) AS n FROM paper WHERE body = ? AND paper_type IS NOT NULL GROUP BY paper_type ORDER BY n DESC',
    body,
  );

export const vorlage = (id: string) => eins<VorlageZeile>('SELECT * FROM paper WHERE id = ?', id);
export const vorlagenJson = (z: VorlageZeile) => JSON.parse(z.json) as OParlPaper & Record<string, unknown>;

export const beratungen = (paper: string) =>
  alle<{
    id: string;
    role: string | null;
    authoritative: number;
    meeting: string | null;
    agenda_item: string | null;
    meeting_name: string | null;
    meeting_start: string | null;
    cancelled: number | null;
    top_number: string | null;
    result: string | null;
  }>(
    `SELECT c.id, c.role, c.authoritative, c.meeting, c.agenda_item,
            m.name AS meeting_name, m.start AS meeting_start, m.cancelled,
            a.number AS top_number, a.result
     FROM consultation c
     LEFT JOIN meeting m ON m.id = c.meeting
     LEFT JOIN agenda_item a ON a.id = c.agenda_item
     WHERE c.paper = ? ORDER BY m.start`,
    paper,
  );

// Gremien ------------------------------------------------------------------

export const gremien = (body: string) =>
  alle<GremiumZeile & { kommend: number }>(
    `SELECT o.*, (SELECT COUNT(*) FROM meeting_organization mo JOIN meeting m ON m.id = mo.meeting
                  WHERE mo.organization = o.id AND m.start >= ?) AS kommend
     FROM organization o
     WHERE o.body = ? AND (o.end_date IS NULL OR o.end_date >= date('now'))
     ORDER BY kommend DESC, o.name`,
    heuteIso(),
    body,
  );

export const gremium = (id: string) => eins<GremiumZeile>('SELECT * FROM organization WHERE id = ?', id);

export const sitzungenEinesGremiums = (org: string) =>
  alle<SitzungZeile>(
    `SELECT m.*, (SELECT COUNT(*) FROM agenda_item a WHERE a.meeting = m.id) AS tops FROM meeting m
     JOIN meeting_organization mo ON mo.meeting = m.id WHERE mo.organization = ? ORDER BY m.start DESC LIMIT 60`,
    org,
  );

export const gefolgteGremien = (body: string) =>
  alle<{ ref: string }>("SELECT ref FROM bookmark WHERE art = 'gremium' AND body = ?", body);

// Suche --------------------------------------------------------------------

/**
 * Eingabe als FTS5-Ausdruck: jedes Wort als Phrase mit Präfix (`"haus"*`), alle Wörter müssen vorkommen. Phrasen
 * schützen vor der Syntax von FTS5 (`AND`, `-`, `:`, Klammern); Anführungszeichen fallen weg. `null`, wenn kein Wort
 * übrig bleibt.
 */
export function ftsAusdruck(text: string): string | null {
  const woerter = text
    .split(/\s+/)
    .map((w) => w.replace(/"/g, ''))
    .filter(Boolean);
  return woerter.length ? woerter.map((w) => `"${w}"*`).join(' ') : null;
}

export async function suchen(q: string, body: string | null, grenze = 60): Promise<Treffer[]> {
  const treffer = await trefferSuchen(q, body, grenze);
  // Das Aktenzeichen steht im Suchindex (damit „V/0525“ trifft), angezeigt werden aber nur Art und Datum
  const vorlagen = treffer.filter((t) => t.art === 'vorlage').map((t) => t.ref);
  if (!vorlagen.length) return treffer;
  const arten = await alle<{ id: string; paper_type: string | null }>(
    `SELECT id, paper_type FROM paper WHERE id IN (${vorlagen.map(() => '?').join(',')})`,
    ...vorlagen,
  );
  const nachId = new Map(arten.map((a) => [a.id, a.paper_type]));
  return treffer.map((t) => (t.art === 'vorlage' ? { ...t, vorlagenart: nachId.get(t.ref) ?? null } : t));
}

async function trefferSuchen(q: string, body: string | null, grenze: number): Promise<Treffer[]> {
  const text = q.trim();
  if (text.length < 2) return [];
  const bodyFilter = body ? 'AND body = ?' : '';
  const ausdruck = ftsAusdruck(text);
  if (hatVolltext() && ausdruck) {
    return alle<Treffer>(
      // Treffer im Titel zuerst und davon die neueren; die übrigen nach Relevanz (bm25: Titel 8, Untertitel 3, Text 1)
      `SELECT art, ref, titel, untertitel, datum FROM suche WHERE suche MATCH ? ${bodyFilter}
       ORDER BY CASE WHEN titel LIKE ? THEN 0 ELSE 1 END, CASE WHEN titel LIKE ? THEN datum END DESC, bm25(suche, 8.0, 3.0, 1.0), datum DESC LIMIT ?`,
      ausdruck,
      ...(body ? [body] : []),
      `%${text.replace(/[%_]/g, '')}%`,
      `%${text.replace(/[%_]/g, '')}%`,
      grenze,
    );
  }
  const muster = `%${text.replace(/[%_]/g, '')}%`;
  return alle<Treffer>(
    `SELECT art, ref, titel, untertitel, datum FROM suche
     WHERE (titel LIKE ? OR untertitel LIKE ? OR inhalt LIKE ?) ${bodyFilter}
     ORDER BY CASE WHEN titel LIKE ? THEN 0 ELSE 1 END, datum DESC LIMIT ?`,
    muster,
    muster,
    muster,
    ...(body ? [body] : []),
    muster,
    grenze,
  );
}

// Merkliste und Notizen ----------------------------------------------------

export const gemerkt = () => alle<Gemerkt>('SELECT * FROM bookmark ORDER BY created_at DESC');

export const istGemerkt = async (ref: string) => !!(await eins<{ ref: string }>('SELECT ref FROM bookmark WHERE ref = ?', ref));

export async function merken(e: Omit<Gemerkt, 'created_at'>): Promise<void> {
  await ausfuehren(
    'INSERT OR REPLACE INTO bookmark (ref, art, titel, untertitel, body, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    e.ref,
    e.art,
    e.titel,
    e.untertitel,
    e.body,
    new Date().toISOString(),
  );
  melden('bookmark');
}

export async function vergessen(ref: string): Promise<void> {
  await ausfuehren('DELETE FROM bookmark WHERE ref = ?', ref);
  melden('bookmark');
}

export type Notiz = { ref: string; art: string; text: string; updated_at: string; sent_at: string | null };

export const notiz = (ref: string) => eins<Notiz>('SELECT * FROM note WHERE ref = ?', ref);

export async function notizSpeichern(ref: string, art: string, text: string): Promise<void> {
  if (!text.trim()) {
    await ausfuehren('DELETE FROM note WHERE ref = ?', ref);
  } else {
    await ausfuehren(
      `INSERT INTO note (ref, art, text, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(ref) DO UPDATE SET text = excluded.text, updated_at = excluded.updated_at, sent_at = NULL`,
      ref,
      art,
      text,
      new Date().toISOString(),
    );
  }
  melden('note');
}

export const notizenAnzahl = async () => (await eins<{ n: number }>('SELECT COUNT(*) AS n FROM note'))?.n ?? 0;

// Work ---------------------------------------------------------------------

type MitOrg<T> = T & { org: string };

async function workListe<T>(art: string, sql = '', ...params: (string | number)[]): Promise<MitOrg<T>[]> {
  const z = await alle<{ json: string; org: string }>(`SELECT json, org FROM work_item WHERE art = ? ${sql} ORDER BY sortierung`, art, ...params);
  return z.map((r) => ({ ...(JSON.parse(r.json) as T), org: r.org }));
}

export const workOrganisationen = async () =>
  (await alle<{ json: string }>('SELECT json FROM work_org ORDER BY name')).map((r) => JSON.parse(r.json) as WorkOrganisation);

export const aufgaben = () => workListe<WorkAufgabe>('aufgabe');
export const fraktionssitzungenKommend = () => workListe<WorkFraktionssitzung>('fraktionssitzung', 'AND sortierung >= ?', heuteIso());
export const termineKommend = () => workListe<WorkTermin>('termin', 'AND sortierung >= ?', heuteIso().slice(0, 10));
export const antraege = () =>
  alle<{ json: string; org: string }>("SELECT json, org FROM work_item WHERE art = 'antrag' ORDER BY sortierung DESC").then((z) =>
    z.map((r) => ({ ...(JSON.parse(r.json) as WorkAntrag), org: r.org })),
  );

export async function workEintrag<T>(art: string, id: string): Promise<MitOrg<T> | null> {
  const z = await eins<{ json: string; org: string }>('SELECT json, org FROM work_item WHERE art = ? AND id = ?', art, id);
  return z ? { ...(JSON.parse(z.json) as T), org: z.org } : null;
}

export type Fraktionssitzung = MitOrg<WorkFraktionssitzung & Partial<WorkFraktionssitzungMitTagesordnung>>;

/** Lokal umschalten und Befehl einreihen (siehe sync/ausgang.ts) */
export async function aufgabeLokalSetzen(id: string, erledigt: boolean): Promise<void> {
  const z = await eins<{ json: string }>("SELECT json FROM work_item WHERE art = 'aufgabe' AND id = ?", id);
  if (!z) return;
  const a = JSON.parse(z.json) as WorkAufgabe;
  a.erledigt = erledigt;
  a.status = erledigt ? 'done' : 'in_progress';
  a.erledigt_am = erledigt ? new Date().toISOString() : null;
  await ausfuehren("UPDATE work_item SET json = ? WHERE art = 'aufgabe' AND id = ?", JSON.stringify(a), id);
  melden('work_item');
}

/** Felder einer Aufgabe lokal ändern, bis der Befehl gesendet und der nächste Abgleich da ist */
export async function aufgabeLokalAendern(id: string, felder: Partial<WorkAufgabeMitDetails>): Promise<void> {
  const z = await eins<{ json: string }>("SELECT json FROM work_item WHERE art = 'aufgabe' AND id = ?", id);
  if (!z) return;
  const a = { ...(JSON.parse(z.json) as WorkAufgabe), ...felder };
  a.erledigt = a.status === 'done';
  await ausfuehren(
    "UPDATE work_item SET json = ?, sortierung = ? WHERE art = 'aufgabe' AND id = ?",
    JSON.stringify(a),
    a.faellig_am ?? '9999',
    id,
  );
  melden('work_item');
}

/** Neue Aufgabe als Platzhalter (Kennung `neu:…`); der Abgleich nach dem Senden ersetzt sie durch die echte. */
export async function aufgabeLokalNeu(org: string, id: string, a: Omit<WorkAufgabe, 'id'>): Promise<void> {
  await ausfuehren(
    'INSERT OR REPLACE INTO work_item (art, id, org, sortierung, json) VALUES (?, ?, ?, ?, ?)',
    'aufgabe',
    id,
    org,
    a.faellig_am ?? '9999',
    JSON.stringify({ ...a, id }),
  );
  melden('work_item');
}

export async function aufgabeLokalLoeschen(id: string): Promise<void> {
  await ausfuehren("DELETE FROM work_item WHERE art = 'aufgabe' AND id = ?", id);
  melden('work_item');
}

export async function terminAntwortLokal(id: string, antwort: string): Promise<void> {
  const z = await eins<{ json: string }>("SELECT json FROM work_item WHERE art = 'termin' AND id = ?", id);
  if (!z) return;
  const t = JSON.parse(z.json) as WorkTermin;
  t.meine_antwort = antwort;
  await ausfuehren("UPDATE work_item SET json = ? WHERE art = 'termin' AND id = ?", JSON.stringify(t), id);
  melden('work_item');
}

export const ausstehend = (ziel: string) =>
  eins<{ status: string; last_error: string | null }>("SELECT status, last_error FROM outbox WHERE ziel = ? ORDER BY created_at DESC LIMIT 1", ziel);

export const ausgangAnzahl = async () => (await eins<{ n: number }>("SELECT COUNT(*) AS n FROM outbox"))?.n ?? 0;

// Nach UUID (Adressen der App) -------------------------------------------------

export const sitzungIdAus = async (uuid: string) => (await eins<{ id: string }>('SELECT id FROM meeting WHERE uuid = ?', uuid))?.id ?? null;
export const vorlageIdAus = async (uuid: string) => (await eins<{ id: string }>('SELECT id FROM paper WHERE uuid = ?', uuid))?.id ?? null;
export const topIdAus = async (uuid: string) => (await eins<{ id: string }>('SELECT id FROM agenda_item WHERE uuid = ?', uuid))?.id ?? null;
export const gremiumIdAus = async (uuid: string) =>
  (await eins<{ id: string }>('SELECT id FROM organization WHERE id LIKE ?', `%/${uuid}`))?.id ?? null;
export const dateiIdAus = async (uuid: string) => (await eins<{ id: string }>('SELECT id FROM file WHERE id LIKE ?', `%/${uuid}`))?.id ?? null;

/** Kurzinfo zu Sitzungen gefolgter Gremien in den nächsten Tagen (zum Vorladen der Unterlagen) */
export const sitzungenZumVorladen = (tage: number) =>
  alle<{ id: string }>(
    `SELECT DISTINCT m.id FROM meeting m JOIN meeting_organization mo ON mo.meeting = m.id
     JOIN bookmark b ON b.ref = mo.organization AND b.art = 'gremium'
     WHERE m.start >= ? AND m.start < ? AND m.cancelled = 0`,
    heuteIso(),
    new Date(Date.now() + tage * 86_400_000).toISOString(),
  );

export const wartendeBefehle = async () =>
  (await eins<{ n: number }>("SELECT COUNT(*) AS n FROM outbox WHERE status = 'wartet-anmeldung'"))?.n ?? 0;
