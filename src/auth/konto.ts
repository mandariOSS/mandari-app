import { useEffect, useState } from 'react';

import { aufAnmeldung, type Kette, ketteLesen } from './tokens';

export type Anmeldung = { lesen: Kette | null; schreiben: Kette | null; geladen: boolean };

/** Anmeldestand für Ansichten; aktualisiert sich bei An- und Abmelden und beim Ablauf einer Kette. */
export function useAnmeldung(): Anmeldung {
  const [z, setZ] = useState<Anmeldung>({ lesen: null, schreiben: null, geladen: false });
  useEffect(() => {
    let aktiv = true;
    const laden = async () => {
      const [lesen, schreiben] = await Promise.all([ketteLesen('lesen'), ketteLesen('schreiben')]);
      if (aktiv) setZ({ lesen, schreiben, geladen: true });
    };
    void laden();
    const ab = aufAnmeldung(() => void laden());
    return () => {
      aktiv = false;
      ab();
    };
  }, []);
  return z;
}
