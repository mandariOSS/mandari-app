/**
 * Anmeldung im Systembrowser (RFC 8252): Code-Ablauf mit PKCE (S256), `state` und `nonce`, ohne Client-Secret.
 * Die Seite von mandari fragt Passwort oder Passkey und, falls eingerichtet, den zweiten Faktor selbst ab; die App
 * sieht nichts davon. Jede Anmeldung ist neu (`prompt=login`), auch wenn der Browser noch angemeldet ist; unter iOS
 * läuft sie in einer flüchtigen Browsersitzung. Geprüft werden Server, Antwort und ID-Token ({@link ./pruefung}).
 */
import * as AuthSession from 'expo-auth-session';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';

import { ApiFehler, abrufen, jsonHolen } from '@/api/http';
import { appBekannt } from '@/api/oparl';
import { CLIENT_ID, REDIRECT_NATIV, SCOPES_LESEN, SCOPES_SCHREIBEN } from '@/konfig';

import { antwortPruefen, type Discovery, discoveryPruefen, idTokenPruefen, ursprung } from './pruefung';
import { ketteAnlegen, type Stufe, type TokenAntwort } from './tokens';

WebBrowser.maybeCompleteAuthSession();

/** Höchstalter der Anmeldung in Sekunden; verlangt `auth_time` im ID-Token (OIDC Core 3.1.2.1) */
const MAX_ALTER = 10 * 60;

const NICHT_BESTAETIGT = 'Die Anmeldung ließ sich nicht bestätigen.';

export type AnmeldeErgebnis = { ok: true } | { ok: false; grund: 'abgebrochen' | 'fehler'; meldung?: string };

/** Text, wenn der Server die App (noch) nicht kennt oder keine Anmeldung anbietet */
export function nichtEingerichtet(server: string): string {
  const host = server.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  return `${host} hat die Anmeldung für die App noch nicht eingerichtet. Alles Öffentliche geht auch ohne Konto.`;
}

export function redirectUri(): string {
  return AuthSession.makeRedirectUri({ native: REDIRECT_NATIV, path: 'oauth/callback' });
}

export async function anmelden(server: string, stufe: Stufe): Promise<AnmeldeErgebnis> {
  if (!ursprung(server)) {
    return { ok: false, grund: 'fehler', meldung: 'Die Anmeldung geht nur über eine sichere Verbindung (https).' };
  }
  let d: Discovery;
  try {
    d = await jsonHolen<Discovery>(`${server}/.well-known/openid-configuration`, { gleicherUrsprung: true });
  } catch (e) {
    return { ok: false, grund: 'fehler', meldung: e instanceof Error ? e.message : String(e) };
  }
  // Aussteller und Anmeldeadressen über https und auf demselben Host wie der gewählte Server
  const problem = discoveryPruefen(d, server);
  if (problem) return { ok: false, grund: 'fehler', meldung: problem };
  // Kennt der Server die App nicht, endete die Anmeldeseite in einer Sackgasse; dann gar nicht erst öffnen
  if (!(await appBekannt(d.token_endpoint))) {
    return { ok: false, grund: 'fehler', meldung: nichtEingerichtet(server) };
  }
  const nonce = Crypto.randomUUID();
  const uri = redirectUri();
  const anfrage = new AuthSession.AuthRequest({
    clientId: CLIENT_ID,
    redirectUri: uri,
    scopes: stufe === 'schreiben' ? SCOPES_SCHREIBEN : SCOPES_LESEN,
    usePKCE: true,
    codeChallengeMethod: AuthSession.CodeChallengeMethod.S256,
    // Immer neu anmelden, nie still aus einer Sitzung im Browser (OIDC Core 3.1.2.1). Mit max_age gehört auth_time ins
    // ID-Token; daran prüft die App, dass die Anmeldung in diesem Ablauf stattfand.
    prompt: AuthSession.Prompt.Login,
    extraParams: { nonce, max_age: String(MAX_ALTER) },
  });
  // iOS: eigene Browsersitzung ohne Cookies des Browsers; nach der Anmeldung bleibt dort keine Sitzung zurück
  // Dauer mit der monotonen Uhr: Stellt jemand die Uhr des Geräts während der Anmeldung, verfälscht das sie nicht
  const beginn = performance.now();
  const antwort = await anfrage.promptAsync(
    { authorizationEndpoint: d.authorization_endpoint },
    { preferEphemeralSession: true },
  );
  if (antwort.type === 'cancel' || antwort.type === 'dismiss' || antwort.type === 'locked') {
    return { ok: false, grund: 'abgebrochen' };
  }
  if (antwort.type === 'error' || antwort.type !== 'success') {
    const fehler = antwort.type === 'error' ? (antwort.error?.description ?? antwort.params.error) : undefined;
    return { ok: false, grund: 'fehler', meldung: fehler ?? 'Die Anmeldung ist fehlgeschlagen.' };
  }
  // state prüft AuthRequest; iss nach RFC 9207 prüfen wir selbst
  if (!antwortPruefen(antwort.params, d) || !antwort.params.code) {
    return { ok: false, grund: 'fehler', meldung: 'Die Antwort kam von einem anderen Server.' };
  }
  try {
    const r = await abrufen<TokenAntwort>(d.token_endpoint, {
      method: 'POST',
      formular: {
        grant_type: 'authorization_code',
        code: antwort.params.code,
        redirect_uri: uri,
        client_id: CLIENT_ID,
        code_verifier: anfrage.codeVerifier ?? '',
      },
    });
    const t = r.daten;
    if (!t?.access_token) throw new ApiFehler(r.status, 'Keine Tokens erhalten.', undefined, 'server');
    // Dauer bis zum Eingang der Tokenantwort: Ausstellung (iat) und Anmeldung (auth_time) liegen davor
    const dauerS = Math.max(0, Math.ceil((performance.now() - beginn) / 1000));
    const person = idTokenPruefen(t.id_token, { issuer: d.issuer, clientId: CLIENT_ID, nonce, dauerS, maxAlterS: MAX_ALTER });
    if (!person) {
      await verwerfen(d, t);
      return { ok: false, grund: 'fehler', meldung: NICHT_BESTAETIGT };
    }
    await ketteAnlegen(
      stufe,
      t,
      { server, tokenEndpunkt: d.token_endpoint, widerrufEndpunkt: d.revocation_endpoint ?? null },
      person,
    );
    return { ok: true };
  } catch (e) {
    return { ok: false, grund: 'fehler', meldung: e instanceof Error ? e.message : String(e) };
  }
}

/** Tokens einer nicht bestätigten Anmeldung beim Server widerrufen, soweit er erreichbar ist. */
async function verwerfen(d: Discovery, t: TokenAntwort): Promise<void> {
  if (!d.revocation_endpoint) return;
  const tokens = t.refresh_token ? [t.refresh_token, t.access_token] : [t.access_token];
  for (const token of tokens) {
    try {
      await abrufen(d.revocation_endpoint, { method: 'POST', formular: { token, client_id: CLIENT_ID }, ohneWiederholung: true });
    } catch {
      // Läuft serverseitig ab; die Person kann es unter „Verbundene Anwendungen“ widerrufen
    }
  }
}
