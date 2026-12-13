/**
 * Abgleich der Work-Inhalte der angemeldeten Person: Organisationen, eigene offene Aufgaben, kommende
 * Fraktionssitzungen und Termine, Anträge. Alles liegt danach lokal und ist offline lesbar.
 */
import { ApiFehler } from '@/api/http';
import type { WorkAntrag, WorkAufgabe, WorkFraktionssitzung, WorkOrganisation, WorkTermin } from '@/api/typen';
import {
  antraegeLesen,
  aufgabenLesen,
  fraktionssitzungLesen,
  fraktionssitzungenLesen,
  fraktionssitzungenVergangenLesen,
  organisationenLesen,
  termineLesen,
} from '@/api/work';
import { zugriff } from '@/auth/tokens';
import { alle, kvLesen, kvSchreiben, melden, transaktion } from '@/data/db';

export type WorkArt = 'aufgabe' | 'fraktionssitzung' | 'termin' | 'antrag';

export async function workAbgleichen(einstieg: string): Promise<'ok' | 'abgemeldet' | 'fehlt'> {
  const token = await zugriff('lesen');
  if (!token) return 'abgemeldet';
  let orgs: WorkOrganisation[];
  try {
    orgs = await organisationenLesen(einstieg, token);
  } catch (e) {
    if (e instanceof ApiFehler && e.status === 404) return 'fehlt';
    if (e instanceof ApiFehler && (e.status === 401 || e.status === 403)) return 'abgemeldet';
    throw e;
  }
  const jetzt = new Date().toISOString();
  await transaktion(async (d) => {
    await d.runAsync('DELETE FROM work_org', []);
    for (const o of orgs) {
      await d.runAsync('INSERT INTO work_org (kurzname, name, json, synced_at) VALUES (?, ?, ?, ?)', [o.kurzname, o.name, JSON.stringify(o), jetzt]);
    }
    await d.runAsync(`DELETE FROM work_item WHERE org NOT IN (${orgs.map(() => '?').join(',') || "''"})`, orgs.map((o) => o.kurzname));
  });
  melden('work_org', 'work_item');

  for (const o of orgs) {
    const t = (await zugriff('lesen')) ?? token;
    const darf = (recht: string) => o.rechte.length === 0 || o.rechte.some((r) => r.startsWith(recht));
    const sitzungenDa = darf('meeting') || darf('faction');
    const [aufgaben, sitzungen, vergangen, termine, antraege]: [
      WorkAufgabe[],
      WorkFraktionssitzung[],
      WorkFraktionssitzung[],
      WorkTermin[],
      WorkAntrag[],
    ] = await Promise.all([
      darf('task') ? aufgabenLesen(o, t).catch(leerBei403<WorkAufgabe>) : Promise.resolve([]),
      sitzungenDa ? fraktionssitzungenLesen(o, t).catch(leerBei403<WorkFraktionssitzung>) : Promise.resolve([]),
      sitzungenDa ? fraktionssitzungenVergangenLesen(o, t).catch(leerBei403<WorkFraktionssitzung>) : Promise.resolve([]),
      termineLesen(o, t).catch(leerBei403<WorkTermin>),
      darf('motion') ? antraegeLesen(o, t).catch(leerBei403<WorkAntrag>) : Promise.resolve([]),
    ]);
    // Tagesordnungen der nächsten Fraktionssitzungen gleich mitnehmen (für offline)
    const mitTo = await Promise.all(
      sitzungen.slice(0, 5).map((s) => fraktionssitzungLesen(s.adresse, t).catch(() => s)),
    );
    await transaktion(async (d) => {
      // Einzelheiten einer Aufgabe (Checkliste, Zuständige) kommen nicht mit der Liste: bis zum nächsten Öffnen behalten
      const vorher = await d.getAllAsync<{ id: string; json: string }>("SELECT id, json FROM work_item WHERE org = ? AND art = 'aufgabe'", [o.kurzname]);
      const details = new Map(vorher.map((z) => [z.id, aufgabenDetails(JSON.parse(z.json) as Record<string, unknown>)]));
      await d.runAsync('DELETE FROM work_item WHERE org = ?', [o.kurzname]);
      const rein = (art: WorkArt, id: string, sortierung: string | null, json: unknown) =>
        d.runAsync('INSERT OR REPLACE INTO work_item (art, id, org, sortierung, json) VALUES (?, ?, ?, ?, ?)', [art, id, o.kurzname, sortierung, JSON.stringify(json)]);
      for (const a of aufgaben) await rein('aufgabe', a.id, a.faellig_am ?? '9999', { ...details.get(a.id), ...a });
      for (const s of [...mitTo, ...sitzungen.slice(5), ...vergangen]) await rein('fraktionssitzung', s.id, s.beginn, s);
      for (const x of termine) await rein('termin', x.id, x.beginn, x);
      for (const x of antraege) await rein('antrag', x.id, x.geaendert_am, x);
    });
  }
  await kvSchreiben('work.stand', jetzt);
  melden('work_item');
  return 'ok';
}

const DETAILS = ['checkliste', 'zustaendige', 'antrag', 'fraktionssitzung', 'web', 'erstellt_am'] as const;

/** Felder, die nur der Einzelabruf einer Aufgabe liefert */
export function aufgabenDetails(alt: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(DETAILS.filter((k) => k in alt).map((k) => [k, alt[k]]));
}

function leerBei403<T>(e: unknown): T[] {
  if (e instanceof ApiFehler && (e.status === 403 || e.status === 404)) return [];
  throw e;
}

export async function workStand(): Promise<string | null> {
  return kvLesen('work.stand');
}

export async function workOrganisationen(): Promise<WorkOrganisation[]> {
  const z = await alle<{ json: string }>('SELECT json FROM work_org ORDER BY name');
  return z.map((r) => JSON.parse(r.json) as WorkOrganisation);
}
