/**
 * OParl 1.1 der mandari-Installation (Aggregator): lesend, anonym, gedrosselt.
 * Listen werden seitenweise über `links.next` gelesen; `modified_since` liefert auch Gelöschtes (`deleted: true`).
 */
import { ApiFehler, abrufen, jsonHolen } from './http';
import type { Einstieg, OParlKommuneEintrag, OParlListe, OParlUebersicht } from './typen';

export type Faehigkeiten = {
  server: string;
  name: string;
  /** Wurzel des Aggregators, etwa https://oparl.mandari.de/oparl/v1/ */
  oparl: string;
  /** Einstieg von Work oder null, wenn die Installation Work (noch) nicht über die Schnittstelle anbietet */
  work: string | null;
  /** Anbieter für die Anmeldung eingeschaltet */
  anmeldung: boolean;
};

export function serverNormalisieren(eingabe: string): string {
  let s = eingabe.trim();
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  return s.replace(/\/+$/, '');
}

/** Liest `GET /api/` und die OIDC-Discovery und ermittelt, was die Installation kann. */
export async function faehigkeitenLesen(server: string): Promise<Faehigkeiten> {
  const einstieg = await jsonHolen<Einstieg>(`${server}/api/`);
  const bereich = (key: string) => einstieg.areas?.find((a) => a.key === key)?.entry ?? null;
  const system = bereich('oparl') ?? einstieg.system;
  if (!system) throw new ApiFehler(0, 'Diese Installation bietet keine Ratsdaten an.', undefined, 'sonst');
  const oparl = system.replace(/system\/?$/, '');
  let work = bereich('work');
  if (!work) {
    // Ältere Einstiege nennen Work nicht; dann direkt nachsehen
    try {
      const r = await abrufen<unknown>(`${server}/api/mandari/v1/work/`);
      work = r.status === 200 || r.status === 401 ? `${server}/api/mandari/v1/work/` : null;
    } catch (e) {
      work = e instanceof ApiFehler && e.status === 401 ? `${server}/api/mandari/v1/work/` : null;
    }
  }
  let anmeldung = false;
  try {
    const d = await jsonHolen<{ authorization_endpoint?: string }>(`${server}/.well-known/openid-configuration`);
    anmeldung = !!d.authorization_endpoint;
  } catch {
    anmeldung = false;
  }
  return { server, name: einstieg.name, oparl, work, anmeldung };
}

export async function kommunenLesen(oparl: string): Promise<OParlKommuneEintrag[]> {
  const u = await jsonHolen<OParlUebersicht>(oparl);
  return (u.bodyIndex ?? []).slice().sort((a, b) => (a.displayName ?? a.name).localeCompare(b.displayName ?? b.name, 'de'));
}

/** Liest eine Liste vollständig, Seite für Seite. `seite` wird je Seite aufgerufen (zum Schreiben in die Datenbank). */
export async function listeLesen<T>(
  url: string,
  params: Record<string, string>,
  seite: (daten: T[], nr: number, gesamt: number | null) => Promise<void>,
): Promise<void> {
  const q = new URLSearchParams(params).toString();
  let naechste: string | null = q ? `${url}${url.includes('?') ? '&' : '?'}${q}` : url;
  let nr = 0;
  while (naechste) {
    nr += 1;
    const l: OParlListe<T> = await jsonHolen<OParlListe<T>>(naechste);
    await seite(l.data ?? [], nr, l.pagination?.totalPages ?? null);
    naechste = l.links?.next ?? null;
    if (nr > 500) break;
  }
}

export function objektHolen<T>(url: string): Promise<T> {
  return jsonHolen<T>(url);
}

/** Letzter Teil einer OParl-Adresse (UUID) */
export function uuidAus(id: string): string {
  return id.replace(/\/+$/, '').split('/').pop() ?? id;
}
