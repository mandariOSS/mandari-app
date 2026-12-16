/**
 * HTTP für die gemeinsame mandari-Schnittstelle.
 *
 * - Höchstens ein Abruf zur Zeit je Host, mit Mindestabstand (OParl erlaubt 120 je Minute und IP).
 * - 429: warten nach `Retry-After`, dann erneut; 5xx: zweimal mit Pause.
 * - Bedingte Abrufe mit `ETag`/`If-None-Match`.
 * - Fehler nach RFC 9457 (`application/problem+json`) bzw. OParl `{error, status}` werden zu `ApiFehler`.
 */
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { ursprung } from '@/auth/pruefung';

export class ApiFehler extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly detail?: string,
    readonly art?: 'netz' | 'zeit' | 'server' | 'anmeldung' | 'rechte' | 'fehlt' | 'konflikt' | 'drossel' | 'sonst',
    /** Fehlercode nach RFC 6749, Abschnitt 5.2 (`error`), etwa `invalid_grant` vom Token-Endpunkt */
    readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiFehler';
  }
}

export function istNetzfehler(e: unknown): boolean {
  return e instanceof ApiFehler && (e.art === 'netz' || e.art === 'zeit');
}

const VERSION = Constants.expoConfig?.version ?? '1.0.0';
const USER_AGENT = `mandari-app/${VERSION} (${Platform.OS})`;

const MINDESTABSTAND_MS = 550;
const ZEITLIMIT_MS = 30_000;

const warteschlangen = new Map<string, Promise<unknown>>();
const letzterAbruf = new Map<string, number>();

function pause(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Reiht Abrufe je Host nacheinander ein. */
function einreihen<T>(host: string, fn: () => Promise<T>): Promise<T> {
  const vorher = warteschlangen.get(host) ?? Promise.resolve();
  const lauf = vorher
    .catch(() => undefined)
    .then(async () => {
      const seit = Date.now() - (letzterAbruf.get(host) ?? 0);
      if (seit < MINDESTABSTAND_MS) await pause(MINDESTABSTAND_MS - seit);
      try {
        return await fn();
      } finally {
        letzterAbruf.set(host, Date.now());
      }
    });
  warteschlangen.set(host, lauf);
  return lauf;
}

export type Anfrage = {
  method?: 'GET' | 'POST';
  token?: string | null;
  etag?: string | null;
  body?: unknown;
  headers?: Record<string, string>;
  /** Formular statt JSON (Token-Endpunkt) */
  formular?: Record<string, string>;
  /** Nie von selbst wiederholen, auch nicht nach 429 (Erneuern mit Refresh-Token: Es gilt nur einmal) */
  ohneWiederholung?: boolean;
  /** Antwort nur vom Ursprung der Anfrage annehmen, nicht nach einer Weiterleitung woandershin; mit Token oder Formular immer */
  gleicherUrsprung?: boolean;
};

export type Antwort<T> = { status: number; daten: T | null; etag: string | null; headers: Headers };

async function einmal<T>(url: string, a: Anfrage): Promise<Antwort<T>> {
  const headers: Record<string, string> = { Accept: 'application/json', ...a.headers };
  if (Platform.OS !== 'web') headers['User-Agent'] = USER_AGENT;
  if (a.token) headers.Authorization = `Bearer ${a.token}`;
  if (a.etag) headers['If-None-Match'] = a.etag;
  let body: string | undefined;
  if (a.formular) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    body = new URLSearchParams(a.formular).toString();
  } else if (a.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(a.body);
  }
  const abbruch = new AbortController();
  const uhr = setTimeout(() => abbruch.abort(), ZEITLIMIT_MS);
  // Das Zeitlimit gilt bis zum Ende der Antwort, nicht nur bis zu ihren Kopfzeilen
  try {
    let res: Response;
    try {
      res = await fetch(url, { method: a.method ?? 'GET', headers, body, signal: abbruch.signal });
    } catch (e) {
      const zeit = e instanceof Error && e.name === 'AbortError';
      throw new ApiFehler(0, zeit ? 'Der Server antwortet nicht.' : 'Keine Verbindung zum Server.', undefined, zeit ? 'zeit' : 'netz');
    }
    // Zugangsdaten nur vom angefragten Server: Hat er woandershin weitergeleitet, gilt die Antwort nicht. Die Adresse der
    // Antwort liefern Android (OkHttp), iOS (NSURLResponse) und Browser immer; fehlt sie, gilt die Antwort ebenso nicht
    if ((a.gleicherUrsprung || a.token || a.formular) && (!res.url || ursprung(res.url) !== ursprung(url))) {
      throw new ApiFehler(0, 'Der Server hat auf eine andere Adresse weitergeleitet.', undefined, 'sonst');
    }
    return await auswerten<T>(res, a, abbruch.signal);
  } finally {
    clearTimeout(uhr);
  }
}

