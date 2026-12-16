/// <reference types="node" />
/**
 * Angemeldet bleiben: Token-Ketten gegen einen nachgestellten Token-Endpunkt wie bei mandari (Refresh-Tokens rotieren,
 * ein schon benutztes beendet die ganze Kette, Fehler nach RFC 6749).
 */
import type * as TokensModul from '@/auth/tokens';

const mockSpeicher = new Map<string, string>();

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

type Server = {
  gueltig: Set<string>;
  verbraucht: Set<string>;
  nr: number;
  aufrufe: number;
  widerrufen: string[];
  /** Antwort vorgeben statt zu rotieren */
  stoerung: (() => Response | Promise<Response>) | null;
};

function json(status: number, body: unknown): Response {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: new Headers({ 'Content-Type': 'application/json' }),
    json: async () => body,
  } as Response;
}

function html(status: number): Response {
  return { status, ok: false, headers: new Headers({ 'Content-Type': 'text/html' }), json: async () => null } as Response;
}

let server: Server;
let host = 0;
let endpunkt = '';

function serverStarten(): void {
  server = { gueltig: new Set(['r1']), verbraucht: new Set(), nr: 1, aufrufe: 0, widerrufen: [], stoerung: null };
  host += 1;
  endpunkt = `https://t${host}.example.org`;
  jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (url, init) => Object.assign(await antworten(String(url), init), { url: String(url) }));
}

async function antworten(url: string, init?: RequestInit): Promise<Response> {
  const form = new URLSearchParams(String(init?.body ?? ''));
  if (url.endsWith('/revoke')) {
    server.widerrufen.push(form.get('token') ?? '');
    return json(200, {});
  }
  server.aufrufe += 1;
  if (server.stoerung) return server.stoerung();
  const rt = form.get('refresh_token') ?? '';
  if (!server.gueltig.has(rt)) {
    // Schon benutzt: Die ganze Kette endet (REFRESH_TOKEN_REUSE_PROTECTION)
    if (server.verbraucht.has(rt)) server.gueltig.clear();
    return json(400, { error: 'invalid_grant', error_description: 'Invalid grant' });
  }
  server.gueltig.delete(rt);
  server.verbraucht.add(rt);
  server.nr += 1;
  server.gueltig.add(`r${server.nr}`);
  return json(200, { access_token: `a${server.nr}`, token_type: 'Bearer', expires_in: 900, refresh_token: `r${server.nr}` });
}

/** Frisch geladene Module, wie nach einem Neustart der App; der Speicher bleibt. */
function appStarten(): typeof TokensModul {
  let modul: typeof TokensModul | undefined;
  jest.isolateModules(() => {
    modul = jest.requireActual<typeof TokensModul>('@/auth/tokens');
  });
  return modul!;
}

function ketteAblegen(refresh: string, ablauf: number): void {
  mockSpeicher.set(
    'kette.lesen',
    JSON.stringify({
      server: endpunkt,
      tokenEndpunkt: `${endpunkt}/token`,
      widerrufEndpunkt: `${endpunkt}/revoke`,
      access: 'a1',
      refresh,
      ablauf,
      scope: 'openid',
      angemeldetAm: Date.now(),
      person: null,
    }),
  );
}

function gespeichertesRefresh(): string | null {
  const roh = mockSpeicher.get('kette.lesen');
  return roh ? (JSON.parse(roh) as { refresh: string }).refresh : null;
}

const MINUTE = 60_000;

