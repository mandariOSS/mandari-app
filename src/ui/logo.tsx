import { Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/design/theme';
import { schrift } from '@/design/tokens';

// Pfade der Marke „m.“ aus static/brand/favicon.svg (Inter Bold, Punkt separat).
const M =
  'M128.0 0V-1118H406.0L421.0 -840H399.0Q425.0 -943 475.5 -1008.0Q526.0 -1073 594.0 -1104.0Q662.0 -1135 737.0 -1135Q858.0 -1135 932.0 -1058.5Q1006.0 -982 1041.0 -822H1006.0Q1031.0 -929 1087.5 -998.5Q1144.0 -1068 1221.5 -1101.5Q1299.0 -1135 1384.0 -1135Q1487.0 -1135 1567.5 -1090.0Q1648.0 -1045 1694.5 -960.5Q1741.0 -876 1741.0 -754V0H1441.0V-697Q1441.0 -792 1389.5 -838.0Q1338.0 -884 1263.0 -884Q1207.0 -884 1165.5 -859.5Q1124.0 -835 1101.5 -791.0Q1079.0 -747 1079.0 -688V0H789.0V-705Q789.0 -787 740.5 -835.5Q692.0 -884 615.0 -884Q562.0 -884 519.5 -860.0Q477.0 -836 452.5 -789.5Q428.0 -743 428.0 -676V0Z';
const PUNKT =
  'M2159.8 19Q2086.8 19 2036.8 -30.5Q1986.8 -80 1986.8 -153Q1986.8 -226 2036.8 -275.0Q2086.8 -324 2159.8 -324Q2232.8 -324 2282.8 -275.0Q2332.8 -226 2332.8 -153Q2332.8 -80 2282.8 -30.5Q2232.8 19 2159.8 19Z';

/**
 * mandari-Marke. Mit Name wie auf der Website: „mandari“ fett in Textfarbe, der Punkt in Indigo.
 * Ohne Name das Zeichen „m.“ aus den Originalpfaden (Sperrbildschirm, schmale Navigation).
 */
export function Logo({ groesse = 28, mitName = false }: { groesse?: number; mitName?: boolean }) {
  const { schema, f } = useTheme();
  const indigo = schema === 'dunkel' ? '#a5b4fc' : '#4f46e5';
  const punkt = schema === 'dunkel' ? '#c7d2fe' : '#818cf8';
  if (mitName) {
    return (
      <Text
        accessibilityRole="header"
        accessibilityLabel="mandari"
        style={{ fontFamily: schrift.fett, fontSize: groesse * 0.8, lineHeight: groesse, letterSpacing: -0.4, color: f.text }}
        maxFontSizeMultiplier={1.4}
      >
        mandari<Text style={{ color: indigo }}>.</Text>
      </Text>
    );
  }
  // Seitenverhältnis der Marke: 2205 × 1154
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="mandari">
      <Svg width={(groesse * 2205) / 1154} height={groesse} viewBox="128 -1135 2205 1154">
        <Path d={M} fill={indigo} />
        <Path d={PUNKT} fill={punkt} />
      </Svg>
    </View>
  );
}
