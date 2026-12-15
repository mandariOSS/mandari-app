import fs from 'node:fs';
import path from 'node:path';

import type { ConfigContext, ExpoConfig } from 'expo/config';
import { type ConfigPlugin, withAppBuildGradle, withDangerousMod, withGradleProperties } from 'expo/config-plugins';

/** Gradle-Eigenschaften setzen; vorhandene Einträge mit demselben Schlüssel werden ersetzt. */
const mitGradleEigenschaften =
  (werte: Record<string, string>): ConfigPlugin =>
  (c) =>
    withGradleProperties(c, (m) => {
      m.modResults = m.modResults.filter((e) => !(e.type === 'property' && e.key in werte));
      for (const [key, value] of Object.entries(werte)) m.modResults.push({ type: 'property', key, value });
      return m;
    });

/**
 * AGP 9 legt `-keep class X` streng aus: Ohne Angabe bleibt der parameterlose Konstruktor nicht mehr erhalten. Viele
 * Bibliotheken verlassen sich aber darauf, etwa Room 2.6 in WorkManager (Hintergrundabgleich): Die Release-App stürzte
 * beim Start mit `NoSuchMethodException: WorkDatabase_Impl.<init>` ab. Bis alle Bibliotheken ihre Regeln angepasst
 * haben, gilt die bisherige Auslegung.
 */
const mitBisherigenKeepRegeln = mitGradleEigenschaften({ 'android.r8.strictFullModeForKeepRules': 'false' });

/**
 * Die App zeigt keine GIF- und keine animierten WebP-Bilder; statisches WebP dekodiert Android ab Version 8 selbst.
 * Ohne die beiden Fresco-Zusätze entfallen ihre nativen Bibliotheken für jede Prozessorarchitektur.
 */
const ohneBildZusaetze = mitGradleEigenschaften({ 'expo.gif.enabled': 'false', 'expo.webp.enabled': 'false' });

/**
 * Tab-Symbole für Android als Vektorgrafik aus denselben Lucide-Icons wie in der übrigen App. Die nativen Tabs zeigen
 * sie über `drawable` (src/navigation/tabs.ts). Die Alternative `md` brächte über expo-symbols die ganze
 * Material-Symbols-Schrift (1 MB) mit.
 */
const TAB_SYMBOLE: Record<string, string> = {
  tab_start: 'house',
  tab_sitzungen: 'calendar-days',
  tab_vorgaenge: 'file-text',
  tab_suche: 'search',
  tab_mehr: 'menu',
};

type LucideKnoten = [string, Record<string, string>];

/** Ein Lucide-Element als SVG-Pfad; Vektorgrafiken unter Android kennen nur Pfade. */
function alsPfad([art, a]: LucideKnoten): string {
  const n = (k: string) => Number(a[k] ?? 0);
  if (art === 'path') return a.d;
  if (art === 'line') return `M${n('x1')} ${n('y1')}L${n('x2')} ${n('y2')}`;
  if (art === 'circle') {
    const [cx, cy, r] = [n('cx'), n('cy'), n('r')];
    return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  }
  if (art === 'rect') {
    const [x, y, b, h] = [n('x'), n('y'), n('width'), n('height')];
    const r = Math.min(n('rx') || n('ry'), b / 2, h / 2);
    if (!r) return `M${x} ${y}h${b}v${h}h${-b}z`;
    return (
      `M${x + r} ${y}h${b - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}` +
      `h${-(b - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`
    );
  }
  throw new Error(`Tab-Symbol: Lucide-Element „${art}“ wird nicht umgesetzt`);
}

function vektorgrafik(icon: string, projekt: string): string {
  const datei = path.join(projekt, 'node_modules', 'lucide-react-native', 'dist', 'esm', 'icons', `${icon}.mjs`);
  const quelle = fs.readFileSync(datei, 'utf8');
  const knoten = quelle.match(/node: (\[[\s\S]*?\n {2}\])/);
  if (!knoten) throw new Error(`Tab-Symbol: keine Pfade in ${datei}`);
  const elemente = new Function(`return ${knoten[1]}`)() as LucideKnoten[];
  const pfade = elemente.map(
    (e) =>
      `  <path android:pathData="${alsPfad(e)}" android:fillColor="#00000000" android:strokeColor="#FFFFFFFF"\n` +
      `      android:strokeWidth="2" android:strokeLineCap="round" android:strokeLineJoin="round" />`,
  );
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    `<!-- Lucide „${icon}“ (ISC-Lizenz), erzeugt von app.config.ts -->`,
    '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp"',
    '    android:viewportWidth="24" android:viewportHeight="24">',
    ...pfade,
    '</vector>',
    '',
  ].join('\n');
}

