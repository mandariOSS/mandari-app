import { useEffect, useState } from 'react';

/** Aktuelle Zeit für Vergleiche beim Darstellen (überfällig, kommend); aktualisiert sich jede Minute. */
export function useJetzt(intervallMs = 60_000): number {
  const [jetzt, setJetzt] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setJetzt(Date.now()), intervallMs);
    return () => clearInterval(t);
  }, [intervallMs]);
  return jetzt;
}
