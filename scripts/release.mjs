// Release vorbereiten und prüfen (docs/RELEASE.md).
//
//   node scripts/release.mjs 1.2.0            Version erhöhen: app.config.ts, package.json, package-lock.json;
//                                             „Unveröffentlicht“ in CHANGELOG.md wird zur Version; die Änderungen
//                                             gehen nach fastlane/…/changelogs/<versionCode>.txt, je Architektur (F-Droid)
//   node scripts/release.mjs --pruefen        Stimmen Version, Änderungsliste und Store-Texte? (CI)
//   node scripts/release.mjs --pruefen --tag v1.2.0   dazu: passt der Git-Tag zur Version?
//   node scripts/release.mjs --notizen        Text der aktuellen Version für die GitHub-Veröffentlichung
//   node scripts/release.mjs --fdroid <commit> [--ohne-vergleich]
//                                             F-Droid-Bauplan (metadata/de.mandari.app.yml) für diesen Commit; ohne
//                                             --ohne-vergleich prüft F-Droid gegen unsere signierten APKs
//   node scripts/release.mjs --apks           APKs je Architektur als JSON ([{"abi":…,"code":…}], Bau-Matrix der CI)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const wurzel = new URL('../', import.meta.url);
const datei = (pfad) => new URL(pfad, wurzel);
const lesen = (pfad) => readFileSync(datei(pfad), 'utf8');
const schreiben = (pfad, text) => writeFileSync(datei(pfad), text, 'utf8');

const METADATEN = 'fastlane/metadata/android/';
const GRENZEN = { 'title.txt': 50, 'short_description.txt': 80, 'full_description.txt': 4000 };

const code = (version) => {
  const [major, minor, patch] = version.split('.').map(Number);
  return major * 10000 + minor * 100 + patch;
};

/**
 * Die APKs, die wir und F-Droid bauen: eine je Architektur, versionCode = VERSION_CODE · 10 + Ziffer (wie
 * `ARCHITEKTUREN` in app.config.ts). Reihenfolge aufsteigend, so erwartet es F-Droid bei VercodeOperation.
 */
const APKS = [
  { abi: 'armeabi-v7a', ziffer: 1 },
  { abi: 'arm64-v8a', ziffer: 2 },
];
const apkCode = (versionCode, ziffer) => versionCode * 10 + ziffer;
const ERSTE_VERSION_JE_ARCHITEKTUR = code('1.1.2');

function stand() {
  const konfig = lesen('app.config.ts');
  const version = /const VERSION = '([\d.]+)';/.exec(konfig)?.[1];
  const versionCode = Number(/const VERSION_CODE = (\d+);/.exec(konfig)?.[1]);
  if (!version || !versionCode) throw new Error('VERSION oder VERSION_CODE fehlt in app.config.ts');
  return { version, versionCode };
}

