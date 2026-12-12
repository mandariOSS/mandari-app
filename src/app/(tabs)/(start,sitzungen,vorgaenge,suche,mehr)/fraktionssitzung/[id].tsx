import { Stack, useLocalSearchParams } from 'expo-router';

import { FraktionssitzungInhalt } from '@/screens/work';

export default function Ansicht() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <>
      <Stack.Screen options={{ title: 'Fraktionssitzung' }} />
      <FraktionssitzungInhalt id={id} />
    </>
  );
}
