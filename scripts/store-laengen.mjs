// Prüft die Längen der Store-Texte in store/texte.de.md gegen die Grenzen von App Store und Google Play.
// Aufruf: node scripts/store-laengen.mjs
import { readFileSync } from 'node:fs';

const text = readFileSync(new URL('../store/texte.de.md', import.meta.url), 'utf8');

/** Zelle „Text“ der Tabellenzeile, deren Feld mit `feld` beginnt */
function zelle(feld) {
  const zeile = text.split('\n').find((z) => z.split('|')[2]?.trim().startsWith(feld));
  if (!zeile) throw new Error(`Feld fehlt: ${feld}`);
  return zeile.split('|')[3].trim();
}

function abschnitt(titel) {
  const start = text.indexOf(`## ${titel}`);
  if (start < 0) throw new Error(`Abschnitt fehlt: ${titel}`);
  const rest = text.slice(text.indexOf('\n', start) + 1);
  const ende = rest.indexOf('\n## ');
  return (ende < 0 ? rest : rest.slice(0, ende)).trim();
}

const beschreibung = text.split('<!-- beschreibung:anfang -->')[1].split('<!-- beschreibung:ende -->')[0].trim();
const werbetext = abschnitt('Werbetext (App Store, 170)').replace(/\n/g, ' ');
const schluessel = abschnitt('Schlüsselwörter (App Store, 100, ohne Leerzeichen)');

const pruefungen = [
  ['App Store Name', zelle('Name (30)'), 30],
  ['App Store Untertitel', zelle('Untertitel (30)'), 30],
  ['Google Play App-Name', zelle('App-Name (30)'), 30],
  ['Google Play Kurzbeschreibung', zelle('Kurzbeschreibung (80)'), 80],
  ['App Store Werbetext', werbetext, 170],
  ['Beschreibung', beschreibung, 4000],
  ['App Store Schlüsselwörter', schluessel, 100],
];

let fehler = 0;
for (const [name, wert, grenze] of pruefungen) {
  const laenge = [...wert].length;
  const ok = laenge <= grenze;
  if (!ok) fehler += 1;
  console.log(`${ok ? 'ok    ' : 'ZU LANG'} ${name}: ${laenge}/${grenze}`);
}
if (/\s/.test(schluessel)) {
  fehler += 1;
  console.log('FEHLER App Store Schlüsselwörter enthalten Leerzeichen');
}
process.exit(fehler ? 1 : 0);
