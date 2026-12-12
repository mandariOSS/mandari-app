import { groesse, kurz, relativ, seiten, tagKurz, vorZeit } from '@/lib/format';

describe('Formatierung', () => {
  it('kurzes Datum auf Deutsch', () => {
    expect(kurz('2026-12-03')).toBe('03.12.2026');
    expect(kurz(null)).toBe('');
  });

  it('relative Tage', () => {
    const heute = new Date();
    const morgen = new Date(heute.getTime() + 86_400_000);
    expect(relativ(heute)).toBe('heute');
    expect(relativ(morgen)).toBe('morgen');
  });

  it('Größen und Seiten', () => {
    expect(groesse(180_578)).toBe('176 KB');
    expect(groesse(3 * 1024 * 1024)).toBe('3 MB');
    expect(seiten(1)).toBe('1 Seite');
    expect(seiten(26)).toBe('26 Seiten');
    expect(seiten(null)).toBe('');
  });

  it('Tag kurz ohne Umbruch, Jahr nur bei anderem Jahr', () => {
    const jahr = new Date().getFullYear();
    const diesJahr = tagKurz(new Date(jahr, 11, 9));
    expect(diesJahr).not.toMatch(/ /);
    expect(diesJahr).toBe('9.\u00a0Dez.');
    expect(tagKurz(new Date(jahr - 1, 0, 5))).toContain(String(jahr - 1));
  });

  it('Stand', () => {
    expect(vorZeit(null)).toBe('noch nie');
    expect(vorZeit(new Date().toISOString())).toBe('gerade eben');
  });
});
