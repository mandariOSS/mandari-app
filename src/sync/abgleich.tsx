/**
 * Taktgeber des Abgleichs: beim Start, beim Zurückkehren in die App (nach 15 Minuten), sobald wieder Netz da ist
 * und auf Wunsch (Ziehen zum Aktualisieren). Es läuft nie mehr als ein Abgleich.
 */
import { useNetworkState } from 'expo-network';
import { createContext, type ReactNode, use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { kvLesen } from '@/data/db';
import { ABGLEICH } from '@/konfig';

import { allesAbgleichen } from './alles';
import { ausgangSenden } from './ausgang';
import { hintergrundAnmelden } from './hintergrund';

type Zustand = {
  laeuft: boolean;
  text: string | null;
  fehler: string[];
  online: boolean;
  abgleichen: () => Promise<void>;
};

const Ctx = createContext<Zustand | null>(null);

export function AbgleichProvider({ children, aktiv }: { children: ReactNode; aktiv: boolean }) {
  const netz = useNetworkState();
  const online = netz.isInternetReachable !== false && netz.isConnected !== false;
  const [laeuft, setLaeuft] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string[]>([]);
  const lauf = useRef<Promise<void> | null>(null);
  const warOnline = useRef(online);

  const abgleichen = useCallback(async () => {
    if (lauf.current) return lauf.current;
    setLaeuft(true);
    setText(null);
    const p = allesAbgleichen((t) => setText(t))
      .then((r) => setFehler(r.fehler))
      .catch((e: unknown) => setFehler([e instanceof Error ? e.message : String(e)]))
      .finally(() => {
        setLaeuft(false);
        setText(null);
        lauf.current = null;
      });
    lauf.current = p;
    return p;
  }, []);

  const wennFaellig = useCallback(async () => {
    const zuletzt = await kvLesen('abgleich.zuletzt');
    const alter = zuletzt ? Date.now() - new Date(zuletzt).getTime() : Number.POSITIVE_INFINITY;
    if (alter > ABGLEICH.mindestabstandMin * 60_000) await abgleichen();
    else await ausgangSenden().catch(() => undefined);
  }, [abgleichen]);

  useEffect(() => {
    if (!aktiv) return;
    void wennFaellig();
    void hintergrundAnmelden();
    const ab = AppState.addEventListener('change', (s) => {
      if (s === 'active') void wennFaellig();
    });
    return () => ab.remove();
  }, [aktiv, wennFaellig]);

  useEffect(() => {
    if (aktiv && online && !warOnline.current) void abgleichen();
    warOnline.current = online;
  }, [aktiv, online, abgleichen]);

  const wert = useMemo(() => ({ laeuft, text, fehler, online, abgleichen }), [laeuft, text, fehler, online, abgleichen]);
  return <Ctx value={wert}>{children}</Ctx>;
}

export function useAbgleich(): Zustand {
  const z = use(Ctx);
  if (!z) throw new Error('useAbgleich außerhalb von AbgleichProvider');
  return z;
}