async function auswerten<T>(res: Response, a: Anfrage, signal: AbortSignal): Promise<Antwort<T>> {
  const etag = res.headers.get('ETag');
  if (res.status === 304) return { status: 304, daten: null, etag: etag ?? a.etag ?? null, headers: res.headers };
  const typ = res.headers.get('Content-Type') ?? '';
  const istJson = typ.includes('json');
  const daten = istJson ? await res.json().catch(() => null) : null;
  if (signal.aborted) throw new ApiFehler(0, 'Der Server antwortet nicht.', undefined, 'zeit');
  if (!res.ok) throw fehlerAus(res.status, daten, res.headers);
  if (!istJson && res.status !== 204) {
    throw new ApiFehler(res.status, 'Der Server hat keine Daten geliefert.', `Antwort: ${typ || 'ohne Typ'}`, 'server');
  }
  return { status: res.status, daten: daten as T, etag, headers: res.headers };
}

function fehlerAus(status: number, daten: unknown, headers: Headers): ApiFehler {
  const d = (daten ?? {}) as Record<string, unknown>;
  const titel = typeof d.title === 'string' ? d.title : typeof d.error === 'string' ? d.error : undefined;
  const detail =
    typeof d.detail === 'string' ? d.detail : typeof d.error_description === 'string' ? d.error_description : undefined;
  const code = typeof d.error === 'string' ? d.error : undefined;
  if (status === 401) return new ApiFehler(401, titel ?? 'Bitte melde dich erneut an.', detail, 'anmeldung', code);
  if (status === 403) return new ApiFehler(403, titel ?? 'Dafür fehlen die Rechte.', detail, 'rechte');
  if (status === 404) return new ApiFehler(404, titel ?? 'Nicht gefunden.', detail, 'fehlt');
  if (status === 409 || status === 412) return new ApiFehler(status, titel ?? 'Das wurde inzwischen geändert.', detail, 'konflikt');
  if (status === 429) {
    const ab = Number(headers.get('Retry-After') ?? '10');
    return new ApiFehler(429, titel ?? 'Zu viele Abrufe.', String(Number.isFinite(ab) ? ab : 10), 'drossel');
  }
  if (status >= 500) return new ApiFehler(status, titel ?? 'Der Server hat einen Fehler gemeldet.', detail, 'server');
  return new ApiFehler(status, titel ?? `Anfrage abgelehnt (${status}).`, detail, 'sonst', code);
}

/** Abruf mit Drossel je Host und Wiederholung bei 429 und 5xx. */
export async function abrufen<T>(url: string, a: Anfrage = {}): Promise<Antwort<T>> {
  const host = url.split('/')[2] ?? url;
  let versuch = 0;
  for (;;) {
    try {
      return await einreihen(host, () => einmal<T>(url, a));
    } catch (e) {
      versuch += 1;
      if (!(e instanceof ApiFehler) || versuch > 3) throw e;
      if (a.ohneWiederholung) throw e;
      if (e.art === 'drossel') {
        await pause(Math.min(60, Number(e.detail ?? 10)) * 1000);
        continue;
      }
      // Schreibende Befehle tragen einen Idempotency-Key und dürfen deshalb ebenfalls wiederholt werden
      if (e.art === 'server' && versuch <= 2) {
        await pause(1500 * versuch);
        continue;
      }
      throw e;
    }
  }
}

export async function jsonHolen<T>(url: string, a: Anfrage = {}): Promise<T> {
  const r = await abrufen<T>(url, a);
  if (r.daten === null) throw new ApiFehler(r.status, 'Leere Antwort.', undefined, 'server');
  return r.daten;
}
