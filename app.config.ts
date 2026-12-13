import type { ConfigContext, ExpoConfig } from 'expo/config';
import { type ConfigPlugin, withAppBuildGradle, withGradleProperties } from 'expo/config-plugins';

/**
 * AGP 9 legt `-keep class X` streng aus: Ohne Angabe bleibt der parameterlose Konstruktor nicht mehr erhalten. Viele
 * Bibliotheken verlassen sich aber darauf, etwa Room 2.6 in WorkManager (Hintergrundabgleich): Die Release-App stürzte
 * beim Start mit `NoSuchMethodException: WorkDatabase_Impl.<init>` ab. Bis alle Bibliotheken ihre Regeln angepasst
 * haben, gilt die bisherige Auslegung.
 */
const mitBisherigenKeepRegeln: ConfigPlugin = (c) =>
  withGradleProperties(c, (m) => {
    const schluessel = 'android.r8.strictFullModeForKeepRules';
    m.modResults = m.modResults.filter((e) => !(e.type === 'property' && e.key === schluessel));
    m.modResults.push({ type: 'property', key: schluessel, value: 'false' });
    return m;
  });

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
 * Version: bei jedem Release mit `npm run release -- <version>` erhöhen (docs/RELEASE.md), nie von Hand an einer
 * Stelle allein. `VERSION_CODE` = Major · 10000 + Minor · 100 + Patch; F-Droid liest beide Werte aus dieser Datei.
 */
const VERSION = '1.1.0';
const VERSION_CODE = 10100;

/** App-Konfiguration. Bundle-ID und Paketname sind fest (de.mandari.app). */
export default ({ config }: ConfigContext): ExpoConfig =>
  releaseFuerAlleStores(mitBisherigenKeepRegeln({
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
  }));
