/**
 * Token-Ketten der Anmeldung.
 *
 * Zwei Ketten: „lesen“ (Ratsdaten und Work lesen, bis zu 90 Tage) und „schreiben“ (Befehle von Work; verlangt den
 * zweiten Faktor und endet höchstens 7 Tage nach der Anmeldung). Refresh-Tokens rotieren bei jeder Nutzung; ein
 * doppelt benutztes widerruft die ganze Kette. Deshalb erneuert die App je Kette streng nacheinander, liest dabei nie
 * einen älteren Stand als den zuletzt geschriebenen und wiederholt eine Erneuerung nie von selbst.
 *
 * Abgemeldet wird nur, wenn der Server die Kette ausdrücklich beendet (`invalid_grant` und Verwandte nach RFC 6749,
 * Abschnitt 5.2). Netz- und Serverfehler lassen die Kette stehen; der nächste Abruf versucht es erneut.
 */
import { ApiFehler, abrufen } from '@/api/http';
import { CLIENT_ID } from '@/konfig';

import { sicherLesen, sicherSchreiben } from './ablage';

export type Stufe = 'lesen' | 'schreiben';

export type Kette = {
  server: string;
  tokenEndpunkt: string;
  widerrufEndpunkt: string | null;
  access: string;
  refresh: string | null;
  /** Ablauf des Access-Tokens (ms seit 1970) */
  ablauf: number;
  scope: string;
  angemeldetAm: number;
  person: Person | null;
};

export type Person = { sub: string; name: string | null; email: string | null };

export type TokenAntwort = {
  access_token: string;
  token_type: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
  id_token?: string;
};

/** Fehlercodes des Token-Endpunkts, mit denen die Kette sicher zu Ende ist (RFC 6749, Abschnitt 5.2). */
const KETTE_BEENDET = new Set(['invalid_grant', 'invalid_client', 'unauthorized_client']);

const schluessel = (s: Stufe) => `kette.${s}`;
const cache = new Map<Stufe, Kette | null>();
/** Laufende Lesevorgänge aus dem Speicher, je Stufe höchstens einer */
const lesend = new Map<Stufe, Promise<Kette | null>>();
/** Zählt Schreibvorgänge je Stufe: Ein Lesevorgang, der älter ist als der letzte Schreibvorgang, gilt nicht. */
const geschrieben = new Map<Stufe, number>();
/** Laufender Zugriff je Stufe (Lesen, Prüfen, Erneuern in einem Schritt) */
const laufend = new Map<Stufe, Promise<string | null>>();
const hoerer = new Set<() => void>();

export function aufAnmeldung(fn: () => void): () => void {
  hoerer.add(fn);
  return () => {
    hoerer.delete(fn);
  };
}

function melden() {
  for (const fn of hoerer) fn();
}

function auslesen(roh: string | null): Kette | null {
  try {
    return roh ? (JSON.parse(roh) as Kette) : null;
  } catch {
    return null;
  }
}

export function ketteLesen(stufe: Stufe): Promise<Kette | null> {
  if (cache.has(stufe)) return Promise.resolve(cache.get(stufe) ?? null);
  const offen = lesend.get(stufe);
  if (offen) return offen;
  const vorher = geschrieben.get(stufe) ?? 0;
  const lauf = sicherLesen(schluessel(stufe))
    .then((roh) => {
      // Während des Lesens geschrieben (etwa eine Erneuerung): Das Geschriebene gilt, nicht der ältere Stand
      if ((geschrieben.get(stufe) ?? 0) !== vorher) return cache.get(stufe) ?? null;
      const k = auslesen(roh);
      cache.set(stufe, k);
      return k;
    })
    .finally(() => lesend.delete(stufe));
  lesend.set(stufe, lauf);
  return lauf;
}

async function ketteSchreiben(stufe: Stufe, k: Kette | null): Promise<void> {
  geschrieben.set(stufe, (geschrieben.get(stufe) ?? 0) + 1);
  cache.set(stufe, k);
  await sicherSchreiben(schluessel(stufe), k ? JSON.stringify(k) : null);
  melden();
}

