import { Stack, useLocalSearchParams } from 'expo-router';

import { TerminInhalt } from '@/screens/work';

export default function Ansicht() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <>
      <Stack.Screen options={{ title: 'Termin' }} />
      <TerminInhalt id={id} />
    </>
  );
}
