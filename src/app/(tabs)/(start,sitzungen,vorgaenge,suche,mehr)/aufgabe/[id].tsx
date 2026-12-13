import { Stack, useLocalSearchParams } from 'expo-router';

import { AufgabeInhalt } from '@/screens/aufgabe';

export default function Ansicht() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <>
      <Stack.Screen options={{ title: 'Aufgabe' }} />
      <AufgabeInhalt id={id} />
    </>
  );
}