/** Liest Name und E-Mail aus dem ID-Token. Es kam direkt vom Token-Endpunkt über TLS (OIDC Core 3.1.3.7). */
export function idTokenLesen(idToken: string | undefined): (Person & { nonce?: string }) | null {
  if (!idToken) return null;
  try {
    const teil = idToken.split('.')[1] ?? '';
    const b64 = teil.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(teil.length / 4) * 4, '=');
    const json = decodeURIComponent(
      Array.from(atob(b64))
        .map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`)
        .join(''),
    );
    const d = JSON.parse(json) as { sub: string; name?: string; email?: string; nonce?: string };
    return { sub: d.sub, name: d.name ?? null, email: d.email ?? null, nonce: d.nonce };
  } catch {
    return null;
  }
}

export async function ketteAnlegen(
  stufe: Stufe,
  t: TokenAntwort,
  ort: { server: string; tokenEndpunkt: string; widerrufEndpunkt: string | null },
  person: Person | null,
): Promise<void> {
  await ketteSchreiben(stufe, {
    ...ort,
    access: t.access_token,
    refresh: t.refresh_token ?? null,
    ablauf: Date.now() + (t.expires_in ?? 900) * 1000,
    scope: t.scope ?? '',
    angemeldetAm: Date.now(),
    person,
  });
}

/**
 * Gültiges Access-Token der Stufe oder null, wenn die Person (für diese Stufe) nicht angemeldet ist.
 * Wirft `ApiFehler` mit Art „netz“, wenn die Erneuerung gerade nicht möglich ist; die Kette bleibt dann erhalten.
 */
export function zugriff(stufe: Stufe): Promise<string | null> {
  const offen = laufend.get(stufe);
  if (offen) return offen;
  const lauf = (async () => {
    const k = await ketteLesen(stufe);
    if (!k) return null;
    if (k.ablauf - Date.now() > 60_000) return k.access;
    if (!k.refresh) {
      await ketteSchreiben(stufe, null);
      return null;
    }
    return erneuern(stufe, k);
  })().finally(() => laufend.delete(stufe));
  laufend.set(stufe, lauf);
  return lauf;
}

async function erneuern(stufe: Stufe, k: Kette): Promise<string | null> {
  let t: TokenAntwort | null;
  try {
    // Nie von selbst wiederholen: Hat der Server schon rotiert, wäre das alte Token verbraucht und die Kette weg
    const r = await abrufen<TokenAntwort>(k.tokenEndpunkt, {
      method: 'POST',
      formular: { grant_type: 'refresh_token', refresh_token: k.refresh ?? '', client_id: CLIENT_ID },
      ohneWiederholung: true,
    });
    t = r.daten;
    if (!t?.access_token) throw new ApiFehler(r.status, 'Leere Antwort beim Erneuern.', undefined, 'server');
  } catch (e) {
    if (e instanceof ApiFehler && e.code && KETTE_BEENDET.has(e.code)) {
      // Nur die Kette löschen, die abgelehnt wurde; eine inzwischen neue Anmeldung bleibt und gilt
      const jetzt = await ketteLesen(stufe);
      if (jetzt?.refresh !== k.refresh) return jetzt?.access ?? null;
      await ketteSchreiben(stufe, null);
      return null;
    }
    throw e;
  }
  const jetzt = await ketteLesen(stufe);
  // Inzwischen abgemeldet oder neu angemeldet: das Ergebnis verwerfen
  if (jetzt?.refresh !== k.refresh) return jetzt?.access ?? null;
  await ketteSchreiben(stufe, {
    ...k,
    access: t.access_token,
    refresh: t.refresh_token ?? k.refresh,
    ablauf: Date.now() + (t.expires_in ?? 900) * 1000,
    scope: t.scope ?? k.scope,
  });
  return t.access_token;
}

/** Abmelden: Tokens beim Server widerrufen (wenn erreichbar) und lokal löschen. */
export async function abmelden(nurStufe?: Stufe): Promise<void> {
  const stufen: Stufe[] = nurStufe ? [nurStufe] : ['schreiben', 'lesen'];
  for (const s of stufen) {
    // Eine laufende Erneuerung abwarten, damit der Widerruf das neueste Refresh-Token trifft
    await laufend.get(s)?.catch(() => null);
    const k = await ketteLesen(s);
    if (k?.widerrufEndpunkt && k.refresh) {
      try {
        await abrufen(k.widerrufEndpunkt, { method: 'POST', formular: { token: k.refresh, client_id: CLIENT_ID } });
      } catch {
        // offline: Token läuft serverseitig ab; die Person kann es unter „Verbundene Anwendungen“ widerrufen
      }
    }
    await ketteSchreiben(s, null);
  }
}

/** Schreibrecht ist höchstens 7 Tage nach der Anmeldung mit zweitem Faktor gültig. */
export function schreibenBis(k: Kette | null): Date | null {
  if (!k) return null;
  return new Date(k.angemeldetAm + 7 * 24 * 3600 * 1000);
}
