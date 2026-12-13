// Release vorbereiten und prüfen (docs/RELEASE.md).
//
//   node scripts/release.mjs 1.2.0            Version erhöhen: app.config.ts, package.json, package-lock.json;
//                                             „Unveröffentlicht“ in CHANGELOG.md wird zur Version; die Änderungen
//                                             gehen nach fastlane/…/changelogs/<versionCode>.txt (F-Droid)
//   node scripts/release.mjs --pruefen        Stimmen Version, Änderungsliste und Store-Texte? (CI)
//   node scripts/release.mjs --pruefen --tag v1.2.0   dazu: passt der Git-Tag zur Version?
//   node scripts/release.mjs --notizen        Text der aktuellen Version für die GitHub-Veröffentlichung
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
  schreiben(`${ordner}${neuCode}.txt`, fuerFdroid(eintraege));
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
  const aenderungen = `${METADATEN}de-DE/changelogs/${versionCode}.txt`;
  if (!existsSync(datei(aenderungen))) fehler.push(`${aenderungen} fehlt (node scripts/release.mjs erzeugt sie)`);
  else {
    const text = lesen(aenderungen);
    if (eintraege && text !== fuerFdroid(eintraege)) fehler.push(`${aenderungen} weicht von CHANGELOG.md ab`);
    if ([...text].length > 500) fehler.push(`${aenderungen} ist länger als 500 Zeichen`);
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
    `${eintraege}\n\nDie APK ist für Android ab Version 8. Prüfsumme in SHA256SUMS.txt. ` +
      `Alle Änderungen: [CHANGELOG.md](https://github.com/mandariOSS/mandari-app/blob/main/CHANGELOG.md)\n`,
  );
}

const args = process.argv.slice(2);
try {
  if (args[0] === '--pruefen') pruefen(args.includes('--tag') ? args[args.indexOf('--tag') + 1] : undefined);
  else if (args[0] === '--notizen') notizen();
  else if (args[0]) erhoehen(args[0]);
  else {
    console.error('Aufruf: node scripts/release.mjs <version> | --pruefen [--tag vX.Y.Z] | --notizen');
    process.exit(2);
  }
} catch (e) {
  console.error(`✗ ${e.message}`);
  process.exit(1);
}
