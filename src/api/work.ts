/**
 * Work über die gemeinsame Schnittstelle: lesen mit `work:lesen`, ändern nur über Befehle mit `work:schreiben`
 * und `Idempotency-Key`. Die App schreibt Befehle zuerst in die Ausgangswarteschlange (siehe sync/ausgang.ts).
 */
import { jsonHolen } from './http';
import type {
  WorkAntrag,
  WorkAntragMitInhalt,
  WorkAufgabe,
  WorkAufgabeMitDetails,
  WorkFraktionssitzung,
  WorkFraktionssitzungMitTagesordnung,
  WorkMitglied,
  WorkOrganisation,
  WorkSeite,
  WorkTermin,
} from './typen';

export async function organisationenLesen(einstieg: string, token: string): Promise<WorkOrganisation[]> {
  const r = await jsonHolen<{ data: WorkOrganisation[] }>(einstieg, { token });
  return r.data;
}

async function alleSeiten<T>(url: string, token: string, params: Record<string, string>): Promise<T[]> {
  const ergebnis: T[] = [];
  let offset = 0;
  for (let i = 0; i < 20; i++) {
    const q = new URLSearchParams({ ...params, limit: '100', offset: String(offset) });
    const s = await jsonHolen<WorkSeite<T>>(`${url}?${q}`, { token });
    ergebnis.push(...s.data);
    offset += s.data.length;
    if (s.data.length === 0 || offset >= s.meta.total) break;
  }
  return ergebnis;
}

export const aufgabenLesen = (o: WorkOrganisation, token: string) =>
  alleSeiten<WorkAufgabe>(o.aufgaben, token, { meine: 'true', erledigte: 'false' });

export const fraktionssitzungenLesen = (o: WorkOrganisation, token: string) =>
  alleSeiten<WorkFraktionssitzung>(o.fraktionssitzungen, token, { zeitraum: 'kommende' });

export const fraktionssitzungenVergangenLesen = async (o: WorkOrganisation, token: string) => {
  const q = new URLSearchParams({ zeitraum: 'vergangene', limit: '10' });
  return (await jsonHolen<WorkSeite<WorkFraktionssitzung>>(`${o.fraktionssitzungen}?${q}`, { token })).data;
};

export const termineLesen = (o: WorkOrganisation, token: string) => alleSeiten<WorkTermin>(o.termine, token, {});

export const antraegeLesen = (o: WorkOrganisation, token: string) => alleSeiten<WorkAntrag>(o.antraege, token, {});

export const fraktionssitzungLesen = (adresse: string, token: string) =>
  jsonHolen<WorkFraktionssitzungMitTagesordnung>(adresse, { token });

/** Eine Aufgabe mit Checkliste und Zuständigen; ältere Server antworten mit 404. */
export const aufgabeLesen = (o: WorkOrganisation, id: string, token: string) =>
  jsonHolen<WorkAufgabeMitDetails>(`${o.aufgaben.replace(/\/+$/, '')}/${id}/`, { token });

/** Mitglieder für „zuständig“ (mandari ab 0.16); ältere Server nennen keine Adresse. */
export const mitgliederLesen = (o: WorkOrganisation, token: string) =>
  o.mitglieder ? alleSeiten<WorkMitglied>(o.mitglieder, token, {}) : Promise.resolve([]);

export const antragLesen = (adresse: string, token: string) => jsonHolen<WorkAntragMitInhalt>(adresse, { token });
