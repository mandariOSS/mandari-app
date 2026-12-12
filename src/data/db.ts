/**
 * Lokale Datenbank (expo-sqlite). Die App liest immer von hier; Abgleich und Befehle schreiben hierher und
 * melden, welche Tabellen sich geändert haben. Ansichten abonnieren diese Meldungen (siehe `abfrage.ts`).
 */
import * as SQLite from 'expo-sqlite';

import { MIGRATIONEN } from './schema';

export type Tabelle =
  | 'kv'
  | 'body'
  | 'organization'
  | 'meeting'
  | 'meeting_organization'
  | 'agenda_item'
  | 'paper'
  | 'consultation'
  | 'file'
  | 'file_link'
  | 'bookmark'
  | 'note'
  | 'outbox'
  | 'work_org'
  | 'work_item'
  | 'suche';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
let volltext = false;

const hoerer = new Set<(tabellen: Set<Tabelle>) => void>();

export function aufAenderung(fn: (tabellen: Set<Tabelle>) => void): () => void {
  hoerer.add(fn);
  return () => {
    hoerer.delete(fn);
  };
}

let ausstehend = new Set<Tabelle>();
let geplant = false;

/** Meldet geänderte Tabellen; mehrere Meldungen in einem Durchlauf werden gebündelt. */
export function melden(...tabellen: Tabelle[]): void {
  for (const t of tabellen) ausstehend.add(t);
  if (geplant) return;
  geplant = true;
  queueMicrotask(() => {
    const jetzt = ausstehend;
    ausstehend = new Set();
    geplant = false;
    for (const fn of hoerer) fn(jetzt);
  });
}

export function hatVolltext(): boolean {
  return volltext;
}

async function oeffnen(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync('mandari.db');
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const zeile = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = zeile?.user_version ?? 0;
  for (const [i, migration] of MIGRATIONEN.entries()) {
    const ziel = i + 1;
    if (version >= ziel) continue;
    await db.withTransactionAsync(async () => {
      await migration(db);
      await db.execAsync(`PRAGMA user_version = ${ziel}`);
    });
    version = ziel;
  }
  volltext = await volltextEinrichten(db);
  return db;
}

/** FTS5 ist auf iOS und Android eingebaut (Plugin-Option `enableFTS`); im Browser fehlt es, dann sucht LIKE. */
async function volltextEinrichten(db: SQLite.SQLiteDatabase): Promise<boolean> {
  const vorhanden = await db.getFirstAsync<{ sql: string }>("SELECT sql FROM sqlite_master WHERE name = 'suche'");
  if (vorhanden) return vorhanden.sql.toUpperCase().includes('FTS5');
  try {
    await db.execAsync(
      "CREATE VIRTUAL TABLE suche USING fts5(titel, untertitel, inhalt, art UNINDEXED, ref UNINDEXED, body UNINDEXED, datum UNINDEXED, tokenize = 'unicode61 remove_diacritics 2')",
    );
    return true;
  } catch {
    await db.execAsync(
      'CREATE TABLE suche (titel TEXT, untertitel TEXT, inhalt TEXT, art TEXT, ref TEXT, body TEXT, datum TEXT); CREATE INDEX suche_ref ON suche(ref);',
    );
    return false;
  }
}

export function db(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) dbPromise = oeffnen();
  return dbPromise;
}

export async function alle<T>(sql: string, ...params: SQLite.SQLiteBindValue[]): Promise<T[]> {
  return (await db()).getAllAsync<T>(sql, params);
}

export async function eins<T>(sql: string, ...params: SQLite.SQLiteBindValue[]): Promise<T | null> {
  return (await db()).getFirstAsync<T>(sql, params);
}

export async function ausfuehren(sql: string, ...params: SQLite.SQLiteBindValue[]): Promise<void> {
  await (await db()).runAsync(sql, params);
}

export async function transaktion(fn: (d: SQLite.SQLiteDatabase) => Promise<void>): Promise<void> {
  const d = await db();
  await d.withTransactionAsync(() => fn(d));
}

/** Schlüssel-Wert-Ablage für Einstellungen und Abgleichstände. */
export async function kvLesen(schluessel: string): Promise<string | null> {
  const z = await eins<{ value: string }>('SELECT value FROM kv WHERE key = ?', schluessel);
  return z?.value ?? null;
}

export async function kvSchreiben(schluessel: string, wert: string | null): Promise<void> {
  if (wert === null) await ausfuehren('DELETE FROM kv WHERE key = ?', schluessel);
  else await ausfuehren('INSERT INTO kv(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', schluessel, wert);
  melden('kv');
}

/** Löscht alle Daten (Abmelden mit Löschen, „App zurücksetzen“). */
export async function allesLoeschen(nurWork = false): Promise<void> {
  const d = await db();
  if (nurWork) {
    await d.execAsync("DELETE FROM work_item; DELETE FROM work_org; DELETE FROM outbox WHERE scope LIKE 'work%';");
    melden('work_item', 'work_org', 'outbox');
    return;
  }
  await d.execAsync(
    'DELETE FROM file_link; DELETE FROM file; DELETE FROM consultation; DELETE FROM agenda_item; DELETE FROM meeting_organization; DELETE FROM meeting; DELETE FROM paper; DELETE FROM organization; DELETE FROM body; DELETE FROM bookmark; DELETE FROM note; DELETE FROM outbox; DELETE FROM work_item; DELETE FROM work_org; DELETE FROM suche; DELETE FROM kv;',
  );
  melden('kv', 'body', 'organization', 'meeting', 'agenda_item', 'paper', 'consultation', 'file', 'file_link', 'bookmark', 'note', 'outbox', 'work_org', 'work_item', 'suche');
}
