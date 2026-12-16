/// <reference types="node" />
import { ApiFehler, abrufen } from '@/api/http';
import { appBekannt, serverNormalisieren, uuidAus } from '@/api/oparl';
import { idTokenPruefen } from '@/auth/pruefung';
import { sitzungstitel } from '@/sync/kommune';

jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));

function antwort(status: number, body: unknown, headers: Record<string, string> = {}, url = '') {
  return {
    url,
    status,
    ok: status >= 200 && status < 300,
    headers: new Headers({ 'Content-Type': 'application/json', ...headers }),
    json: async () => body,
  } as Response;
}

describe('Schnittstelle', () => {
  afterEach(() => jest.restoreAllMocks());

  it('normalisiert Serveradressen', () => {
    expect(serverNormalisieren('mandari.example.org/')).toBe('https://mandari.example.org');
    expect(serverNormalisieren(' https://mandari.de ')).toBe('https://mandari.de');
    expect(serverNormalisieren('http://mandari.example.org')).toBe('https://mandari.example.org');
  });

  it('liest die UUID aus OParl-Adressen', () => {
    expect(uuidAus('https://oparl.mandari.de/oparl/v1/meeting/4062df6a-ec76-54af-8f37-14b55052a530')).toBe('4062df6a-ec76-54af-8f37-14b55052a530');
  });

  it('wiederholt nach 429 mit Retry-After', async () => {
    jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
    const f = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(antwort(429, { error: 'zu viele' }, { 'Retry-After': '1' }))
      .mockResolvedValueOnce(antwort(200, { ok: true }));
    const p = abrufen<{ ok: boolean }>('https://oparl.example.org/x');
    await jest.advanceTimersByTimeAsync(3000);
    const r = await p;
    expect(r.daten).toEqual({ ok: true });
    expect(f).toHaveBeenCalledTimes(2);
    jest.useRealTimers();
  });

  it('macht aus Problem+JSON einen ApiFehler', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(antwort(403, { title: 'Keine Berechtigung', detail: 'Recht fehlt', status: 403 }));
    await expect(abrufen('https://mandari.example.org/api/y')).rejects.toMatchObject({ status: 403, art: 'rechte', message: 'Keine Berechtigung' });
  });

  it('nimmt Antworten mit Zugangsdaten nur vom angefragten Ursprung an', async () => {
    const f = jest.spyOn(globalThis, 'fetch');
    f.mockResolvedValueOnce(antwort(200, { ok: true }, {}, 'https://anderswo.example.org/api/y'));
    await expect(abrufen('https://mandari.example.org/api/y', { token: 't' })).rejects.toMatchObject({ art: 'sonst' });
    // Ohne Adresse lässt sich der Ursprung nicht prüfen: ebenso abgelehnt
    f.mockResolvedValueOnce(antwort(200, { ok: true }));
    await expect(abrufen('https://mandari.example.org/api/y', { token: 't' })).rejects.toMatchObject({ art: 'sonst' });
    f.mockResolvedValueOnce(antwort(200, { ok: true }, {}, 'https://mandari.example.org:443/api/y'));
    await expect(abrufen('https://mandari.example.org/api/y', { token: 't' })).resolves.toMatchObject({ daten: { ok: true } });
    // Öffentliche Daten ohne Zugangsdaten dürfen weitergeleitet sein
    f.mockResolvedValueOnce(antwort(200, { ok: true }, {}, 'https://ris.example.org/oparl'));
    await expect(abrufen('https://oparl.example.org/oparl')).resolves.toMatchObject({ daten: { ok: true } });
  });

  it('meldet Netzfehler als Art „netz“', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Network request failed'));
    const e = await abrufen('https://offline.example.org/z').catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ApiFehler);
    expect((e as ApiFehler).art).toBe('netz');
  });
});

describe('Anmeldung', () => {
  afterEach(() => jest.restoreAllMocks());

  it('erkennt am Token-Endpunkt, ob der Server die App kennt', async () => {
    const f = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(antwort(401, { error: 'invalid_client' }, {}, 'https://neu.example.org/oauth/token/'))
      .mockResolvedValueOnce(antwort(400, { error: 'invalid_grant' }, {}, 'https://fertig.example.org/oauth/token/'));
    await expect(appBekannt('https://neu.example.org/oauth/token/')).resolves.toBe(false);
    await expect(appBekannt('https://fertig.example.org/oauth/token/')).resolves.toBe(true);
    const anfrage = f.mock.calls[0]?.[1] as RequestInit;
    expect(anfrage.method).toBe('POST');
    expect(String(anfrage.body)).toContain('client_id=de.mandari.app');
  });

  it('lässt die Anmeldung ohne Netz offen', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Network request failed'));
    await expect(appBekannt('https://offline.example.org/oauth/token/')).resolves.toBe(true);
  });

  it('liest Name und E-Mail aus dem ID-Token, auch mit Umlauten', () => {
    const jetzt = Math.floor(Date.now() / 1000);
    const daten = { iss: 'https://m.example.org', aud: 'app', exp: jetzt + 60, iat: jetzt, auth_time: jetzt - 5, nonce: 'n' };
    const teil = Buffer.from(JSON.stringify({ ...daten, sub: 'p1', name: 'Jörg Müller', email: 'j@example.org' })).toString('base64url');
    const erwartet = { issuer: 'https://m.example.org', clientId: 'app', nonce: 'n', dauerS: 30, maxAlterS: 600 };
    expect(idTokenPruefen(`kopf.${teil}.sig`, erwartet)).toEqual({ sub: 'p1', name: 'Jörg Müller', email: 'j@example.org' });
    expect(idTokenPruefen('kaputt', erwartet)).toBeNull();
  });
});

describe('Abgleich', () => {
  it('benennt Sitzungen nach ihrem Gremium', () => {
    const g = new Map([['o1', 'Rat der Stadt']]);
    expect(sitzungstitel({ name: 'Sitzung', organization: ['o1'] }, g)).toBe('Rat der Stadt');
    expect(sitzungstitel({ name: 'Sitzung', organization: [] }, g)).toBe('Sitzung');
    expect(sitzungstitel({ name: 'Sondersitzung', organization: ['unbekannt'] }, g)).toBe('Sondersitzung');
  });
});
