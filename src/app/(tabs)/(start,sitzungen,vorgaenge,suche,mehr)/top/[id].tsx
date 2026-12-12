import { Stack, useLocalSearchParams } from 'expo-router';

import { useAbfrage } from '@/data/abfrage';
import { topIdAus } from '@/data/repo';
import { TopInhalt } from '@/screens/top';
import { Laden, Leer } from '@/ui/bausteine';

export default function Ansicht() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const voll = useAbfrage(() => topIdAus(id), [], [id]);
  return (
    <>
      <Stack.Screen options={{ title: 'Tagesordnungspunkt' }} />
      {voll.laedt ? <Laden /> : voll.daten ? <TopInhalt id={voll.daten} /> : <Leer titel="Nicht auf diesem Gerät" text="Nach dem nächsten Abgleich ist es vielleicht da." />}
    </>
  );
}
