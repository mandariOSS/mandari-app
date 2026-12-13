#!/usr/bin/env node
/**
 * Erzeugt die TypeScript-Typen der App aus der OpenAPI-Beschreibung von mandari (API-first).
 *
 *   node scripts/schnittstelle.mjs <openapi.json | https://…/api/openapi.json>
 *
 * Die Beschreibung umfasst alle Bereiche der Plattform (über 3 MB). Übernommen werden nur die Pfade, die die App
 * nutzt, samt allen Schemas, auf die sie verweisen. Das Ergebnis liegt in `src/api/schnittstelle.d.ts` und wird
 * mit eingecheckt; danach `npx tsc --noEmit`, damit Änderungen der Schnittstelle sofort auffallen.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PFADE = [
  /^\/api\/$/,
  /^\/oparl\/v1\/$/,
  /^\/oparl\/v1\/bodies$/,
  /^\/oparl\/v1\/body\/\{id\}$/,
  /^\/oparl\/v1\/body\/\{id\}\/(meetings|papers|organizations)$/,
  /^\/oparl\/v1\/(meeting|paper|consultation|organization|agendaitem|file|membership|person)\/\{id\}$/,
  /^\/api\/mandari\/v1\/work\//,
];
const BEFEHLE = [
  'work.task.toggle_completion',
  'work.task.create',
  'work.task.update',
  'work.task.change_status',
  'work.task.delete',
  'work.task_checklist_item.toggle',
  'work.factionattendance.respond',
  'work.factionagendaitem.propose',
  'work.appointment.respond',
  'work.agenda_private_note.save',
  'work.absence.create',
];

const quelle = process.argv[2];
if (!quelle) {
  console.error('Aufruf: node scripts/schnittstelle.mjs <openapi.json | URL>');
  process.exit(2);
}
const text = quelle.startsWith('http') ? await (await fetch(quelle)).text() : readFileSync(quelle, 'utf8');
const spec = JSON.parse(text);

const paths = {};
for (const [pfad, ops] of Object.entries(spec.paths)) {
  const befehl = BEFEHLE.find((b) => pfad.endsWith(`/befehle/${b}/v1`));
  if (pfad.includes('/befehle/') ? befehl : PFADE.some((re) => re.test(pfad))) paths[pfad] = ops;
}

// Alle verwiesenen Komponenten einsammeln (transitiv)
const benoetigt = new Set();
const sammeln = (wert) => {
  if (Array.isArray(wert)) return wert.forEach(sammeln);
  if (!wert || typeof wert !== 'object') return;
  for (const [k, v] of Object.entries(wert)) {
    if (k === '$ref' && typeof v === 'string' && v.startsWith('#/components/')) {
      if (!benoetigt.has(v)) {
        benoetigt.add(v);
        const [, , art, name] = v.split('/');
        sammeln(spec.components?.[art]?.[decodeURIComponent(name)]);
      }
    } else sammeln(v);
  }
};
sammeln(paths);

const components = {};
for (const ref of benoetigt) {
  const [, , art, name] = ref.split('/');
  components[art] ??= {};
  components[art][decodeURIComponent(name)] = spec.components[art][decodeURIComponent(name)];
}
components.securitySchemes = spec.components.securitySchemes;

const reduziert = { openapi: spec.openapi, info: spec.info, paths, components };
const ordner = mkdtempSync(join(tmpdir(), 'mandari-schnittstelle-'));
const datei = join(ordner, 'openapi.json');
writeFileSync(datei, JSON.stringify(reduziert));
console.log(`${Object.keys(paths).length} Pfade, ${benoetigt.size} Komponenten`);

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
execFileSync(npx, ['--yes', 'openapi-typescript@7', datei, '-o', 'src/api/schnittstelle.d.ts'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
