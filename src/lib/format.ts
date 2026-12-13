/** Datum und Zahlen auf Deutsch. Zeiten immer in der Zeitzone des Geräts. */

const tagFormat = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
const kurzFormat = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
const zeitFormat = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });
const monatFormat = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' });

export const zuDatum = (s: string | null | undefined): Date | null => {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
};

export function tag(d: Date): string {
  return tagFormat.format(d);
}

export function kurz(s: string | Date | null | undefined): string {
  const d = s instanceof Date ? s : zuDatum(s);
  return d ? kurzFormat.format(d) : '';
}

/** Uhrzeit; „00:00“ steht in den Ratsinformationssystemen für „ohne Uhrzeit“ und bleibt leer. */
export function uhrzeit(s: string | Date | null | undefined): string {
  const d = s instanceof Date ? s : zuDatum(s);
  if (!d || (d.getHours() === 0 && d.getMinutes() === 0)) return '';
  return `${zeitFormat.format(d)} Uhr`;
}

/** Kurz und ohne Jahr: „heute“, „morgen“, „in 3 Tagen“, sonst „11. Jan.“ */
export function wann(d: Date): string {
  const r = relativ(d);
  return r.includes('.') ? d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' }) : r;
}

/** „12. Nov.“, in einem anderen Jahr „12. Nov. 2025“ */
export function tagKurz(d: Date): string {
  const anderesJahr = d.getFullYear() !== new Date().getFullYear();
  // Geschützte Leerzeichen: „9. Dez.“ bricht nie mitten im Datum um
  return d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short', ...(anderesJahr ? { year: 'numeric' } : {}) }).replace(/ /g, '\u00a0');
}

export function monat(d: Date): string {
  return monatFormat.format(d);
}

export function istHeute(d: Date): boolean {
  const h = new Date();
  return d.getFullYear() === h.getFullYear() && d.getMonth() === h.getMonth() && d.getDate() === h.getDate();
}

/** „heute“, „morgen“, „in 3 Tagen“, sonst das Datum */
export function relativ(d: Date): string {
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const tage = Math.round((start(d) - start(new Date())) / 86_400_000);
  if (tage === 0) return 'heute';
  if (tage === 1) return 'morgen';
  if (tage === -1) return 'gestern';
  if (tage > 1 && tage < 7) return `in ${tage} Tagen`;
  return kurz(d);
}

export function vorZeit(s: string | null | undefined): string {
  const d = zuDatum(s);
  if (!d) return 'noch nie';
  const min = Math.round((Date.now() - d.getTime()) / 60_000);
  if (min < 1) return 'gerade eben';
  if (min < 60) return `vor ${min} Min.`;
  const std = Math.round(min / 60);
  if (std < 24) return `vor ${std} Std.`;
  return `am ${kurz(d)}`;
}

export function groesse(bytes: number | null | undefined): string {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`;
}

export function seiten(n: number | null | undefined): string {
  if (!n) return '';
  return n === 1 ? '1 Seite' : `${n} Seiten`;
}

/** Kalendertag im Format der Schnittstelle (`2026-12-09`), in der Zeitzone des Geräts */
export function isoTag(d: Date): string {
  const z = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

/** Tag in `tage` Tagen ab heute als `2026-12-09` */
export function inTagen(tage: number, ab = new Date()): string {
  const d = new Date(ab);
  d.setDate(d.getDate() + tage);
  return isoTag(d);
}

/** Eingabe „9.12.2026“ (auch „09.12.26“) als `2026-12-09`; ungültige Daten ergeben null. */
export function datumAusEingabe(eingabe: string): string | null {
  const m = /^\s*(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})\s*$/.exec(eingabe);
  if (!m) return null;
  const jahr = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const d = new Date(jahr, Number(m[2]) - 1, Number(m[1]));
  if (d.getFullYear() !== jahr || d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[1])) return null;
  return isoTag(d);
}

/** `2026-12-09` als „09.12.2026“ für Eingabefelder */
export function eingabeAusDatum(iso: string | null | undefined): string {
  const m = iso ? /^(\d{4})-(\d{2})-(\d{2})/.exec(iso) : null;
  return m ? `${m[3]}.${m[2]}.${m[1]}` : '';
}

/** Art einer Vorlage in der Einzahl: Manche Systeme liefern statt der Art ihre Rubrik („Vorlagen“). */
export function vorlagenart(art: string | null | undefined): string | null {
  if (!art) return null;
  return art.trim() === 'Vorlagen' ? 'Vorlage' : art;
}
