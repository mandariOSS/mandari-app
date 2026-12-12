import { type ReactNode, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';

import { useFensterklasse, useTheme } from '@/design/theme';
import { inhaltsbreite } from '@/design/tokens';

import { T } from './text';

/**
 * Scrollbare Seite. Auf weiten Fenstern begrenzt auf die Inhaltsbreite; Lesetexte begrenzen sich selbst.
 * Ziehen zum Aktualisieren, wenn `onRefresh` gesetzt ist.
 */
export function Seite({
  children,
  onRefresh,
  aktualisiert,
  flaeche = 'grund',
  style,
}: {
  children: ReactNode;
  onRefresh?: () => void;
  aktualisiert?: boolean;
  /** Seitengrund hinter Gruppen (Standard) oder eine durchgehende Fläche */
  flaeche?: 'grund' | 'inhalt' | 'gruppe';
  style?: ViewStyle;
}) {
  const { f } = useTheme();
  const gezogen = useGezogen(!!aktualisiert);
  return (
    <ScrollView
      style={{ backgroundColor: f[flaeche] }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[styles.inhalt, style]}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={gezogen.aktiv}
            onRefresh={() => {
              gezogen.start();
              onRefresh();
            }}
            tintColor={f.textSekundaer}
            colors={[f.akzent]}
            progressBackgroundColor={f.erhoeht}
          />
        ) : undefined
      }
    >
      <View style={styles.begrenzt}>{children}</View>
    </ScrollView>
  );
}

/**
 * Der Kreis zum Aktualisieren erscheint nur nach eigenem Ziehen, nicht bei jedem Abgleich im Hintergrund; dafür gibt
 * es die Statuszeile. Er verschwindet, wenn der angestoßene Abgleich endet, oder nach kurzer Zeit, falls keiner
 * beginnt (etwa ohne Netz).
 */
function useGezogen(laeuft: boolean) {
  const [aktiv, setAktiv] = useState(false);
  const [lief, setLief] = useState(false);
  if (aktiv && laeuft && !lief) setLief(true);
  if (aktiv && lief && !laeuft) {
    setAktiv(false);
    setLief(false);
  }
  useEffect(() => {
    if (!aktiv || lief) return;
    const t = setTimeout(() => setAktiv(false), 1500);
    return () => clearTimeout(t);
  }, [aktiv, lief]);
  return { aktiv, start: () => setAktiv(true) };
}

/**
 * Kopf einer Detailansicht: kleine Zeile darüber (Art), Titel, darunter die wichtigsten Angaben. Mehr nicht; Fachdaten
 * wie Aktenzeichen stehen weiter unten unter „Details“.
 */
export function Kopf({ ueber, titel, children }: { ueber?: string | null; titel: string; children?: ReactNode }) {
  const { rand } = useFensterklasse();
  return (
    <View style={[styles.kopf, { paddingHorizontal: rand + 4 }]}>
      <Spalte>
        {ueber ? (
          <T rolle="meta" farbe="sekundaer" style={{ marginBottom: 2 }}>
            {ueber}
          </T>
        ) : null}
        <T rolle="titel" ueberschrift selectable>
          {titel}
        </T>
        {children ? <View style={styles.kopfUnten}>{children}</View> : null}
      </Spalte>
    </View>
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
  kopf: { paddingTop: 8 },
  kopfUnten: { marginTop: 6, gap: 2 },
  begrenzt: { width: '100%', maxWidth: inhaltsbreite, alignSelf: 'center' },
  zwei: { flexDirection: 'row', alignItems: 'stretch', flex: 1 },
});
