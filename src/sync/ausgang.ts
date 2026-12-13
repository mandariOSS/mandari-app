/**
 * Ausgangswarteschlange für Befehle. Die Änderung gilt sofort lokal; der Befehl geht los, sobald Netz und
 * Schreibrecht da sind. Jeder Befehl trägt einen festen `Idempotency-Key`, Wiederholungen wirken also nur einmal.
 */
import * as Crypto from 'expo-crypto';

import { ApiFehler, abrufen } from '@/api/http';
import { BEFEHLE_MIT_ABGLEICH, type Befehl } from '@/api/typen';
import { zugriff } from '@/auth/tokens';
import { alle, ausfuehren, kvLesen, melden } from '@/data/db';

import { workAbgleichen } from './work';

export type Auftrag = {
  id: string;
  art: Befehl;
  idempotency_key: string;
  method: string;
  path: string;
  body: string | null;
  scope: string;
  ziel: string | null;
  created_at: string;
  attempts: number;
  status: 'offen' | 'fehler' | 'wartet-anmeldung' | 'abgelehnt';
  last_error: string | null;
};

/**
 * Was der Ausgang nach einem Fehler beim Senden tut:
 * - `spaeter`: kein Netz, Zeitüberschreitung oder gedrosselt (429, 408); der Befehl bleibt offen, der Lauf endet
 * - `anmelden`: Anmeldung abgelaufen (401); wartet auf eine neue Anmeldung
 * - `abgelehnt`: der Server lehnt endgültig ab (übrige 4xx: keine Rechte, nicht mehr vorhanden, ungültig); nicht
 *   endlos wiederholen, die Person sieht den Grund
 * - `fehler`: Serverfehler oder Unbekanntes; beim nächsten Lauf erneut
 */
export function fehlerFolge(e: unknown): 'spaeter' | 'anmelden' | 'abgelehnt' | 'fehler' {
  if (!(e instanceof ApiFehler)) return 'fehler';
  if (e.art === 'netz' || e.art === 'zeit' || e.art === 'drossel' || e.status === 408 || e.status === 429) return 'spaeter';
  if (e.status === 401) return 'anmelden';
  if (e.status >= 400 && e.status < 500) return 'abgelehnt';
  return 'fehler';
}

/** Legt einen Befehl an; `ziel` ist das betroffene Objekt (zum Anzeigen „wird gesendet“). */
export async function befehlEinreihen(befehleAdresse: string, art: Befehl, inhalt: object, ziel: string): Promise<void> {
  // Ein neuer Befehl ersetzt einen noch nicht gesendeten zum selben Ziel (zweimal Haken = kein Befehl)
  const alt = await alle<Auftrag>("SELECT * FROM outbox WHERE art = ? AND ziel = ? AND status != 'gesendet'", art, ziel);
  if (alt.length && (art === 'work.task.toggle_completion' || art === 'work.task_checklist_item.toggle')) {
    await ausfuehren('DELETE FROM outbox WHERE id = ?', alt[0].id);
    melden('outbox');
    return;
  }
  // Änderungen an derselben Aufgabe nennen nur die geänderten Felder: noch nicht gesendete zusammenführen
  const koerper =
    art === 'work.task.update' ? alt.reduce<object>((x, a) => ({ ...(a.body ? (JSON.parse(a.body) as object) : {}), ...x }), inhalt) : inhalt;
  for (const a of alt) await ausfuehren('DELETE FROM outbox WHERE id = ?', a.id);
  await ausfuehren(
    `INSERT INTO outbox (id, art, idempotency_key, method, path, body, scope, ziel, created_at)
     VALUES (?, ?, ?, 'POST', ?, ?, 'work:schreiben', ?, ?)`,
    Crypto.randomUUID(),
    art,
    Crypto.randomUUID(),
    `${befehleAdresse.replace(/\/+$/, '')}/${art}/v1`,
    JSON.stringify(koerper),
    ziel,
    new Date().toISOString(),
  );
  melden('outbox');
}

let laeuft: Promise<{ gesendet: number; offen: number; anmeldung: boolean }> | null = null;

/** Sendet offene Befehle der Reihe nach. Ohne Schreibrecht bleiben sie liegen und melden „wartet auf Anmeldung“. */
export function ausgangSenden(): Promise<{ gesendet: number; offen: number; anmeldung: boolean }> {
  if (!laeuft) laeuft = senden().finally(() => (laeuft = null));
  return laeuft;
}

async function senden() {
  const offen = await alle<Auftrag>("SELECT * FROM outbox WHERE status IN ('offen', 'fehler', 'wartet-anmeldung') ORDER BY created_at");
  if (!offen.length) return { gesendet: 0, offen: 0, anmeldung: false };
  let token: string | null;
  try {
    token = await zugriff('schreiben');
  } catch {
    return { gesendet: 0, offen: offen.length, anmeldung: false };
  }
  if (!token) {
    await ausfuehren("UPDATE outbox SET status = 'wartet-anmeldung' WHERE status != 'gesendet'");
    melden('outbox');
    return { gesendet: 0, offen: offen.length, anmeldung: true };
  }
  let gesendet = 0;
  let abgleichen = false;
  for (const a of offen) {
    try {
      await abrufen(a.path, {
        method: 'POST',
        token,
        body: a.body ? JSON.parse(a.body) : {},
        headers: { 'Idempotency-Key': a.idempotency_key, 'X-Correlation-ID': a.id },
      });
      await ausfuehren('DELETE FROM outbox WHERE id = ?', a.id);
      gesendet += 1;
      if (BEFEHLE_MIT_ABGLEICH.includes(a.art)) abgleichen = true;
    } catch (e) {
      const folge = fehlerFolge(e);
      if (folge === 'spaeter') break;
      if (folge === 'anmelden') {
        await ausfuehren("UPDATE outbox SET status = 'wartet-anmeldung' WHERE id = ?", a.id);
        break;
      }
      await ausfuehren(
        "UPDATE outbox SET status = ?, attempts = attempts + 1, last_error = ? WHERE id = ?",
        folge,
        e instanceof Error ? e.message : String(e),
        a.id,
      );
    }
  }
  melden('outbox', 'work_item', 'note');
  // Neue oder gelöschte Einträge: Liste gleich neu holen, damit Platzhalter ihre echte Kennung bekommen
  if (abgleichen) {
    try {
      const work = (JSON.parse((await kvLesen('faehigkeiten')) ?? '{}') as { work?: string | null }).work;
      if (work) await workAbgleichen(work);
    } catch {
      // beim nächsten Abgleich
    }
  }
  const rest = await alle<{ n: number }>("SELECT COUNT(*) AS n FROM outbox WHERE status != 'abgelehnt'");
  return { gesendet, offen: rest[0]?.n ?? 0, anmeldung: false };
}

export async function ausgangListe(): Promise<Auftrag[]> {
  return alle<Auftrag>('SELECT * FROM outbox ORDER BY created_at');
}

export async function auftragVerwerfen(id: string): Promise<void> {
  await ausfuehren('DELETE FROM outbox WHERE id = ?', id);
  melden('outbox', 'work_item');
}
