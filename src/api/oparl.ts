/**
 * OParl 1.1 der mandari-Installation (Aggregator): lesend, anonym, gedrosselt.
 * Listen werden seitenweise über `links.next` gelesen; `modified_since` liefert auch Gelöschtes (`deleted: true`).
 */
import { CLIENT_ID } from '@/konfig';

import { ApiFehler, abrufen, jsonHolen } from './http';
import type { Einstieg, OParlKommuneEintrag, OParlListe, OParlUebersicht } from './typen';

export type Faehigkeiten = {
  server: string;
  name: string;
  /** Wurzel des Aggregators, etwa https://oparl.mandari.de/oparl/v1/ */
  oparl: string;
  /** Einstieg von Work oder null, wenn die Installation Work (noch) nicht über die Schnittstelle anbietet */
  work: string | null;
  /** Anmeldung möglich: Anbieter eingeschaltet und die App dort eingetragen */
  anmeldung: boolean;
};

/** Code-Verifier für die Prüfung in {@link appBekannt}; PKCE verlangt 43 bis 128 Zeichen. */
const PRUEF_VERIFIER = 'pruefung-ob-die-app-eingetragen-ist-0000000000';

/**
 * Kennt der Server die App? Der Token-Endpunkt beantwortet einen erfundenen Code bei unbekannter Client-ID mit
 * `invalid_client` (RFC 6749, Abschnitt 5.2), bei bekannter mit `invalid_grant`. Ohne klare Antwort (kein Netz,
 * Serverfehler) gilt die App als bekannt; dann entscheidet die Anmeldeseite selbst.
 */
export async function appBekannt(tokenEndpunkt: string): Promise<boolean> {
  try {
    await abrufen(tokenEndpunkt, {
      method: 'POST',
      formular: { grant_type: 'authorization_code', client_id: CLIENT_ID, code: 'pruefung', code_verifier: PRUEF_VERIFIER },
    });
    return true;
  } catch (e) {
    return !(e instanceof ApiFehler && e.message === 'invalid_client');
  }
}

/** Serveradresse immer über https; `http://` wird zu `https://`. */
export function serverNormalisieren(eingabe: string): string {
  let s = eingabe.trim().replace(/^http:\/\//i, 'https://');
  if (!/^https:\/\//i.test(s)) s = `https://${s}`;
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
    const d = await jsonHolen<{ authorization_endpoint?: string; token_endpoint?: string }>(
      `${server}/.well-known/openid-configuration`,
    );
    anmeldung = !!d.authorization_endpoint && !!d.token_endpoint && (await appBekannt(d.token_endpoint));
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
