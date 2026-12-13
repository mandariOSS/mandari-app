/** Ein vollständiger Abgleich: gefolgte Kommunen, Work der angemeldeten Person, dann der Ausgang. */
import * as Network from 'expo-network';

import { type Faehigkeiten, faehigkeitenLesen } from '@/api/oparl';
import { ketteLesen } from '@/auth/tokens';
import { alle, kvLesen, kvSchreiben } from '@/data/db';
import { sitzungenZumVorladen } from '@/data/repo';
import { ABGLEICH } from '@/konfig';

import { ausgangSenden } from './ausgang';
import { sitzungOffline } from './dateien';
import { type BodyZeile, type Fortschritt, kommuneAbgleichen } from './kommune';
import { workAbgleichen } from './work';

export type Meldung = { text: string };

export async function faehigkeiten(): Promise<Faehigkeiten | null> {
  const roh = await kvLesen('faehigkeiten');
  return roh ? (JSON.parse(roh) as Faehigkeiten) : null;
}

const AUFFRISCHEN_MS = 12 * 60 * 60 * 1000;

/**
 * Liest die Fähigkeiten des Servers neu: Anmeldung und Work kommen bei einer Installation oft erst später dazu.
 * Ein gerade nicht erreichbarer Work-Einstieg löscht einen bekannten nicht; ob Work fehlt, merkt der Abgleich selbst.
 */
export async function faehigkeitenAuffrischen(server: string): Promise<Faehigkeiten | null> {
  try {
    const alt = await faehigkeiten();
    const neu = await faehigkeitenLesen(server);
    const zusammen = { ...neu, work: neu.work ?? alt?.work ?? null };
    await kvSchreiben('faehigkeiten', JSON.stringify(zusammen));
    await kvSchreiben('faehigkeiten.stand', String(Date.now()));
    return zusammen;
  } catch {
    return null;
  }
}

export async function allesAbgleichen(melde?: (text: string) => void): Promise<{ fehler: string[] }> {
  const fehler: string[] = [];
  let f = await faehigkeiten();
  if (!f) return { fehler };
  if (Date.now() - Number((await kvLesen('faehigkeiten.stand')) ?? 0) > AUFFRISCHEN_MS) {
    f = (await faehigkeitenAuffrischen(f.server)) ?? f;
  }
  const koerperschaften = await alle<BodyZeile>('SELECT * FROM body WHERE followed = 1 ORDER BY display_name');
  for (const b of koerperschaften) {
    try {
      await kommuneAbgleichen(b, (x: Fortschritt) =>
        melde?.(`${b.display_name}: ${x.schritt === 'gremien' ? 'Gremien' : x.schritt === 'sitzungen' ? 'Sitzungen' : 'Vorlagen'}${x.seiten && x.seiten > 1 ? ` (${x.seite} von ${x.seiten})` : ''}`),
      );
    } catch (e) {
      fehler.push(`${b.display_name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  if (f.work && (await ketteLesen('lesen'))) {
    melde?.('Work');
    try {
      const r = await workAbgleichen(f.work);
      await kvSchreiben('work.verfuegbar', r === 'fehlt' ? '0' : '1');
    } catch (e) {
      fehler.push(`Work: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  // Unterlagen der nächsten Sitzungen gefolgter Gremien im WLAN vorab laden
  if ((await kvLesen('einstellung.vorladen')) !== '0') {
    try {
      const netz = await Network.getNetworkStateAsync();
      if (netz.type === Network.NetworkStateType.WIFI || netz.type === Network.NetworkStateType.ETHERNET) {
        for (const s of await sitzungenZumVorladen(ABGLEICH.vorladenTage)) {
          melde?.('Unterlagen für unterwegs');
          await sitzungOffline(s.id);
        }
      }
    } catch {
      // beim nächsten Mal
    }
  }
  try {
    await ausgangSenden();
  } catch {
    // bleibt in der Warteschlange
  }
  await kvSchreiben('abgleich.zuletzt', new Date().toISOString());
  return { fehler };
}
