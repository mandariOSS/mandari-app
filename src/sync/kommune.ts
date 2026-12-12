/**
 * Abgleich einer Kommune aus dem OParl-Aggregator in die lokale Datenbank.
 *
 * Erster Abgleich: Gremien vollständig, Sitzungen der letzten Monate (mit Tagesordnung und Unterlagen-Angaben),
 * Vorlagen der letzten Monate (mit Beratungen). Danach nur Änderungen über `modified_since`, einschließlich
 * Gelöschtem. Je Seite eine Transaktion, damit ein Abbruch nichts halb schreibt.
 */
import type { SQLiteDatabase } from 'expo-sqlite';

import { listeLesen, uuidAus } from '@/api/oparl';
import type { OParlAgendaItem, OParlConsultation, OParlFile, OParlMeeting, OParlOrganization, OParlPaper } from '@/api/typen';
import { alle, ausfuehren, kvLesen, kvSchreiben, melden, transaktion } from '@/data/db';
import { ABGLEICH } from '@/konfig';
import { vorlagenart } from '@/lib/format';

export type BodyZeile = {
  id: string;
  server: string;
  name: string;
  display_name: string;
  slug: string | null;
  ags: string | null;
  links: string;
  web: string | null;
  followed: number;
  synced_at: string | null;
  sync_state: string | null;
  sync_error: string | null;
};

type Links = { body: string; paper: string; meeting: string; organization: string; person?: string };

type Geloescht = { id: string; deleted?: boolean };

const iso = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, '+00:00');

/** Abgleich-Fortschritt für die Anzeige */
export type Fortschritt = { schritt: 'gremien' | 'sitzungen' | 'vorlagen'; seite: number; seiten: number | null };

export async function kommuneAbgleichen(body: BodyZeile, fortschritt?: (f: Fortschritt) => void): Promise<void> {
  const links = JSON.parse(body.links) as Links;
  await ausfuehren("UPDATE body SET sync_state = 'laeuft', sync_error = NULL WHERE id = ?", body.id);
  melden('body');
  try {
    const gremien = await gremienAbgleichen(body, links, fortschritt);
    await sitzungenAbgleichen(body, links, gremien, fortschritt);
    await vorlagenAbgleichen(body, links, fortschritt);
    await ausfuehren("UPDATE body SET sync_state = 'ok', synced_at = ?, sync_error = NULL WHERE id = ?", new Date().toISOString(), body.id);
  } catch (e) {
    await ausfuehren(
      "UPDATE body SET sync_state = 'fehler', sync_error = ? WHERE id = ?",
      e instanceof Error ? e.message : String(e),
      body.id,
    );
    throw e;
  } finally {
    melden('body');
  }
}

/** Stand je Liste: Beginn des letzten vollständigen Laufs, zwei Minuten zurück (Uhren gehen nicht gleich). */
async function mitStand(
  body: string,
  liste: string,
  ersterLauf: () => string | null,
  lauf: (seit: string | null) => Promise<void>,
): Promise<void> {
  const schluessel = `stand.${body}.${liste}`;
  const beginn = iso(new Date(Date.now() - 120_000));
  const stand = (await kvLesen(schluessel)) ?? ersterLauf();
  await lauf(stand);
  await kvSchreiben(schluessel, beginn);
}

function dateienSchreiben(d: SQLiteDatabase, besitzer: string, rollen: [string, OParlFile[] | OParlFile | null | undefined][]) {
  const auftraege: Promise<unknown>[] = [d.runAsync('DELETE FROM file_link WHERE owner = ?', [besitzer])];
  let ord = 0;
  for (const [rolle, wert] of rollen) {
    const liste = Array.isArray(wert) ? wert : wert ? [wert] : [];
    for (const f of liste) {
      if (!f || typeof f !== 'object' || !f.id) continue;
      const x = f as OParlFile & Record<string, unknown>;
      auftraege.push(
        d.runAsync(
          `INSERT INTO file (id, name, file_name, mime, size, date, access_url, download_url, sha256, page_count)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET name = excluded.name, file_name = excluded.file_name, mime = excluded.mime,
             size = excluded.size, date = excluded.date, access_url = excluded.access_url,
             download_url = excluded.download_url, page_count = excluded.page_count,
             sha256 = excluded.sha256,
             local_path = CASE WHEN file.sha256 IS excluded.sha256 THEN file.local_path ELSE NULL END,
             downloaded_at = CASE WHEN file.sha256 IS excluded.sha256 THEN file.downloaded_at ELSE NULL END`,
          [
            x.id,
            x.name ?? x.fileName ?? null,
            x.fileName ?? null,
            x.mimeType ?? null,
            typeof x.size === 'number' ? x.size : null,
            x.date ?? null,
            x.accessUrl ?? null,
            x.downloadUrl ?? null,
            (x['mandari:sha256'] as string | undefined) ?? null,
            (x['mandari:pageCount'] as number | undefined) ?? null,
          ],
        ),
        d.runAsync('INSERT OR REPLACE INTO file_link (file, owner, role, ord) VALUES (?, ?, ?, ?)', [x.id, besitzer, rolle, ord++]),
      );
    }
  }
  return Promise.all(auftraege);
}

