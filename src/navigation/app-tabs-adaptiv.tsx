/**
 * Eigene Tab-Leiste: unten auf schmalen Fenstern, als Schiene links ab 600 dp, als Seitenleiste mit Namen ab
 * 1200 dp. Die Leiste tritt zurück (gedimmte Fläche, kleine Icons); nur der aktive Bereich trägt die Akzentfarbe.
 */
import { TabList, TabSlot, TabTrigger, type TabTriggerSlotProps, Tabs } from 'expo-router/ui';
import type { LucideIcon } from 'lucide-react-native';
import { type ComponentRef, forwardRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFensterklasse, useTheme } from '@/design/theme';
import { abstand, breite, radius, schrift } from '@/design/tokens';
import { Logo } from '@/ui/logo';
import { T } from '@/ui/text';

import { TABS } from './tabs';

type Form = 'unten' | 'schiene' | 'seite';

export function AppTabsAdaptiv() {
  const { f } = useTheme();
  const { breite: b } = useFensterklasse();
  const insets = useSafeAreaInsets();
  const form: Form = b >= breite.sehrWeit ? 'seite' : b >= breite.mittel ? 'schiene' : 'unten';
  const seitlich = form !== 'unten';
  return (
    <Tabs style={{ flex: 1, flexDirection: seitlich ? 'row' : 'column', backgroundColor: f.inhalt }}>
      <TabList style={{ display: 'none' }}>
        {TABS.map((t) => (
          <TabTrigger key={t.name} name={t.name} href={t.href} />
        ))}
      </TabList>
      {seitlich ? (
        <View
          accessibilityRole="tablist"
          style={[
            form === 'seite' ? styles.seite : styles.schiene,
            { backgroundColor: f.gruppe, paddingTop: insets.top + abstand[4], paddingBottom: insets.bottom, borderRightColor: f.linie },
          ]}
        >
          <View style={form === 'seite' ? styles.markeSeite : styles.markeSchiene}>
            <Logo groesse={form === 'seite' ? 24 : 26} mitName={form === 'seite'} />
          </View>
          {TABS.map((t) => (
            <TabTrigger key={t.name} name={t.name} href={t.href} asChild>
              <Eintrag titel={t.titel} icon={t.icon} form={form} />
            </TabTrigger>
          ))}
        </View>
      ) : null}
      <TabSlot style={{ flex: 1 }} />
      {!seitlich ? (
        <View
          accessibilityRole="tablist"
          style={[styles.unten, { backgroundColor: f.gruppe, paddingBottom: insets.bottom, borderTopColor: f.linie }]}
        >
          {TABS.map((t) => (
            <TabTrigger key={t.name} name={t.name} href={t.href} asChild>
              <Eintrag titel={t.titel} icon={t.icon} form={form} />
            </TabTrigger>
          ))}
        </View>
      ) : null}
    </Tabs>
  );
}

type EintragProps = TabTriggerSlotProps & { titel: string; icon: LucideIcon; form: Form };

const Eintrag = forwardRef<ComponentRef<typeof Pressable>, EintragProps>(function Eintrag({ titel, icon: Icon, form, isFocused, ...rest }, ref) {
  const { f } = useTheme();
  const farbe = isFocused ? f.akzentText : f.textSekundaer;
  return (
    <Pressable
      ref={ref}
      {...rest}
      accessibilityRole="tab"
      accessibilityState={{ selected: !!isFocused }}
      accessibilityLabel={titel}
      style={({ pressed }) => [
        form === 'seite' ? styles.eintragSeite : form === 'schiene' ? styles.eintragSchiene : styles.eintragUnten,
        pressed && { opacity: 0.7 },
      ]}
    >
      <View
        style={[
          form === 'seite' ? styles.markierungSeite : styles.markierung,
          isFocused && { backgroundColor: f.akzentFlaeche },
        ]}
      >
        <Icon size={20} color={farbe} strokeWidth={isFocused ? 2.25 : 1.75} />
        {form === 'seite' ? (
          <T rolle="meta" style={{ color: isFocused ? f.text : f.textSekundaer, fontFamily: isFocused ? schrift.halbfett : schrift.mittel }}>
            {titel}
          </T>
        ) : null}
      </View>
      {form !== 'seite' ? (
        <T rolle="klein" numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: farbe, fontFamily: isFocused ? schrift.halbfett : schrift.mittel }}>
          {titel}
        </T>
      ) : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  unten: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth },
  schiene: { width: 80, alignItems: 'center', gap: abstand[2], borderRightWidth: StyleSheet.hairlineWidth },
  seite: { width: 232, paddingHorizontal: abstand[3], gap: 2, borderRightWidth: StyleSheet.hairlineWidth },
  markeSchiene: { height: 40, justifyContent: 'center', marginBottom: abstand[4] },
  markeSeite: { height: 40, justifyContent: 'center', paddingHorizontal: abstand[3], marginBottom: abstand[4] },
  eintragUnten: { flex: 1, alignItems: 'center', paddingTop: abstand[2], paddingBottom: abstand[1], gap: 2, minHeight: 56 },
  eintragSchiene: { alignItems: 'center', gap: 4, paddingVertical: abstand[1], width: 80 },
  eintragSeite: { minHeight: 40 },
  markierung: { width: 56, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  markierungSeite: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: abstand[3],
    height: 40,
    paddingHorizontal: abstand[3],
    borderRadius: radius.normal,
  },
});
