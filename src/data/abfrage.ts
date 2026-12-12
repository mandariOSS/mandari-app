import { type DependencyList, useEffect, useRef, useState } from 'react';

import { aufAenderung, type Tabelle } from './db';

type Ergebnis<T> = { daten: T | undefined; laedt: boolean; fehler: Error | null };

/**
 * Liest aus der lokalen Datenbank und liest neu, sobald eine der genannten Tabellen gemeldet wird.
 * Während des Neulesens bleiben die bisherigen Daten stehen (kein Flackern).
 */
export function useAbfrage<T>(lesen: () => Promise<T>, tabellen: Tabelle[], deps: DependencyList): Ergebnis<T> {
  const [zustand, setZustand] = useState<Ergebnis<T>>({ daten: undefined, laedt: true, fehler: null });
  const lesenRef = useRef(lesen);
  const tabellenSchluessel = tabellen.join(',');

  // Immer die jüngste Lesefunktion verwenden, ohne bei jeder Darstellung neu zu abonnieren
  useEffect(() => {
    lesenRef.current = lesen;
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: deps kommen vom Aufrufer
  useEffect(() => {
    let aktiv = true;
    let lauf = 0;
    const neu = () => {
      const meinLauf = ++lauf;
      lesenRef
        .current()
        .then((daten) => {
          if (aktiv && meinLauf === lauf) setZustand({ daten, laedt: false, fehler: null });
        })
        .catch((fehler: unknown) => {
          if (aktiv && meinLauf === lauf)
            setZustand((alt) => ({ daten: alt.daten, laedt: false, fehler: fehler instanceof Error ? fehler : new Error(String(fehler)) }));
        });
    };
    neu();
    const beobachtet = new Set(tabellenSchluessel.split(',') as Tabelle[]);
    const ab = aufAenderung((geaendert) => {
      for (const t of geaendert) {
        if (beobachtet.has(t)) {
          neu();
          return;
        }
      }
    });
    return () => {
      aktiv = false;
      ab();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deps kommen vom Aufrufer
  }, [tabellenSchluessel, ...deps]);

  return zustand;
}
