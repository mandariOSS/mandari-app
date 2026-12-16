/// <reference types="node" />
/**
 * Sichere Anmeldung: jedes Mal neu (`prompt=login`; Passwort oder Passkey und, falls eingerichtet, den zweiten Faktor
 * fragt die Anmeldeseite des Servers ab), flüchtige Browsersitzung unter iOS, Server und Anmeldeadressen nur über https
 * vom selben Host, `iss` nach RFC 9207, ID-Token mit Aussteller, Empfänger, Ablauf, `nonce` und einer Anmeldung in
 * diesem Ablauf. Die Anmeldeseite stellt ein nachgebauter `AuthRequest` dar.
 */
import { anmelden } from '@/auth/anmeldung';
import { antwortPruefen, type Discovery, discoveryPruefen, idTokenPruefen, ursprung } from '@/auth/pruefung';
import { abmelden, ketteLesen } from '@/auth/tokens';

const mockSpeicher = new Map<string, string>();
const mockAnfragen: Record<string, unknown>[] = [];
const mockGeoeffnet: { optionen: Record<string, unknown> }[] = [];
let mockRueckweg: () => Record<string, unknown>;

jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 0,
  getItemAsync: jest.fn(async (k: string) => mockSpeicher.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => {
    mockSpeicher.set(k, v);
  }),
  deleteItemAsync: jest.fn(async (k: string) => {
    mockSpeicher.delete(k);
  }),
}));
jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'nonce-dieser-anmeldung' }));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn() }));
jest.mock('expo-auth-session', () => ({
  Prompt: { Login: 'login', None: 'none' },
  CodeChallengeMethod: { S256: 'S256' },
  makeRedirectUri: () => 'de.mandari.app:/oauth/callback',
  AuthRequest: class {
    codeVerifier = 'v'.repeat(43);
    constructor(konfig: Record<string, unknown>) {
      mockAnfragen.push(konfig);
    }
    async promptAsync(_d: unknown, optionen: Record<string, unknown>) {
      mockGeoeffnet.push({ optionen });
      return mockRueckweg();
    }
  },
}));

const SERVER = 'https://mandari.example.org';
const DISCOVERY: Discovery = {
  issuer: SERVER,
  authorization_endpoint: `${SERVER}/oauth/authorize/`,
  token_endpoint: `${SERVER}/oauth/token/`,
  revocation_endpoint: `${SERVER}/oauth/revoke/`,
  authorization_response_iss_parameter_supported: true,
};

/** Wie im echten Netz: Die Antwort trägt die Adresse, von der sie kam */
function mitAdresse(adresse: string, antwort: Response): Response {
  return antwort.url ? antwort : Object.assign(antwort, { url: adresse });
}

function json(status: number, body: unknown): Response {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: new Headers({ 'Content-Type': 'application/json' }),
    json: async () => body,
  } as Response;
}