async function sucheSetzen(
  d: SQLiteDatabase,
  e: { ref: string; art: string; titel: string; untertitel?: string | null; inhalt?: string | null; body: string; datum?: string | null },
) {
  await d.runAsync('DELETE FROM suche WHERE ref = ?', [e.ref]);
  await d.runAsync('INSERT INTO suche (titel, untertitel, inhalt, art, ref, body, datum) VALUES (?, ?, ?, ?, ?, ?, ?)', [
    e.titel,
    e.untertitel ?? '',
    e.inhalt ?? '',
    e.art,
    e.ref,
    e.body,
    e.datum ?? '',
  ]);
}

async function gremienAbgleichen(body: BodyZeile, links: Links, fortschritt?: (f: Fortschritt) => void): Promise<Map<string, string>> {
  await mitStand(
    body.id,
    'organization',
    () => null,
    (seit) =>
      listeLesen<OParlOrganization & Geloescht>(links.organization, seit ? { modified_since: seit } : {}, async (daten, seite, seiten) => {
        fortschritt?.({ schritt: 'gremien', seite, seiten });
        await transaktion(async (d) => {
          for (const o of daten) {
            if (o.deleted) {
              await d.runAsync('DELETE FROM organization WHERE id = ?', [o.id]);
              await d.runAsync('DELETE FROM suche WHERE ref = ?', [o.id]);
              continue;
            }
            const { membership: _m, ...rest } = o as OParlOrganization & { membership?: unknown };
            await d.runAsync(
              `INSERT OR REPLACE INTO organization (id, body, name, short_name, classification, start_date, end_date, modified, json)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                o.id,
                body.id,
                o.name ?? o.shortName ?? 'Gremium',
                o.shortName ?? null,
                (o as { classification?: string }).classification ?? (o as { organizationType?: string }).organizationType ?? null,
                o.startDate ?? null,
                o.endDate ?? null,
                o.modified ?? null,
                JSON.stringify(rest),
              ],
            );
            await sucheSetzen(d, { ref: o.id, art: 'gremium', titel: o.name ?? '', untertitel: o.shortName, body: body.id });
          }
        });
        melden('organization', 'suche');
      }),
  );
  const namen = new Map<string, string>();
  for (const z of await alle<{ id: string; name: string }>('SELECT id, name FROM organization WHERE body = ?', body.id)) {
    namen.set(z.id, z.name);
  }
  return namen;
}

async function sitzungenAbgleichen(
  body: BodyZeile,
  links: Links,
  gremien: Map<string, string>,
  fortschritt?: (f: Fortschritt) => void,
): Promise<void> {
  await mitStand(
    body.id,
    'meeting',
    () => iso(new Date(Date.now() - ABGLEICH.sitzungenTage * 86_400_000)),
    (seit) =>
      listeLesen<OParlMeeting & Geloescht>(links.meeting, seit ? { modified_since: seit } : {}, async (daten, seite, seiten) => {
        fortschritt?.({ schritt: 'sitzungen', seite, seiten });
        await transaktion(async (d) => {
          for (const m of daten) {
            await sitzungSchreiben(d, body.id, m, gremien);
          }
        });
        melden('meeting', 'agenda_item', 'meeting_organization', 'file', 'file_link', 'suche');
      }),
  );
}

export function sitzungstitel(m: Pick<OParlMeeting, 'name' | 'organization'>, gremien: Map<string, string>): string {
  const orgs = (m.organization ?? []).map((o) => gremien.get(typeof o === 'string' ? o : (o as { id: string }).id)).filter(Boolean);
  if (orgs.length) return orgs.join(', ');
  return m.name && m.name !== 'Sitzung' ? m.name : 'Sitzung';
}

export async function sitzungSchreiben(d: SQLiteDatabase, body: string, m: OParlMeeting & Geloescht, gremien: Map<string, string>) {
  const agendaAlt = await d.getAllAsync<{ id: string }>('SELECT id FROM agenda_item WHERE meeting = ?', [m.id]);
  for (const a of agendaAlt) await d.runAsync('DELETE FROM suche WHERE ref = ?', [a.id]);
  await d.runAsync('DELETE FROM agenda_item WHERE meeting = ?', [m.id]);
  await d.runAsync('DELETE FROM meeting_organization WHERE meeting = ?', [m.id]);
  if (m.deleted) {
    await d.runAsync('DELETE FROM meeting WHERE id = ?', [m.id]);
    await d.runAsync('DELETE FROM file_link WHERE owner = ?', [m.id]);
    await d.runAsync('DELETE FROM suche WHERE ref = ?', [m.id]);
    return;
  }
  const orgs = (m.organization ?? []).map((o) => (typeof o === 'string' ? o : (o as { id: string }).id));
  const ort = m.location && typeof m.location === 'object' ? (m.location as { room?: string; description?: string; streetAddress?: string }) : null;
  const { agendaItem, auxiliaryFile, invitation, resultsProtocol, verbatimProtocol, ...rest } = m as OParlMeeting & {
    verbatimProtocol?: OParlFile;
  };
  const titel = sitzungstitel(m, gremien);
  await d.runAsync(
    `INSERT INTO meeting (id, uuid, body, name, start, end, cancelled, room, organizations, modified, json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, start = excluded.start, end = excluded.end,
       cancelled = excluded.cancelled, room = excluded.room, organizations = excluded.organizations,
       modified = excluded.modified, json = excluded.json`,
    [
      m.id,
      uuidAus(m.id),
      body,
      titel,
      m.start ?? null,
      m.end ?? null,
      m.cancelled ? 1 : 0,
      ort ? (ort.room ?? ort.description ?? ort.streetAddress ?? null) : null,
      JSON.stringify(orgs),
      m.modified ?? null,
      JSON.stringify(rest),
    ],
  );
  for (const o of orgs) await d.runAsync('INSERT OR IGNORE INTO meeting_organization (meeting, organization) VALUES (?, ?)', [m.id, o]);
  await dateienSchreiben(d, m.id, [
    ['einladung', invitation as OParlFile | undefined],
    ['ergebnis', resultsProtocol as OParlFile | undefined],
    ['wortprotokoll', verbatimProtocol],
    ['anlage', auxiliaryFile as OParlFile[] | undefined],
  ]);
  const datum = m.start ? new Date(m.start).toLocaleDateString('de-DE') : '';
  await sucheSetzen(d, { ref: m.id, art: 'sitzung', titel, untertitel: datum, body, datum: m.start ?? '' });
  let ord = 0;
  for (const a of (agendaItem ?? []) as (OParlAgendaItem & Record<string, unknown>)[]) {
    if (!a || typeof a !== 'object') continue;
    ord += 1;
    await d.runAsync(
      `INSERT OR REPLACE INTO agenda_item (id, uuid, meeting, number, ord, name, public, consultation, result, resolution_text, json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        a.id,
        uuidAus(a.id),
        m.id,
        a.number ?? null,
        typeof a.order === 'number' ? a.order : ord,
        a.name ?? null,
        a.public === false ? 0 : 1,
        typeof a.consultation === 'string' ? a.consultation : null,
        a.result ?? null,
        a.resolutionText ?? null,
        JSON.stringify(a),
      ],
    );
    await dateienSchreiben(d, a.id, [
      ['beschluss', a.resolutionFile as OParlFile | undefined],
      ['anlage', a.auxiliaryFile as OParlFile[] | undefined],
    ]);
    if (a.name) {
      await sucheSetzen(d, {
        ref: a.id,
        art: 'top',
        titel: a.name,
        untertitel: `${titel}, ${datum}`,
        inhalt: a.resolutionText ?? '',
        body,
        datum: m.start ?? '',
      });
    }
  }
}

async function vorlagenAbgleichen(body: BodyZeile, links: Links, fortschritt?: (f: Fortschritt) => void): Promise<void> {
  await mitStand(
    body.id,
    'paper',
    () => iso(new Date(Date.now() - ABGLEICH.vorlagenTage * 86_400_000)),
    (seit) =>
      listeLesen<OParlPaper & Geloescht>(links.paper, seit ? { modified_since: seit } : {}, async (daten, seite, seiten) => {
        fortschritt?.({ schritt: 'vorlagen', seite, seiten });
        await transaktion(async (d) => {
          for (const p of daten) await vorlageSchreiben(d, body.id, p);
        });
        melden('paper', 'consultation', 'file', 'file_link', 'suche');
      }),
  );
}

export async function vorlageSchreiben(d: SQLiteDatabase, body: string, p: OParlPaper & Geloescht) {
  await d.runAsync('DELETE FROM consultation WHERE paper = ?', [p.id]);
  if (p.deleted) {
    await d.runAsync('DELETE FROM paper WHERE id = ?', [p.id]);
    await d.runAsync('DELETE FROM file_link WHERE owner = ?', [p.id]);
    await d.runAsync('DELETE FROM suche WHERE ref = ?', [p.id]);
    return;
  }
  const { auxiliaryFile, mainFile, consultation, ...rest } = p as OParlPaper & { mainFile?: OParlFile };
  await d.runAsync(
    `INSERT OR REPLACE INTO paper (id, uuid, body, name, reference, date, paper_type, modified, json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [p.id, uuidAus(p.id), body, p.name ?? null, p.reference ?? null, p.date ?? null, p.paperType ?? null, p.modified ?? null, JSON.stringify(rest)],
  );
  for (const c of (consultation ?? []) as (OParlConsultation & Record<string, unknown>)[]) {
    if (!c || typeof c !== 'object') continue;
    await d.runAsync(
      'INSERT OR REPLACE INTO consultation (id, paper, agenda_item, meeting, role, authoritative, json) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [
        c.id,
        p.id,
        typeof c.agendaItem === 'string' ? c.agendaItem : null,
        typeof c.meeting === 'string' ? c.meeting : null,
        c.role ?? null,
        c.authoritative ? 1 : 0,
        JSON.stringify(c),
      ],
    );
  }
  await dateienSchreiben(d, p.id, [
    ['haupt', mainFile],
    ['anlage', auxiliaryFile as OParlFile[] | undefined],
  ]);
  const r = rest as Record<string, unknown>;
  await sucheSetzen(d, {
    ref: p.id,
    art: 'vorlage',
    titel: p.name ?? p.reference ?? 'Vorlage',
    untertitel: [p.reference, vorlagenart(p.paperType)].filter(Boolean).join(', '),
    inhalt: [r['mandari:summary'], r['mandari:originatorName']].filter((x) => typeof x === 'string').join('\n'),
    body,
    datum: p.date ?? '',
  });
}

/** Zeile aus dem Kommunenverzeichnis anlegen und folgen */
export async function kommuneFolgen(server: string, k: { body: string; name: string; displayName?: string; slug?: string; ags?: string; paper: string; meeting: string; organization: string; person?: string; web?: string }) {
  await ausfuehren(
    `INSERT INTO body (id, server, name, display_name, slug, ags, links, web, followed, followed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
     ON CONFLICT(id) DO UPDATE SET followed = 1, followed_at = excluded.followed_at, links = excluded.links`,
    k.body,
    server,
    k.name,
    k.displayName ?? k.name,
    k.slug ?? null,
    k.ags ?? null,
    JSON.stringify({ body: k.body, paper: k.paper, meeting: k.meeting, organization: k.organization, person: k.person }),
    k.web ?? null,
    new Date().toISOString(),
  );
  melden('body');
}

/** Kommune entfernen: alle lokalen Daten dazu löschen (Merkliste und Notizen bleiben). */
export async function kommuneEntfernen(id: string) {
  await transaktion(async (d) => {
    await d.runAsync('DELETE FROM file_link WHERE owner IN (SELECT id FROM meeting WHERE body = ?) OR owner IN (SELECT id FROM paper WHERE body = ?) OR owner IN (SELECT a.id FROM agenda_item a JOIN meeting m ON m.id = a.meeting WHERE m.body = ?)', [id, id, id]);
    await d.runAsync('DELETE FROM agenda_item WHERE meeting IN (SELECT id FROM meeting WHERE body = ?)', [id]);
    await d.runAsync('DELETE FROM meeting_organization WHERE meeting IN (SELECT id FROM meeting WHERE body = ?)', [id]);
    await d.runAsync('DELETE FROM consultation WHERE paper IN (SELECT id FROM paper WHERE body = ?)', [id]);
    await d.runAsync('DELETE FROM meeting WHERE body = ?', [id]);
    await d.runAsync('DELETE FROM paper WHERE body = ?', [id]);
    await d.runAsync('DELETE FROM organization WHERE body = ?', [id]);
    await d.runAsync('DELETE FROM suche WHERE body = ?', [id]);
    await d.runAsync('DELETE FROM file WHERE id NOT IN (SELECT file FROM file_link) AND local_path IS NULL', []);
    await d.runAsync("DELETE FROM kv WHERE key LIKE ?", [`stand.${id}.%`]);
    await d.runAsync('DELETE FROM body WHERE id = ?', [id]);
  });
  melden('body', 'meeting', 'paper', 'organization', 'agenda_item', 'suche', 'file', 'file_link', 'kv');
}

