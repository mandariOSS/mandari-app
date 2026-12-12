import { Stack } from 'expo-router';

import { AufgabenInhalt } from '@/screens/work';

export default function Aufgaben() {
  return (
    <>
      <Stack.Screen options={{ title: 'Aufgaben' }} />
      <AufgabenInhalt />
    </>
  );
}
