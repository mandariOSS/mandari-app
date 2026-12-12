import { Stack, useLocalSearchParams } from 'expo-router';

import { AntragInhalt } from '@/screens/work';

export default function Ansicht() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <>
      <Stack.Screen options={{ title: 'Antrag' }} />
      <AntragInhalt id={id} />
    </>
  );
}
