import { useLocalSearchParams } from 'expo-router';

import { AufgabeFormular } from '@/screens/aufgabe';

export default function Bearbeiten() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <AufgabeFormular id={id || undefined} />;
}
