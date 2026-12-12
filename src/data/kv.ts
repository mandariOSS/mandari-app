import type { Faehigkeiten } from '@/api/oparl';

import { useAbfrage } from './abfrage';
import { kvLesen } from './db';

/** Ein Wert aus der Schlüssel-Wert-Ablage, aktualisiert sich bei Änderungen. */
export function useKv(schluessel: string): string | null | undefined {
  return useAbfrage(() => kvLesen(schluessel), ['kv'], [schluessel]).daten;
}

export function useFaehigkeiten(): Faehigkeiten | null | undefined {
  const roh = useKv('faehigkeiten');
  if (roh === undefined) return undefined;
  return roh ? (JSON.parse(roh) as Faehigkeiten) : null;
}