const mitTabSymbolen: ConfigPlugin = (c) =>
  withDangerousMod(c, [
    'android',
    (m) => {
      const res = path.join(m.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res');
      fs.mkdirSync(path.join(res, 'drawable'), { recursive: true });
      for (const [name, icon] of Object.entries(TAB_SYMBOLE)) {
        fs.writeFileSync(path.join(res, 'drawable', `${name}.xml`), vektorgrafik(icon, m.modRequest.projectRoot));
      }
      // Die Tabs suchen die Symbole zur Laufzeit über ihren Namen; ohne diese Angabe entfernte das Verkleinern der
      // Ressourcen (enableShrinkResourcesInReleaseBuilds) sie als unbenutzt.
      fs.mkdirSync(path.join(res, 'raw'), { recursive: true });
      fs.writeFileSync(
        path.join(res, 'raw', 'mandari_tab_symbole_behalten.xml'),
        '<?xml version="1.0" encoding="utf-8"?>\n' +
          '<resources xmlns:tools="http://schemas.android.com/tools" tools:keep="@drawable/tab_*" />\n',
      );
      return m;
    },
  ]);

/**
 * Release-Fassung für alle Stores gleich bauen: ohne die Testsignatur aus dem Vorlageprojekt (signiert wird danach,
 * in der CI mit dem eigenen Schlüssel, bei F-Droid mit dessen Schlüssel) und ohne den Abhängigkeitsblock, den nur
 * Google lesen kann. Für einen lokalen Probebau signiert `-Pmandari.testsignatur=true` mit dem Testschlüssel.
 */
const releaseFuerAlleStores: ConfigPlugin = (c) =>
  withAppBuildGradle(c, (m) => {
    let g = m.modResults.contents;
    const testsignatur = /(release \{\s*\n(?:\s*\/\/[^\n]*\n)*)(\s*)signingConfig signingConfigs\.debug\n/;
    if (testsignatur.test(g)) {
      g = g.replace(testsignatur, (_t, kopf: string, einzug: string) =>
        `${kopf}${einzug}if (findProperty('mandari.testsignatur') == 'true') {\n${einzug}    signingConfig signingConfigs.debug\n${einzug}}\n`,
      );
    }
    if (!g.includes('dependenciesInfo')) {
      g = g.replace(/\nandroid \{\n/, '\nandroid {\n    dependenciesInfo {\n        includeInApk = false\n        includeInBundle = false\n    }\n');
    }
    m.modResults.contents = g;
    return m;
  });

/**
 * Eine APK je Prozessorarchitektur, jede mit eigener Versionsnummer (F-Droid baut sie getrennt, docs/RELEASE.md):
 * Android-versionCode = `VERSION_CODE` · 10 + Kennziffer der Architektur. Gebaut wird eine Architektur mit
 * `-PreactNativeArchitectures=arm64-v8a`; mit mehreren Architekturen (Probebau, Play-Bundle) endet die Nummer auf 0.
 * arm64-v8a hat die höhere Ziffer, damit 64-Bit-Geräte die passende APK bekommen, obwohl sie auch armeabi-v7a könnten.
 */
const ARCHITEKTUREN = { 'armeabi-v7a': 1, 'arm64-v8a': 2, x86: 3, x86_64: 4 } as const;

const versionsnummerJeArchitektur: ConfigPlugin = (c) =>
  withAppBuildGradle(c, (m) => {
    let g = m.modResults.contents;
    if (!g.includes('def mandariArchitekturZiffer')) {
      const ziffern = Object.entries(ARCHITEKTUREN).map(([abi, n]) => `'${abi}': ${n}`).join(', ');
      g = g.replace(
        /\nandroid \{\n/,
        '\n// mandari: Versionsnummer je Prozessorarchitektur (app.config.ts, versionsnummerJeArchitektur)\n' +
          "def mandariArchitekturen = (findProperty('reactNativeArchitectures') ?: '').toString().split(',')*.trim().findAll { it }\n" +
          `def mandariArchitekturZiffer = mandariArchitekturen.size() == 1 ? ([${ziffern}][mandariArchitekturen[0]] ?: 0) : 0\n` +
          '\nandroid {\n',
      );
    }
    // jedes Mal: Ein Prebuild mit --no-clean setzt versionCode wieder auf die einfache Nummer zurück
    g = g.replace(
      /(\n\s*versionCode )(\d+)(?: \* 10 \+ mandariArchitekturZiffer)?\n/,
      (_t, kopf: string, nummer: string) => `${kopf}${nummer} * 10 + mandariArchitekturZiffer\n`,
    );
    m.modResults.contents = g;
    return m;
  });

/**
 * Version: bei jedem Release mit `npm run release -- <version>` erhöhen (docs/RELEASE.md), nie von Hand an einer
 * Stelle allein. `VERSION_CODE` = Major · 10000 + Minor · 100 + Patch; F-Droid liest beide Werte aus dieser Datei und
 * rechnet daraus die Nummern je Architektur (siehe `ARCHITEKTUREN`).
 */
const VERSION = '1.1.3';
const VERSION_CODE = 10103;

/** App-Konfiguration. Bundle-ID und Paketname sind fest (de.mandari.app). */
export default ({ config }: ConfigContext): ExpoConfig =>
  versionsnummerJeArchitektur(mitTabSymbolen(ohneBildZusaetze(releaseFuerAlleStores(mitBisherigenKeepRegeln({
    ...config,
    name: 'mandari',
    slug: 'mandari',
    owner: process.env.EXPO_OWNER,
    version: VERSION,
    orientation: 'default',
    icon: './assets/images/icon.png',
    scheme: 'de.mandari.app',
    userInterfaceStyle: 'automatic',
    description: 'Ratsinformationen und Mandatsarbeit: Sitzungen, Tagesordnungen und Vorlagen auch offline.',
    primaryColor: '#4f46e5',
    ios: {
      bundleIdentifier: 'de.mandari.app',
      buildNumber: String(VERSION_CODE),
      supportsTablet: true,
      requireFullScreen: false,
      config: { usesNonExemptEncryption: false },
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
        NSFaceIDUsageDescription: 'Mit Face ID entsperrst du mandari, wenn du die App-Sperre eingeschaltet hast.',
        CFBundleDevelopmentRegion: 'de',
        CFBundleLocalizations: ['de'],
        UIBackgroundModes: ['fetch', 'processing'],
      },
      privacyManifests: {
        NSPrivacyTracking: false,
        NSPrivacyTrackingDomains: [],
        NSPrivacyCollectedDataTypes: [
          {
            NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeName',
            NSPrivacyCollectedDataTypeLinked: true,
            NSPrivacyCollectedDataTypeTracking: false,
            NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
          },
          {
            NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeEmailAddress',
            NSPrivacyCollectedDataTypeLinked: true,
            NSPrivacyCollectedDataTypeTracking: false,
            NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
          },
          {
            NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeOtherUserContent',
            NSPrivacyCollectedDataTypeLinked: true,
            NSPrivacyCollectedDataTypeTracking: false,
            NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
          },
        ],
        NSPrivacyAccessedAPITypes: [
          { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults', NSPrivacyAccessedAPITypeReasons: ['CA92.1'] },
          { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp', NSPrivacyAccessedAPITypeReasons: ['C617.1'] },
          { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace', NSPrivacyAccessedAPITypeReasons: ['E174.1'] },
          { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime', NSPrivacyAccessedAPITypeReasons: ['35F9.1'] },
        ],
      },
    },
    android: {
      package: 'de.mandari.app',
      versionCode: VERSION_CODE,
      adaptiveIcon: {
        backgroundColor: '#4f46e5',
        foregroundImage: './assets/images/android-icon-foreground.png',
        backgroundImage: './assets/images/android-icon-background.png',
        monochromeImage: './assets/images/android-icon-monochrome.png',
      },
      allowBackup: false,
      predictiveBackGestureEnabled: true,
      permissions: ['android.permission.USE_BIOMETRIC', 'android.permission.USE_FINGERPRINT'],
      blockedPermissions: [
        'android.permission.RECORD_AUDIO',
        'android.permission.CAMERA',
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.WRITE_EXTERNAL_STORAGE',
        'android.permission.SYSTEM_ALERT_WINDOW',
        'android.permission.ACCESS_FINE_LOCATION',
        'android.permission.ACCESS_COARSE_LOCATION',
      ],
    },
    web: {
      output: 'single',
      favicon: './assets/images/favicon.png',
      name: 'mandari',
      lang: 'de',
    },
    locales: { de: { ios: { CFBundleDisplayName: 'mandari' } } },
    plugins: [
      'expo-router',
      [
        'expo-splash-screen',
        {
          backgroundColor: '#ffffff',
          image: './assets/images/splash-icon.png',
          imageWidth: 120,
          dark: { backgroundColor: '#111827', image: './assets/images/splash-icon-dark.png' },
        },
      ],
      ['expo-sqlite', { enableFTS: true, useSQLCipher: false }],
      'expo-secure-store',
      ['expo-local-authentication', { faceIDPermission: 'Mit Face ID entsperrst du mandari, wenn du die App-Sperre eingeschaltet hast.' }],
      'expo-font',
      'expo-web-browser',
      'expo-background-task',
      ['expo-localization', { supportedLocales: { ios: ['de'], android: ['de'] } }],
      [
        'expo-build-properties',
        {
          android: {
            minSdkVersion: 26,
            // Native Bibliotheken komprimiert ins APK: halb so groß zum Herunterladen (F-Droid, GitHub), auf dem
            // Gerät belegt die App etwa gleich viel, weil Android sie beim Installieren entpackt.
            useLegacyPackaging: true,
            enableMinifyInReleaseBuilds: true,
            enableShrinkResourcesInReleaseBuilds: true,
            // Room erzeugt die Datenbank per Reflexion über den parameterlosen Konstruktor (siehe oben)
            extraProguardRules: '-keep class * extends androidx.room.RoomDatabase { <init>(); }',
          },
          ios: { deploymentTarget: '16.4' },
        },
      ],
    ],
    experiments: { typedRoutes: true, reactCompiler: true },
    extra: {
      eas: process.env.EAS_PROJECT_ID ? { projectId: process.env.EAS_PROJECT_ID } : undefined,
    },
  })))));
