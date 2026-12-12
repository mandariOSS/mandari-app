import { ApiFehler } from '@/api/http';
import { ftsAusdruck } from '@/data/repo';
import { vorlagenart } from '@/lib/format';
import { fehlerFolge } from '@/sync/ausgang';

jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => '00000000-0000-4000-8000-000000000000' }));

describe('Suche', () => {
  it('macht aus jedem Wort eine Phrase mit Präfix', () => {
    expect(ftsAusdruck('haus halt')).toBe('"haus"* "halt"*');
  });

  it('schützt vor der Syntax von FTS5', () => {
    expect(ftsAusdruck('A-1234/2026 NOT (Rat)')).toBe('"A-1234/2026"* "NOT"* "(Rat)"*');
    expect(ftsAusdruck('Ausschuss: "Umwelt"')).toBe('"Ausschuss:"* "Umwelt"*');
  });

  it('liefert nichts, wenn nur Anführungszeichen und Leerraum übrig sind', () => {
    expect(ftsAusdruck('"" "')).toBeNull();
    expect(ftsAusdruck('   ')).toBeNull();
  });
});

describe('Ausgang', () => {
  const fehler = (status: number, art?: ConstructorParameters<typeof ApiFehler>[3]) => new ApiFehler(status, 'x', undefined, art);

  it('behält Befehle ohne Netz und bei Drosselung', () => {
    expect(fehlerFolge(fehler(0, 'netz'))).toBe('spaeter');
    expect(fehlerFolge(fehler(0, 'zeit'))).toBe('spaeter');
    expect(fehlerFolge(fehler(429, 'drossel'))).toBe('spaeter');
    expect(fehlerFolge(fehler(408, 'sonst'))).toBe('spaeter');
  });

  it('wartet nach abgelaufener Anmeldung', () => {
    expect(fehlerFolge(fehler(401, 'anmeldung'))).toBe('anmelden');
  });

  it('gibt bei endgültiger Ablehnung auf', () => {
    expect(fehlerFolge(fehler(403, 'rechte'))).toBe('abgelehnt');
    expect(fehlerFolge(fehler(404, 'fehlt'))).toBe('abgelehnt');
    expect(fehlerFolge(fehler(409, 'konflikt'))).toBe('abgelehnt');
    expect(fehlerFolge(fehler(422, 'sonst'))).toBe('abgelehnt');
  });

  it('versucht es bei Serverfehlern und Unbekanntem erneut', () => {
    expect(fehlerFolge(fehler(503, 'server'))).toBe('fehler');
    expect(fehlerFolge(new Error('kaputt'))).toBe('fehler');
  });
});

describe('Vorlagenart', () => {
  it('nennt die Rubrik „Vorlagen“ in der Einzahl', () => {
    expect(vorlagenart('Vorlagen')).toBe('Vorlage');
    expect(vorlagenart('Antrag an den Rat')).toBe('Antrag an den Rat');
    expect(vorlagenart(null)).toBeNull();
    expect(vorlagenart('')).toBeNull();
  });
});
