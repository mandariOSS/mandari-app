/**
 * Tabs: auf Telefonen und iPad die nativen Tabs des Systems (iPadOS zeigt sie als Seitenleiste),
 * auf Android-Tablets die eigene Leiste mit Navigationsschiene (siehe app-tabs-adaptiv.tsx).
 */
import * as Device from 'expo-device';
import { NativeTabs } from 'expo-router/native-tabs';
import { Platform } from 'react-native';

import { useTheme } from '@/design/theme';
import { schrift } from '@/design/tokens';

import { AppTabsAdaptiv } from './app-tabs-adaptiv';
import { TABS } from './tabs';

const androidTablet = Platform.OS === 'android' && Device.deviceType === Device.DeviceType.TABLET;

export function AppTabs() {
  const { f } = useTheme();
  if (androidTablet) return <AppTabsAdaptiv />;
  return (
    <NativeTabs
      tintColor={f.akzent}
      labelStyle={{ fontFamily: schrift.mittel }}
      // Android: alle fünf Ziele beschriftet (Material 3), Markierung und Fläche aus den eigenen Farben statt der
      // violetten Systemvorgabe. iOS behält Liquid Glass und setzt keine eigene Fläche.
      labelVisibilityMode="labeled"
      indicatorColor={f.akzentFlaeche}
      rippleColor={f.gedrueckt}
      backgroundColor={Platform.OS === 'android' ? f.gruppe : undefined}
    >
      {TABS.map((t) => (
        <NativeTabs.Trigger key={t.name} name={t.name} role={t.name === '(suche)' ? 'search' : undefined}>
          <NativeTabs.Trigger.Label>{t.titel}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={t.sf} drawable={t.drawable} />
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
