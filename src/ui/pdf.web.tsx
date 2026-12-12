import { View } from 'react-native';

import { abstand } from '@/design/tokens';

import { Button } from './button';
import { T } from './text';

/** Im Browser öffnet die Unterlage im eigenen Tab (die Server erlauben keine Einbettung). */
export function PdfAnsicht({ pfad }: { pfad: string; onSeite?: (seite: number, gesamt: number) => void }) {
  return (
    <View style={{ padding: abstand[4], gap: abstand[3], alignItems: 'flex-start' }}>
      <T rolle="text" farbe="sekundaer">
        In den Apps für iOS und Android liest du Unterlagen direkt hier, auch offline.
      </T>
      <Button variante="haupt" titel="Unterlage öffnen" onPress={() => globalThis.open?.(pfad, '_blank', 'noopener')} />
    </View>
  );
}