describe('Angemeldet bleiben', () => {
  let jetzt: number;

  beforeEach(() => {
    mockSpeicher.clear();
    serverStarten();
    jetzt = Date.now();
    jest.spyOn(Date, 'now').mockImplementation(() => jetzt);
  });

  afterEach(() => jest.restoreAllMocks());

  it('erneuert bei vielen gleichzeitigen Abrufen nur einmal', async () => {
    ketteAblegen('r1', jetzt - 1);
    const t = appStarten();
    const tokens = await Promise.all([1, 2, 3, 4, 5].map(() => t.zugriff('lesen')));
    expect(tokens).toEqual(['a2', 'a2', 'a2', 'a2', 'a2']);
    expect(server.aufrufe).toBe(1);
    expect(gespeichertesRefresh()).toBe('r2');
  });

  it('bleibt über Neustarts und Hintergrundabgleiche hinweg angemeldet', async () => {
    ketteAblegen('r1', jetzt + 15 * MINUTE);
    let t = appStarten();
    await expect(t.zugriff('lesen')).resolves.toBe('a1');
    for (const erwartet of ['a2', 'a3', 'a4']) {
      jetzt += 20 * MINUTE; // App zu, Access-Token abgelaufen
      // Abgleich im Hintergrund und Oberfläche greifen gleichzeitig zu
      await expect(Promise.all([t.zugriff('lesen'), t.ketteLesen('lesen').then(() => t.zugriff('lesen'))])).resolves.toEqual([
        erwartet,
        erwartet,
      ]);
      t = appStarten();
    }
    expect(server.aufrufe).toBe(3);
    expect(server.gueltig).toEqual(new Set(['r4']));
    expect(gespeichertesRefresh()).toBe('r4');
  });

  it('behält die Kette bei Netz- und Serverfehlern und versucht es beim nächsten Abruf erneut', async () => {
    ketteAblegen('r1', jetzt - 1);
    const t = appStarten();

    server.stoerung = () => Promise.reject(new TypeError('Network request failed'));
    await expect(t.zugriff('lesen')).rejects.toMatchObject({ art: 'netz' });

    // Ein Serverfehler wird nicht wiederholt: Hätte der Server schon rotiert, wäre das Token sonst verbraucht
    server.stoerung = () => json(502, {});
    await expect(t.zugriff('lesen')).rejects.toMatchObject({ status: 502 });

    server.stoerung = () => html(400);
    await expect(t.zugriff('lesen')).rejects.toMatchObject({ status: 400 });

    // Auch nach 429 nicht von selbst wiederholen
    server.stoerung = () => json(429, { error: 'zu viele' });
    await expect(t.zugriff('lesen')).rejects.toMatchObject({ status: 429 });

    expect(server.aufrufe).toBe(4);
    expect(gespeichertesRefresh()).toBe('r1');

    server.stoerung = null;
    await expect(t.zugriff('lesen')).resolves.toBe('a2');
  });

  it('meldet ab, wenn der Server die Kette beendet', async () => {
    ketteAblegen('r1', jetzt - 1);
    server.gueltig.clear();
    const t = appStarten();
    const gemeldet = jest.fn();
    t.aufAnmeldung(gemeldet);
    await expect(t.zugriff('lesen')).resolves.toBeNull();
    expect(mockSpeicher.has('kette.lesen')).toBe(false);
    expect(gemeldet).toHaveBeenCalled();
  });

  it('nimmt eine neue Anmeldung, wenn der Server die alte Kette währenddessen ablehnt', async () => {
    ketteAblegen('r1', jetzt - 1);
    const t = appStarten();
    let angefragt: () => void = () => undefined;
    const angefragtP = new Promise<void>((r) => {
      angefragt = r;
    });
    let freigeben: (r: Response) => void = () => undefined;
    server.stoerung = () => {
      angefragt();
      return new Promise<Response>((r) => {
        freigeben = r;
      });
    };
    const laufend = t.zugriff('lesen');
    await angefragtP;
    await t.ketteAnlegen(
      'lesen',
      { access_token: 'neu', token_type: 'Bearer', expires_in: 900, refresh_token: 'rn' },
      { server: endpunkt, tokenEndpunkt: `${endpunkt}/token`, widerrufEndpunkt: null },
      null,
    );
    freigeben(json(400, { error: 'invalid_grant' }));
    await expect(laufend).resolves.toBe('neu');
    expect(gespeichertesRefresh()).toBe('rn');
  });

  it('bleibt abgemeldet, wenn während einer Erneuerung abgemeldet wird', async () => {
    ketteAblegen('r1', jetzt - 1);
    const t = appStarten();
    const laufend = t.zugriff('lesen');
    await t.abmelden('lesen');
    await expect(laufend).resolves.toBe('a2');
    // Widerrufen wird das neueste Refresh-Token, nicht das schon rotierte
    expect(server.widerrufen).toEqual(['r2']);
    expect(mockSpeicher.has('kette.lesen')).toBe(false);
    await expect(t.zugriff('lesen')).resolves.toBeNull();
  });
});
