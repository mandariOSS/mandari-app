import { Stack, useLocalSearchParams } from 'expo-router';

import { useAbfrage } from '@/data/abfrage';
import { gremiumIdAus } from '@/data/repo';
import { GremiumInhalt } from '@/screens/gremium';
import { Laden, Leer } from '@/ui/bausteine';

export default function Ansicht() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const voll = useAbfrage(() => gremiumIdAus(id), [], [id]);
  return (
    <>
      <Stack.Screen options={{ title: 'Gremium' }} />
      {voll.laedt ? <Laden /> : voll.daten ? <GremiumInhalt id={voll.daten} /> : <Leer titel="Nicht auf diesem Gerät" text="Nach dem nächsten Abgleich ist es vielleicht da." />}
    </>
  );
}
