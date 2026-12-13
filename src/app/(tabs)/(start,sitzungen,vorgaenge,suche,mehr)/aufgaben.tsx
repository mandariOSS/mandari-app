import { Stack } from 'expo-router';
import { Platform } from 'react-native';

import { useAbfrage } from '@/data/abfrage';
import { workOrganisationen } from '@/data/repo';
import { useTheme } from '@/design/theme';
import { zuNeuerAufgabe } from '@/navigation/wege';
import { darfAufgabenAnlegen } from '@/screens/aufgabe';
import { AufgabenInhalt } from '@/screens/work';
import { SymbolKnopf } from '@/ui/button';
import { Plus } from '@/ui/icons';

export default function Aufgaben() {
  const { f } = useTheme();
  const darf = (useAbfrage(workOrganisationen, ['work_org'], []).daten ?? []).some(darfAufgabenAnlegen);
  return (
    <>
      <Stack.Screen
        options={{
          title: 'Aufgaben',
          headerRight: darf
            ? () => <SymbolKnopf icon={Plus} beschriftung="Neue Aufgabe" farbe={Platform.OS === 'ios' ? f.akzentText : f.text} onPress={zuNeuerAufgabe} />
            : undefined,
        }}
      />
      <AufgabenInhalt />
    </>
  );
}