function jwt(nutzlast: Record<string, unknown>): string {
  const teil = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${teil({ alg: 'RS256', typ: 'JWT' })}.${teil(nutzlast)}.signatur`;
}

function idToken(abweichend: Record<string, unknown> = {}): string {
  return jwt({
    iss: SERVER,
    aud: 'de.mandari.app',
    sub: 'person-1',
    name: 'Erika Muster',
    exp: Math.floor(Date.now() / 1000) + 600,
    iat: Math.floor(Date.now() / 1000),
    auth_time: Math.floor(Date.now() / 1000) - 5,
    nonce: 'nonce-dieser-anmeldung',
    ...abweichend,
  });
}

let discovery: Discovery;
let tokenAntwort: () => Response;
let eingeloest: number;
let widerrufen: string[];

beforeEach(async () => {
  mockSpeicher.clear();
  mockAnfragen.length = 0;
  mockGeoeffnet.length = 0;
  discovery = { ...DISCOVERY };
  eingeloest = 0;
  widerrufen = [];
  mockRueckweg = () => ({ type: 'success', params: { code: 'c1', state: 's', iss: SERVER } });
  tokenAntwort = () =>
    json(200, { access_token: 'a1', token_type: 'Bearer', expires_in: 900, refresh_token: 'r1', id_token: idToken() });
  const server = async (adresse: string, init?: RequestInit): Promise<Response> => {
    const form = new URLSearchParams(String(init?.body ?? ''));
    if (adresse.endsWith('/.well-known/openid-configuration')) return json(200, discovery);
    if (adresse.endsWith('/oauth/revoke/')) {
      widerrufen.push(form.get('token') ?? '');
      return json(200, {});
    }
    if (adresse.endsWith('/oauth/token/')) {
      // Prüfung, ob der Server die App kennt (appBekannt): erfundener Code
      if (form.get('code') === 'pruefung') return json(400, { error: 'invalid_grant' });
      eingeloest += 1;
      return tokenAntwort();
    }
    return json(404, {});
  };
  jest.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => mitAdresse(String(url), await server(String(url), init)));
  // Ketten aus dem vorigen Test liegen noch im Speicher des Moduls
  await abmelden();
  widerrufen = [];
  (globalThis.fetch as jest.Mock).mockClear();
});

afterEach(() => jest.restoreAllMocks());

describe('Anmeldung', () => {
  it('verlangt jedes Mal eine neue Anmeldung (prompt=login), unter iOS ohne Browsersitzung', async () => {
    expect(await anmelden(SERVER, 'lesen')).toEqual({ ok: true });
    expect(mockAnfragen[0]?.prompt).toBe('login');
    expect(mockAnfragen[0]?.extraParams).toEqual({ nonce: 'nonce-dieser-anmeldung', max_age: '600' });
    expect(mockAnfragen[0]?.usePKCE).toBe(true);
    expect(mockGeoeffnet[0]?.optionen.preferEphemeralSession).toBe(true);
    const k = await ketteLesen('lesen');
    expect(k?.person?.sub).toBe('person-1');
  });

  it('ohne ID-Token keine Anmeldung; die Tokens werden widerrufen', async () => {
    tokenAntwort = () => json(200, { access_token: 'a1', token_type: 'Bearer', refresh_token: 'r1' });
    const r = await anmelden(SERVER, 'lesen');
    expect(r.ok).toBe(false);
    expect(await ketteLesen('lesen')).toBeNull();
    expect(widerrufen).toEqual(['r1', 'a1']);
  });

  it.each([
    ['fremde nonce', { nonce: 'andere' }],
    ['ohne nonce', { nonce: undefined }],
    ['anderer Aussteller', { iss: 'https://anderswo.example.org' }],
    ['für eine andere Anwendung', { aud: 'andere-app' }],
    ['abgelaufen', { exp: Math.floor(Date.now() / 1000) - 3600 }],
    ['ohne auth_time', { auth_time: undefined }],
    ['ohne iat', { iat: undefined }],
    ['Anmeldung vor diesem Ablauf', { auth_time: Math.floor(Date.now() / 1000) - 300 }],
    ['Anmeldung kurz vor diesem Ablauf', { auth_time: Math.floor(Date.now() / 1000) - 30 }],
  ])('lehnt ein ID-Token ab: %s', async (_name, abweichend) => {
    tokenAntwort = () =>
      json(200, { access_token: 'a1', token_type: 'Bearer', refresh_token: 'r1', id_token: idToken(abweichend) });
    expect((await anmelden(SERVER, 'lesen')).ok).toBe(false);
    expect(await ketteLesen('lesen')).toBeNull();
  });

  it('löst keinen Code ein, wenn iss fehlt oder nicht passt', async () => {
    mockRueckweg = () => ({ type: 'success', params: { code: 'c1', state: 's' } });
    expect((await anmelden(SERVER, 'lesen')).ok).toBe(false);
    mockRueckweg = () => ({ type: 'success', params: { code: 'c1', state: 's', iss: 'https://anderswo.example.org' } });
    expect((await anmelden(SERVER, 'lesen')).ok).toBe(false);
    expect(eingeloest).toBe(0);
  });

  it('öffnet keine Anmeldeseite, die auf einen anderen Server zeigt', async () => {
    discovery = { ...DISCOVERY, token_endpoint: 'https://anderswo.example.org/oauth/token/' };
    expect((await anmelden(SERVER, 'lesen')).ok).toBe(false);
    discovery = { ...DISCOVERY, authorization_endpoint: 'http://mandari.example.org/oauth/authorize/' };
    expect((await anmelden(SERVER, 'lesen')).ok).toBe(false);
    expect(mockGeoeffnet).toHaveLength(0);
  });

  it('nimmt Zugangsdaten und Discovery nur vom Ursprung des Servers an', async () => {
    const umgeleitet = (antwort: Response) => Object.assign(antwort, { url: 'https://anderswo.example.org/oauth/token/' });
    const vorher = tokenAntwort;
    tokenAntwort = () => umgeleitet(vorher());
    expect((await anmelden(SERVER, 'lesen')).ok).toBe(false);
    expect(await ketteLesen('lesen')).toBeNull();
    tokenAntwort = vorher;
    const echt = discovery;
    jest.mocked(globalThis.fetch).mockImplementationOnce(async () => umgeleitet(json(200, echt)));
    expect((await anmelden(SERVER, 'lesen')).ok).toBe(false);
    expect(mockGeoeffnet).toHaveLength(1);
  });

  it('nimmt Port 443 wie keinen Port', async () => {
    expect(await anmelden(`${SERVER}:443`, 'lesen')).toEqual({ ok: true });
  });

  it('meldet nie über http an', async () => {
    const r = await anmelden('http://mandari.example.org', 'lesen');
    expect(r).toEqual({ ok: false, grund: 'fehler', meldung: 'Die Anmeldung geht nur über eine sichere Verbindung (https).' });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});

describe('Prüfungen', () => {
  it('nimmt nur https mit eindeutigem Host als Ursprung', () => {
    expect(ursprung('https://Mandari.de/oauth/token/')).toBe('https://mandari.de');
    expect(ursprung('https://mandari.de')).toBe('https://mandari.de');
    expect(ursprung('https://mandari.de:443/oauth/')).toBe('https://mandari.de');
    expect(ursprung('https://mandari.de:0443')).toBe('https://mandari.de');
    expect(ursprung('https://mandari.de:abc/')).toBeNull();
    expect(ursprung('https://mandari.de:70000/')).toBeNull();
    expect(ursprung('https://[::1]:443/')).toBe('https://[::1]');
    expect(ursprung('https://mandari.de:8443/')).toBe('https://mandari.de:8443');
    expect(ursprung('https://:443/')).toBeNull();
    expect(ursprung('http://mandari.de/')).toBeNull();
    expect(ursprung('https://mandari.de@anderswo.example.org/')).toBeNull();
    expect(ursprung(undefined)).toBeNull();
  });

  it('verlangt dieselbe Adresse für Aussteller und alle Endpunkte', () => {
    expect(discoveryPruefen(DISCOVERY, SERVER)).toBeNull();
    expect(discoveryPruefen({ ...DISCOVERY, issuer: 'https://anderswo.example.org' }, SERVER)).not.toBeNull();
    expect(discoveryPruefen({ ...DISCOVERY, revocation_endpoint: 'https://x.example.org/r' }, SERVER)).not.toBeNull();
  });

  it('verlangt iss nur, wenn der Server es zusagt', () => {
    const ohne = { ...DISCOVERY, authorization_response_iss_parameter_supported: false };
    expect(antwortPruefen({ code: 'c' }, ohne)).toBe(true);
    expect(antwortPruefen({ code: 'c' }, DISCOVERY)).toBe(false);
    expect(antwortPruefen({ code: 'c', iss: SERVER }, DISCOVERY)).toBe(true);
  });

  it('begrenzt das Alter der Anmeldung auch bei langem Ablauf auf max_age', () => {
    const jetzt = Math.floor(Date.now() / 1000);
    const erwartet = { issuer: SERVER, clientId: 'de.mandari.app', nonce: 'nonce-dieser-anmeldung', maxAlterS: 600 };
    // 20 Minuten an der Anmeldeseite, die Anmeldung liegt bei der Ausstellung 15 Minuten zurück
    const alt = idToken({ iat: jetzt, auth_time: jetzt - 900 });
    expect(idTokenPruefen(alt, { ...erwartet, dauerS: 1200 })).toBeNull();
    const frisch = idToken({ iat: jetzt, auth_time: jetzt - 60 });
    expect(idTokenPruefen(frisch, { ...erwartet, dauerS: 1200 })?.sub).toBe('person-1');
  });

  it('verlangt azp bei mehreren Empfängern', () => {
    const erwartet = { issuer: SERVER, clientId: 'de.mandari.app', nonce: 'nonce-dieser-anmeldung', dauerS: 30, maxAlterS: 600 };
    expect(idTokenPruefen(idToken({ aud: ['de.mandari.app', 'andere'] }), erwartet)).toBeNull();
    expect(idTokenPruefen(idToken({ aud: ['de.mandari.app', 'andere'], azp: 'de.mandari.app' }), erwartet)?.sub).toBe(
      'person-1',
    );
    expect(idTokenPruefen('kein.token', erwartet)).toBeNull();
  });
});
