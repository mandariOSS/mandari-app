/**
 * Wurzel: Schrift, lokale Datenbank, Farbbereich, Abgleich, App-Sperre. Ohne Einrichtung (Kommune gewählt)
 * zeigt die App nur die Einrichtung.
 */
import '@/sync/hintergrund';

// Jeden Schnitt einzeln: Der Paketeinstieg brächte alle 18 Inter-Schnitte ins APK.
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useAnmeldung } from '@/auth/konto';
import { Sperre } from '@/auth/sperre';
import { db } from '@/data/db';
import { useKv } from '@/data/kv';
import { ThemeProvider } from '@/design/theme';
import { useKopf } from '@/navigation/kopf';
import { AbgleichProvider } from '@/sync/abgleich';
import { Hinweis } from '@/ui/bausteine';
import { Meldungen } from '@/ui/meldung';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function Wurzel() {
  const [schriften] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  const [dbBereit, setDbBereit] = useState(false);
  const [dbFehler, setDbFehler] = useState<string | null>(null);

  useEffect(() => {
    db()
      .then(() => setDbBereit(true))
      .catch((e: unknown) => setDbFehler(e instanceof Error ? e.message : String(e)));
  }, []);

  if (dbFehler) {
    return (
      <ThemeProvider bereich="buerger">
        <Hinweis ton="fehler" titel="Die lokale Datenbank lässt sich nicht öffnen." text={dbFehler} style={{ margin: 24, marginTop: 96 }} />
      </ThemeProvider>
    );
  }
  if (!schriften || !dbBereit) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <Inhalt />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function Inhalt() {
  const eingerichtet = useKv('einrichtung.fertig');
  const anmeldung = useAnmeldung();
  useEffect(() => {
    if (eingerichtet !== undefined && anmeldung.geladen) void SplashScreen.hideAsync();
  }, [eingerichtet, anmeldung.geladen]);
  if (eingerichtet === undefined || !anmeldung.geladen) return null;
  const fertig = eingerichtet === '1';
  return (
    <ThemeProvider bereich={anmeldung.lesen ? 'mandat' : 'buerger'}>
      <StatusBar style="auto" />
      <AbgleichProvider aktiv={fertig}>
        <Sperre>
          <Stapel fertig={fertig} />
          <Meldungen />
        </Sperre>
      </AbgleichProvider>
    </ThemeProvider>
  );
}

function Stapel({ fertig }: { fertig: boolean }) {
  const kopf = useKopf();
  return (
    <Stack screenOptions={{ ...kopf, headerShown: false }}>
      <Stack.Protected guard={!fertig}>
        <Stack.Screen name="einrichtung" />
      </Stack.Protected>
      <Stack.Protected guard={fertig}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="dokument/[id]" options={{ presentation: 'fullScreenModal', headerShown: true, title: 'Unterlage' }} />
      </Stack.Protected>
      <Stack.Screen name="oauth/callback" options={{ presentation: 'transparentModal', animation: 'none' }} />
    </Stack>
  );
}
