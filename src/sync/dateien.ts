/**
 * Unterlagen (PDF) offline: Laden in das Dokumentenverzeichnis der App, Prüfen gegen die SHA-256-Summe aus OParl
 * (`mandari:sha256`), Löschen einzeln oder alle. Nur Dateien von der eigenen Installation.
 */
import { Directory, File, Paths } from 'expo-file-system';

import { alle, ausfuehren, eins, melden } from '@/data/db';

export type DateiZeile = {
  id: string;
  name: string | null;
  file_name: string | null;
  mime: string | null;
  size: number | null;
  date: string | null;
  access_url: string | null;
  download_url: string | null;
  sha256: string | null;
  page_count: number | null;
  local_path: string | null;
  downloaded_at: string | null;
};

function ordner(): Directory {
  const d = new Directory(Paths.document, 'unterlagen');
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
}

const laufend = new Map<string, Promise<string>>();

export function dateiVorhanden(z: Pick<DateiZeile, 'local_path'>): boolean {
  if (!z.local_path) return false;
  try {
    return new File(z.local_path).exists;
  } catch {
    return false;
  }
}

/** Lädt die Datei (falls nötig) und gibt die lokale Adresse zurück. */
export function dateiLaden(id: string): Promise<string> {
  const offen = laufend.get(id);
  if (offen) return offen;
  const lauf = laden(id).finally(() => laufend.delete(id));
  laufend.set(id, lauf);
  return lauf;
}

async function laden(id: string): Promise<string> {
  const z = await eins<DateiZeile>('SELECT * FROM file WHERE id = ?', id);
  if (!z) throw new Error('Unbekannte Datei.');
  if (z.local_path && dateiVorhanden(z)) return z.local_path;
  const url = z.download_url ?? z.access_url;
  if (!url) throw new Error('Für diese Unterlage gibt es keine Datei.');
  const ziel = new File(ordner(), `${id.split('/').pop()}.pdf`);
  const datei = await File.downloadFileAsync(url, ziel, { idempotent: true });
  if (z.sha256) {
    const summe = await datei.digest('SHA-256');
    if (summe.toLowerCase() !== z.sha256.toLowerCase()) {
      datei.delete();
      throw new Error('Die Datei ist unvollständig oder verändert angekommen. Bitte erneut laden.');
    }
  }
  await ausfuehren('UPDATE file SET local_path = ?, downloaded_at = ? WHERE id = ?', datei.uri, new Date().toISOString(), id);
  melden('file');
  return datei.uri;
}

export async function dateiLoeschen(id: string): Promise<void> {
  const z = await eins<DateiZeile>('SELECT * FROM file WHERE id = ?', id);
  if (z?.local_path) {
    try {
      const f = new File(z.local_path);
      if (f.exists) f.delete();
    } catch {
      // schon weg
    }
  }
  await ausfuehren('UPDATE file SET local_path = NULL, downloaded_at = NULL WHERE id = ?', id);
  melden('file');
}

export async function alleDateienLoeschen(): Promise<void> {
  const d = new Directory(Paths.document, 'unterlagen');
  if (d.exists) d.delete();
  await ausfuehren('UPDATE file SET local_path = NULL, downloaded_at = NULL');
  await ausfuehren('UPDATE meeting SET offline = 0 WHERE offline = 1');
  melden('file');
  melden('meeting');
}

export async function speicherBelegt(): Promise<{ dateien: number; bytes: number }> {
  const z = await alle<{ n: number; b: number | null }>('SELECT COUNT(*) AS n, SUM(size) AS b FROM file WHERE local_path IS NOT NULL');
  return { dateien: z[0]?.n ?? 0, bytes: z[0]?.b ?? 0 };
}

export function freierSpeicher(): number | null {
  try {
    return Paths.availableDiskSpace;
  } catch {
    return null;
  }
}

/** Alle Unterlagen einer Sitzung: Einladung, Anlagen, Vorlagen der Beratungen und der Tagesordnungspunkte. */
async function dateienDerSitzung(meeting: string): Promise<string[]> {
  const z = await alle<{ id: string }>(
    `SELECT DISTINCT f.id FROM file f JOIN file_link l ON l.file = f.id
     WHERE l.owner = ?
        OR l.owner IN (SELECT id FROM agenda_item WHERE meeting = ?)
        OR l.owner IN (SELECT c.paper FROM consultation c WHERE c.meeting = ?)
        OR l.owner IN (SELECT c.paper FROM consultation c JOIN agenda_item a ON a.consultation = c.id WHERE a.meeting = ?)`,
    meeting,
    meeting,
    meeting,
    meeting,
  );
  return z.map((d) => d.id);
}

/** Alle Unterlagen einer Sitzung für unterwegs laden. */
export async function sitzungOffline(meeting: string, fortschritt?: (fertig: number, gesamt: number) => void): Promise<{ fehler: number }> {
  const dateien = await dateienDerSitzung(meeting);
  let fehler = 0;
  for (const [i, id] of dateien.entries()) {
    try {
      await dateiLaden(id);
    } catch {
      fehler += 1;
    }
    fortschritt?.(i + 1, dateien.length);
  }
  await ausfuehren('UPDATE meeting SET offline = 1 WHERE id = ?', meeting);
  melden('meeting');
  return { fehler };
}

/** Offline-Kopie einer Sitzung entfernen. Unterlagen, die eine andere offline gespeicherte Sitzung braucht, bleiben. */
export async function sitzungNichtMehrOffline(meeting: string): Promise<void> {
  const andere = await alle<{ id: string }>('SELECT id FROM meeting WHERE offline = 1 AND id != ?', meeting);
  const behalten = new Set<string>();
  for (const m of andere) for (const id of await dateienDerSitzung(m.id)) behalten.add(id);
  for (const id of await dateienDerSitzung(meeting)) if (!behalten.has(id)) await dateiLoeschen(id);
  await ausfuehren('UPDATE meeting SET offline = 0 WHERE id = ?', meeting);
  melden('meeting');
}
