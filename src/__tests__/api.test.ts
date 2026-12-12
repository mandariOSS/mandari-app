/// <reference types="node" />
import { ApiFehler, abrufen } from '@/api/http';
import { serverNormalisieren, uuidAus } from '@/api/oparl';
import { idTokenLesen } from '@/auth/tokens';
import { sitzungstitel } from '@/sync/kommune';

jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));

function antwort(status: number, body: unknown, headers: Record<string, string> = {}) {
  return {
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

  it('meldet Netzfehler als Art „netz“', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Network request failed'));
    const e = await abrufen('https://offline.example.org/z').catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ApiFehler);
    expect((e as ApiFehler).art).toBe('netz');
  });
});

describe('Anmeldung', () => {
  it('liest Name und E-Mail aus dem ID-Token, auch mit Umlauten', () => {
    const teil = Buffer.from(JSON.stringify({ sub: 'p1', name: 'Jörg Müller', email: 'j@example.org', nonce: 'n' })).toString('base64url');
    expect(idTokenLesen(`kopf.${teil}.sig`)).toEqual({ sub: 'p1', name: 'Jörg Müller', email: 'j@example.org', nonce: 'n' });
    expect(idTokenLesen('kaputt')).toBeNull();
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
