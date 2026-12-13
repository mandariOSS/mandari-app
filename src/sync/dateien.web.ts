/** Im Browser öffnet die App Unterlagen direkt beim Server; offline gibt es sie nur in den Apps. */
import { alle, eins } from '@/data/db';

import type { DateiZeile } from './dateien';

export type { DateiZeile };

export const dateiVorhanden = (_z: Pick<DateiZeile, 'local_path'>) => false;

export async function dateiLaden(id: string): Promise<string> {
  const z = await eins<DateiZeile>('SELECT * FROM file WHERE id = ?', id);
  const url = z?.access_url ?? z?.download_url;
  if (!url) throw new Error('Für diese Unterlage gibt es keine Datei.');
  return url;
}

export async function dateiLoeschen(_id: string): Promise<void> {}
export async function alleDateienLoeschen(): Promise<void> {}
export async function speicherBelegt() {
  const z = await alle<{ n: number }>('SELECT 0 AS n');
  return { dateien: z[0]?.n ?? 0, bytes: 0 };
}
export const freierSpeicher = () => null;
export async function sitzungOffline(_m: string): Promise<{ fehler: number }> {
  return { fehler: 0 };
}
export async function sitzungNichtMehrOffline(_m: string): Promise<void> {}
