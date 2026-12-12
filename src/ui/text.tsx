import type { ReactNode } from 'react';
import { Text, type TextProps, type TextStyle } from 'react-native';

import { useTheme } from '@/design/theme';
import { type TypoRolle, typo } from '@/design/tokens';

export type Textfarbe = 'text' | 'sekundaer' | 'leise' | 'akzent' | 'erfolg' | 'fehler' | 'warnung' | 'info' | 'aufAkzent';

type Props = TextProps & {
  rolle?: TypoRolle;
  farbe?: Textfarbe;
  children?: ReactNode;
  /** Überschriften melden sich beim Screenreader als solche */
  ueberschrift?: boolean;
};

export function useTextfarbe(farbe: Textfarbe): string {
  const { f } = useTheme();
  switch (farbe) {
    case 'sekundaer':
      return f.textSekundaer;
    case 'leise':
      return f.textLeise;
    case 'akzent':
      return f.akzentText;
    case 'erfolg':
      return f.erfolg.text;
    case 'fehler':
      return f.fehler.text;
    case 'warnung':
      return f.warnung.text;
    case 'info':
      return f.info.text;
    case 'aufAkzent':
      return f.aufAkzent;
    default:
      return f.text;
  }
}

/** Text in einer typografischen Rolle. Schriftgröße folgt der Systemeinstellung (bis 200 %). */
export function T({ rolle = 'text', farbe = 'text', ueberschrift, style, maxFontSizeMultiplier, ...rest }: Props) {
  const color = useTextfarbe(farbe);
  return (
    <Text
      accessibilityRole={ueberschrift ? 'header' : rest.accessibilityRole}
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? 2}
      style={[typo[rolle] as TextStyle, { color }, style]}
      {...rest}
    />
  );
}
