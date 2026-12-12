import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';

import { useFensterklasse, useTheme } from '@/design/theme';
import { inhaltsbreite } from '@/design/tokens';

/**
 * Scrollbare Seite. Auf weiten Fenstern begrenzt auf die Inhaltsbreite; Lesetexte begrenzen sich selbst.
 * Ziehen zum Aktualisieren, wenn `onRefresh` gesetzt ist.
 */
export function Seite({
  children,
  onRefresh,
  aktualisiert,
  flaeche = 'inhalt',
  style,
}: {
  children: ReactNode;
  onRefresh?: () => void;
  aktualisiert?: boolean;
  flaeche?: 'inhalt' | 'gruppe';
  style?: ViewStyle;
}) {
  const { f } = useTheme();
  return (
    <ScrollView
      style={{ backgroundColor: flaeche === 'gruppe' ? f.gruppe : f.inhalt }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[styles.inhalt, style]}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? <RefreshControl refreshing={!!aktualisiert} onRefresh={onRefresh} tintColor={f.textSekundaer} /> : undefined
      }
    >
      <View style={styles.begrenzt}>{children}</View>
    </ScrollView>
  );
}

/** Begrenzt auf die Breite der Lesespalte, links ausgerichtet. */
export function Spalte({ children, breite = 720 }: { children: ReactNode; breite?: number }) {
  return <View style={{ maxWidth: breite, width: '100%' }}>{children}</View>;
}

/** Zwei Bereiche nebeneinander ab weiter Fensterbreite, sonst untereinander. */
export function Nebeneinander({ links, rechts, verhaeltnis = 0.42 }: { links: ReactNode; rechts: ReactNode; verhaeltnis?: number }) {
  const { klasse } = useFensterklasse();
  const { f } = useTheme();
  if (klasse !== 'weit') {
    return (
      <View>
        {links}
        {rechts}
      </View>
    );
  }
  return (
    <View style={styles.zwei}>
      <View style={{ flex: verhaeltnis, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: f.linie }}>{links}</View>
      <View style={{ flex: 1 - verhaeltnis }}>{rechts}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  inhalt: { paddingBottom: 32, flexGrow: 1 },
  begrenzt: { width: '100%', maxWidth: inhaltsbreite, alignSelf: 'center' },
  zwei: { flexDirection: 'row', alignItems: 'stretch', flex: 1 },
});