/** Einträge eines Abschnitts aus CHANGELOG.md (`## 1.2.0 – 27.01.2027` oder `## Unveröffentlicht`) */
function abschnitt(text, titel) {
  const kopf = new RegExp(`^## ${titel.replace(/\./g, '\\.')}(?: |$)`, 'm').exec(text);
  if (!kopf) return null;
  const rest = text.slice(kopf.index + kopf[0].length);
  const zeilenEnde = rest.indexOf('\n');
  const inhalt = rest.slice(zeilenEnde + 1);
  const ende = inhalt.search(/^## /m);
  return (ende < 0 ? inhalt : inhalt.slice(0, ende)).trim();
}

const fuerFdroid = (eintraege) => `${eintraege.trim()}\n`;

function erhoehen(neu) {
  if (!/^\d+\.\d+\.\d+$/.test(neu)) throw new Error(`Version „${neu}“ hat nicht die Form 1.2.0`);
  const alt = stand();
  const neuCode = code(neu);
  if (neuCode <= alt.versionCode) throw new Error(`${neu} (${neuCode}) ist nicht größer als ${alt.version} (${alt.versionCode})`);

  let changelog = lesen('CHANGELOG.md');
  const eintraege = abschnitt(changelog, 'Unveröffentlicht');
  if (!eintraege) throw new Error('Unter „## Unveröffentlicht“ in CHANGELOG.md steht noch nichts.');
  const heute = new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  changelog = changelog.replace(/^## Unveröffentlicht[ \t]*$/m, `## Unveröffentlicht\n\n## ${neu} – ${heute}`);
  schreiben('CHANGELOG.md', changelog);

  schreiben(
    'app.config.ts',
    lesen('app.config.ts')
      .replace(/const VERSION = '[\d.]+';/, `const VERSION = '${neu}';`)
      .replace(/const VERSION_CODE = \d+;/, `const VERSION_CODE = ${neuCode};`),
  );
  schreiben('package.json', lesen('package.json').replace(/"version": "[\d.]+"/, `"version": "${neu}"`));
  // nur die eigenen Einträge oben in package-lock.json, nicht die der Abhängigkeiten
  let n = 0;
  schreiben(
    'package-lock.json',
    lesen('package-lock.json').replace(/("name": "mandari-app",\s*"version": )"[\d.]+"/g, (_t, kopf) => (n++ < 2 ? `${kopf}"${neu}"` : _t)),
  );

  const ordner = `${METADATEN}de-DE/changelogs/`;
  mkdirSync(datei(ordner), { recursive: true });
  for (const { ziffer } of APKS) schreiben(`${ordner}${apkCode(neuCode, ziffer)}.txt`, fuerFdroid(eintraege));
  console.log(`Version ${neu} (${neuCode}) vorbereitet. Jetzt CHANGELOG.md lesen, dann committen: „Release ${neu}“.`);
}

function pruefen(tag) {
  const fehler = [];
  const { version, versionCode } = stand();
  if (code(version) !== versionCode) fehler.push(`VERSION_CODE ${versionCode} passt nicht zu ${version} (erwartet ${code(version)})`);
  const paket = JSON.parse(lesen('package.json')).version;
  if (paket !== version) fehler.push(`package.json hat ${paket}, app.config.ts ${version}`);
  const sperre = JSON.parse(lesen('package-lock.json'));
  if (sperre.version !== version || sperre.packages?.['']?.version !== version) fehler.push('package-lock.json hat eine andere Version');
  if (tag && tag !== `v${version}`) fehler.push(`Tag ${tag} passt nicht zu Version ${version}`);

  const eintraege = abschnitt(lesen('CHANGELOG.md'), version);
  if (!eintraege) fehler.push(`CHANGELOG.md hat keinen Abschnitt „## ${version}“`);
  // bis 1.1.1 gab es eine APK für alle Architekturen, mit VERSION_CODE als versionCode
  const apkCodes = versionCode >= ERSTE_VERSION_JE_ARCHITEKTUR ? APKS.map(({ ziffer }) => apkCode(versionCode, ziffer)) : [versionCode];
  for (const nummer of apkCodes) {
    const aenderungen = `${METADATEN}de-DE/changelogs/${nummer}.txt`;
    if (!existsSync(datei(aenderungen))) fehler.push(`${aenderungen} fehlt (node scripts/release.mjs erzeugt sie)`);
    else {
      const text = lesen(aenderungen);
      if (eintraege && text !== fuerFdroid(eintraege)) fehler.push(`${aenderungen} weicht von CHANGELOG.md ab`);
      if ([...text].length > 500) fehler.push(`${aenderungen} ist länger als 500 Zeichen`);
    }
  }

  for (const sprache of ['de-DE', 'en-US']) {
    for (const [name, grenze] of Object.entries(GRENZEN)) {
      const pfad = `${METADATEN}${sprache}/${name}`;
      if (!existsSync(datei(pfad))) fehler.push(`${pfad} fehlt`);
      else if ([...lesen(pfad).trim()].length > grenze) fehler.push(`${pfad} ist länger als ${grenze} Zeichen`);
    }
  }

  if (fehler.length) {
    for (const f of fehler) console.error(`✗ ${f}`);
    process.exit(1);
  }
  console.log(`✓ Version ${version} (${versionCode}), Änderungsliste und Store-Texte stimmen`);
}

function notizen() {
  const { version } = stand();
  const eintraege = abschnitt(lesen('CHANGELOG.md'), version);
  if (!eintraege) throw new Error(`CHANGELOG.md hat keinen Abschnitt „## ${version}“`);
  process.stdout.write(
    `${eintraege}\n\nFür Android ab Version 8. Fast alle Geräte brauchen \`mandari-${version}-arm64-v8a.apk\`, ` +
      `ältere 32-Bit-Geräte \`mandari-${version}-armeabi-v7a.apk\`. Beide sind Byte für Byte gleich mit dem Bau ` +
      `von F-Droid (Reproducible Builds). Prüfsummen in SHA256SUMS.txt. ` +
      `Alle Änderungen: [CHANGELOG.md](https://github.com/mandariOSS/mandari-app/blob/main/CHANGELOG.md)\n`,
  );
}

/** Zertifikat unseres Release-Schlüssels (SHA-256), steht in jeder signierten APK; F-Droid prüft dagegen. */
const SCHLUESSEL_SHA256 = 'c0d760b4606f8d748dc557eeaf08aa5ea8c1b6e354d9bc6ec3acc231ed96ca1a';

/**
 * F-Droid-Bauplan im Format von fdroiddata (Feldreihenfolge wie `fdroid rewritemeta`, keine Kommentare). Vorbild für
 * React Native sind Jitsi Meet (org.jitsi.meet) und Joplin (net.cozic.joplin): Node aus Debian forky, der fertige
 * Hermes-Compiler bleibt (scanignore), übrige Fremdbinärdateien in node_modules werden gelöscht. Das Gradle-Plugin von
 * React Native kompiliert mit der Java-Toolchain 17, der Bauserver (Debian trixie) hat nur Java 21: Java 17 kommt aus
 * bookworm, wie etwa bei tech.mmarca.openvitals.
 */
/**
 * Was der Scanner von F-Droid behalten soll. Der Hermes-Compiler übersetzt beim Bau das JavaScript (wie bei Jitsi Meet
 * und Joplin). Die Gradle-Dateien nennen alte oder lokale Maven-Quellen (`node_modules/react-native/android`,
 * `mavenLocal`), die der Bau nicht nutzt; ohne scanignore löschte der Scanner die ganze Datei, und das Modul fehlte.
 */
const SCANIGNORE = [
  'node_modules/hermes-compiler/hermesc/linux64-bin/hermesc',
  'node_modules/expo-modules-core/android/ExpoModulesCorePlugin.gradle',
  'node_modules/react-native-safe-area-context/android/build.gradle',
  'node_modules/react-native-screens/android/build.gradle',
  'node_modules/react-native-svg/android/build.gradle',
];

function fdroid(commit, mitVergleich) {
  if (!/^[0-9a-f]{40}$/.test(commit ?? '')) throw new Error('--fdroid braucht den vollen Commit-Hash (40 Zeichen)');
  const { version, versionCode } = stand();
  const bau = ({ abi, ziffer }) =>
    [
      `  - versionName: ${version}`,
      `    versionCode: ${apkCode(versionCode, ziffer)}`,
      `    commit: ${commit}`,
      '    sudo:',
      '      - echo "deb https://deb.debian.org/debian forky main" > /etc/apt/sources.list.d/forky.list',
      '      - echo "deb https://deb.debian.org/debian bookworm main" > /etc/apt/sources.list.d/bookworm.list',
      '      - apt-get update',
      '      - apt-get install -y -t forky npm',
      '      - apt-get install -y -t bookworm openjdk-17-jdk-headless',
      '    init: npm ci',
      '    output: android/app/build/outputs/apk/release/app-release-unsigned.apk',
      // So wie `fdroid rewritemeta` (ruamel.yaml, Breite 80) die lange Adresse umbricht, samt Leerzeichen nach dem
      // Doppelpunkt; sonst schlägt die Formatprüfung von fdroiddata fehl. %v bleibt stehen, die Länge also auch.
      ...(mitVergleich
        ? [
            '    binary: ',
            `      https://github.com/mandariOSS/mandari-app/releases/download/v%v/mandari-%v-${abi}.apk`,
          ]
        : []),
      '    prebuild:',
      "      - sdkmanager 'cmake;3.22.1'",
      '      - npx expo prebuild --platform android --no-install',
      '    scanignore:',
      ...SCANIGNORE.map((pfad) => `      - ${pfad}`),
      '    scandelete:',
      '      - node_modules',
      '    build:',
      '      - cd android',
      `      - gradle assembleRelease -PreactNativeArchitectures=${abi}`,
      '    ndk: 27.1.12297006',
    ].join('\n');
  const hoechster = apkCode(versionCode, APKS.at(-1).ziffer);
  process.stdout.write(
    [
      'Categories:',
      '  - Schedule',
      'License: AGPL-3.0-or-later',
      'AuthorName: mandari',
      'WebSite: https://mandari.de',
      'SourceCode: https://github.com/mandariOSS/mandari-app',
      'IssueTracker: https://github.com/mandariOSS/mandari-app/issues',
      'Changelog: https://github.com/mandariOSS/mandari-app/blob/main/CHANGELOG.md',
      '',
      'AutoName: mandari',
      '',
      'RepoType: git',
      'Repo: https://github.com/mandariOSS/mandari-app.git',
      '',
      'Builds:',
      APKS.map(bau).join('\n\n'),
      '',
      'AllowedAPKSigningKeys: ' + SCHLUESSEL_SHA256,
      '',
      'AutoUpdateMode: Version',
      'UpdateCheckMode: Tags ^v\\d+\\.\\d+\\.\\d+$',
      'VercodeOperation:',
      ...APKS.map(({ ziffer }) => `  - 10 * %c + ${ziffer}`),
      "UpdateCheckData: app.config.ts|const VERSION_CODE = (\\d+);|.|const VERSION = '([\\d.]+)';",
      `CurrentVersion: ${version}`,
      `CurrentVersionCode: ${hoechster}`,
      '',
    ].join('\n'),
  );
}

function apks() {
  const { versionCode } = stand();
  process.stdout.write(`${JSON.stringify(APKS.map(({ abi, ziffer }) => ({ abi, code: apkCode(versionCode, ziffer) })))}\n`);
}

const args = process.argv.slice(2);
try {
  if (args[0] === '--pruefen') pruefen(args.includes('--tag') ? args[args.indexOf('--tag') + 1] : undefined);
  else if (args[0] === '--notizen') notizen();
  else if (args[0] === '--fdroid') fdroid(args[1], !args.includes('--ohne-vergleich'));
  else if (args[0] === '--apks') apks();
  else if (args[0]) erhoehen(args[0]);
  else {
    console.error('Aufruf: node scripts/release.mjs <version> | --pruefen [--tag vX.Y.Z] | --notizen | --fdroid <commit> | --apks');
    process.exit(2);
  }
} catch (e) {
  console.error(`✗ ${e.message}`);
  process.exit(1);
}
