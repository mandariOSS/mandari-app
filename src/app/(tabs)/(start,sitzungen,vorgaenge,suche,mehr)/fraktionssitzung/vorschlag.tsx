import { useLocalSearchParams } from 'expo-router';

import { VorschlagFormular } from '@/screens/vorschlag';

export default function Vorschlag() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <VorschlagFormular sitzung={id} />;
}
