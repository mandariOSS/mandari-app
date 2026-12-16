/**
 * Prüfungen der Anmeldung: Server und Anmeldeadressen nur über https und vom selben Host, die Antwort der Anmeldeseite
 * (RFC 9207) und das ID-Token (OIDC Core 3.1.3.7). Das ID-Token kommt direkt vom Token-Endpunkt über TLS; seine
 * Signatur prüft die App deshalb nicht, wohl aber Aussteller, Empfänger, Ablauf, `nonce` und dass die Anmeldung
 * (`auth_time`) in diesem Ablauf stattfand.
 */
import type { Person } from './tokens';

export type Discovery = {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  revocation_endpoint?: string;
  end_session_endpoint?: string;
  authorization_response_iss_parameter_supported?: boolean;
};

/** Spielraum für abweichende Uhren beim Ablauf des ID-Tokens */
const UHR_SPIELRAUM_S = 120;
/** Spielraum zwischen Anmeldung und Ausstellung des ID-Tokens über die Dauer des Ablaufs hinaus (Netz, Weiterleitungen) */
const ABLAUF_SPIELRAUM_S = 60;

/**
 * Ursprung einer https-Adresse (RFC 6454): Schema und Host in Kleinbuchstaben, Port 443 wie ohne Port. `null` ohne
 * https, mit Zugangsdaten in der Adresse oder ohne Host.
 */
export function ursprung(adresse: unknown): string | null {
  if (typeof adresse !== 'string') return null;
  const m = /^https:\/\/([^/?#\s@]+)(?:[/?#]|$)/i.exec(adresse.trim());
  const host = m?.[1]?.toLowerCase().replace(/:443$/, '');
  return host && !host.startsWith(':') ? `https://${host}` : null;
}

/** Passt die Discovery zum gewählten Server? `null`: ja, sonst der Grund. */
export function discoveryPruefen(d: Discovery, server: string): string | null {
  const eigen = ursprung(server);
  if (!eigen) return 'Die Anmeldung geht nur über eine sichere Verbindung (https).';
  const adressen = [d.issuer, d.authorization_endpoint, d.token_endpoint];
  if (d.revocation_endpoint) adressen.push(d.revocation_endpoint);
  if (adressen.some((a) => ursprung(a) !== eigen)) {
    return `Die Anmeldung von ${eigen.slice('https://'.length)} zeigt auf einen anderen Server.`;
  }
  return null;
}

/** Antwort der Anmeldeseite: `iss` muss stimmen und kommen, wenn der Server es zusagt (RFC 9207). */
export function antwortPruefen(params: Record<string, string>, d: Discovery): boolean {
  if (params.iss === undefined) return d.authorization_response_iss_parameter_supported !== true;
  return params.iss === d.issuer;
}

/** Nutzdaten eines JWT, ungeprüft; `null`, wenn es sich nicht lesen lässt. */
export function jwtNutzlast(token: string): Record<string, unknown> | null {
  try {
    const teil = token.split('.')[1] ?? '';
    const b64 = teil.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(teil.length / 4) * 4, '=');
    const json = decodeURIComponent(
      Array.from(atob(b64))
        .map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`)
        .join(''),
    );
    const d: unknown = JSON.parse(json);
    return d && typeof d === 'object' && !Array.isArray(d) ? (d as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * ID-Token aus der Antwort des Token-Endpunkts prüfen (OIDC Core 3.1.3.7): Es muss da sein, vom Server stammen, für die
 * App ausgestellt, nicht abgelaufen sein und die `nonce` dieser Anmeldung tragen. Die Anmeldung (`auth_time`) muss in
 * diesem Ablauf stattgefunden haben: Zwischen ihr und der Ausstellung (`iat`, beides nach der Uhr des Servers) liegt
 * höchstens `dauerS`, die Zeit seit dem Öffnen der Anmeldeseite, plus Spielraum. Ergebnis: die Person oder `null`.
 */
export function idTokenPruefen(
  idToken: string | undefined,
  erwartet: { issuer: string; clientId: string; nonce: string; dauerS: number; jetzt?: number },
): Person | null {
  if (!idToken) return null;
  const d = jwtNutzlast(idToken);
  if (!d || typeof d.sub !== 'string' || !d.sub) return null;
  if (d.iss !== erwartet.issuer) return null;
  const aud = Array.isArray(d.aud) ? d.aud : [d.aud];
  if (!aud.includes(erwartet.clientId)) return null;
  if (aud.length > 1 && d.azp !== erwartet.clientId) return null;
  if (d.azp !== undefined && d.azp !== erwartet.clientId) return null;
  if (typeof d.exp !== 'number' || d.exp * 1000 < (erwartet.jetzt ?? Date.now()) - UHR_SPIELRAUM_S * 1000) return null;
  if (d.nonce !== erwartet.nonce) return null;
  if (typeof d.iat !== 'number' || typeof d.auth_time !== 'number') return null;
  if (d.auth_time > d.iat + ABLAUF_SPIELRAUM_S) return null;
  if (d.iat - d.auth_time > erwartet.dauerS + ABLAUF_SPIELRAUM_S) return null;
  return {
    sub: d.sub,
    name: typeof d.name === 'string' ? d.name : null,
    email: typeof d.email === 'string' ? d.email : null,
  };
}
