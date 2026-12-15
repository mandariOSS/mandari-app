/**
 * Anmeldung im Systembrowser (RFC 8252): Code-Ablauf mit PKCE (S256), `state` und `nonce`, ohne Client-Secret.
 * Die Seite von mandari fragt Passwort und zweiten Faktor selbst ab; die App sieht beides nie.
 */
import * as AuthSession from 'expo-auth-session';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';

import { ApiFehler, abrufen, jsonHolen } from '@/api/http';
import { appBekannt } from '@/api/oparl';
import { CLIENT_ID, REDIRECT_NATIV, SCOPES_LESEN, SCOPES_SCHREIBEN } from '@/konfig';

import { idTokenLesen, ketteAnlegen, type Stufe, type TokenAntwort } from './tokens';

WebBrowser.maybeCompleteAuthSession();

type Discovery = {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  revocation_endpoint?: string;
  end_session_endpoint?: string;
};

/** Höchstalter der Anmeldung im Browser in Sekunden: Lesen sieben Tage, Schreiben zehn Minuten */
const MAX_ALTER_LESEN = 7 * 24 * 3600;
const MAX_ALTER_SCHREIBEN = 10 * 60;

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
  let d: Discovery;
  try {
    d = await jsonHolen<Discovery>(`${server}/.well-known/openid-configuration`);
  } catch (e) {
    return { ok: false, grund: 'fehler', meldung: e instanceof Error ? e.message : String(e) };
  }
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
    // max_age (OIDC Core 3.1.2.1): Der Server erneuert nur Ketten, deren Anmeldezeitpunkt er kennt, und rechnet
    // ihre Höchstdauer ab diesem Zeitpunkt. Ohne max_age ginge eine ältere Sitzung im Browser ohne gemerkten
    // Zeitpunkt einfach durch; die Kette endete dann mit der ersten Erneuerung nach 15 Minuten. Schreiben gilt sieben
    // Tage ab der Anmeldung, deshalb dort eine frische.
    extraParams: { nonce, max_age: String(stufe === 'schreiben' ? MAX_ALTER_SCHREIBEN : MAX_ALTER_LESEN) },
  });
  const antwort = await anfrage.promptAsync(
    { authorizationEndpoint: d.authorization_endpoint },
    { preferEphemeralSession: false },
  );
  if (antwort.type === 'cancel' || antwort.type === 'dismiss' || antwort.type === 'locked') {
    return { ok: false, grund: 'abgebrochen' };
  }
  if (antwort.type === 'error' || antwort.type !== 'success') {
    const fehler = antwort.type === 'error' ? (antwort.error?.description ?? antwort.params.error) : undefined;
    return { ok: false, grund: 'fehler', meldung: fehler ?? 'Die Anmeldung ist fehlgeschlagen.' };
  }
  // state prüft AuthRequest; iss nach RFC 9207 prüfen wir selbst
  if (antwort.params.iss && antwort.params.iss !== d.issuer) {
    return { ok: false, grund: 'fehler', meldung: 'Die Antwort kam von einem anderen Server.' };
  }
  try {
    const r = await abrufen<TokenAntwort>(d.token_endpoint, {
      method: 'POST',
      formular: {
        grant_type: 'authorization_code',
        code: antwort.params.code ?? '',
        redirect_uri: uri,
        client_id: CLIENT_ID,
        code_verifier: anfrage.codeVerifier ?? '',
      },
    });
    const t = r.daten;
    if (!t?.access_token) throw new ApiFehler(r.status, 'Keine Tokens erhalten.', undefined, 'server');
    const id = idTokenLesen(t.id_token);
    if (t.id_token && id?.nonce !== nonce) {
      return { ok: false, grund: 'fehler', meldung: 'Die Anmeldung ließ sich nicht bestätigen.' };
    }
    await ketteAnlegen(
      stufe,
      t,
      { server, tokenEndpunkt: d.token_endpoint, widerrufEndpunkt: d.revocation_endpoint ?? null },
      id ? { sub: id.sub, name: id.name, email: id.email } : null,
    );
    return { ok: true };
  } catch (e) {
    return { ok: false, grund: 'fehler', meldung: e instanceof Error ? e.message : String(e) };
  }
}
