/** Typen der gemeinsamen Schnittstelle, erzeugt aus der OpenAPI-Beschreibung (`npm run schnittstelle`). */
import type { components } from './schnittstelle';

type S = components['schemas'];

export type OParlUebersicht = S['OParlOverview'];
export type OParlKommuneEintrag = S['OParlBodyIndexEntry'];
export type OParlBody = S['OParlBody'];
export type OParlMeeting = S['OParlMeeting'];
export type OParlAgendaItem = S['OParlAgendaItem'];
export type OParlPaper = S['OParlPaper'];
export type OParlConsultation = S['OParlConsultation'];
export type OParlOrganization = S['OParlOrganization'];
export type OParlFile = S['OParlFile'];
export type OParlMembership = S['OParlMembership'];
export type OParlPerson = S['OParlPerson'];
export type OParlListe<T> = { data: T[]; pagination?: S['OParlPagination']; links?: S['OParlLinks'] };

export type WorkOrganisation = S['WorkOrganisation'];
export type WorkAufgabe = S['WorkAufgabe'];
/** Aufgabe im Einzelnen (mandari ab 0.16, #1927); ältere Server kennen den Abruf nicht. */
export type WorkAufgabeMitDetails = S['WorkAufgabeMitDetails'];
export type WorkMitglied = S['WorkMitglied'];
export type WorkAntrag = S['WorkAntrag'];
export type WorkAntragMitInhalt = S['WorkAntragMitInhalt'];
export type WorkFraktionssitzung = S['WorkFraktionssitzung'];
export type WorkFraktionssitzungMitTagesordnung = S['WorkFraktionssitzungMitTagesordnung'];
export type WorkTermin = S['WorkTermin'];
export type WorkSeite<T> = { data: T[]; meta: S['WorkSeite'] };
export type Quittung = S['Quittung'];

export type Befehl =
  | 'work.task.toggle_completion'
  | 'work.task.create'
  | 'work.task.update'
  | 'work.task.change_status'
  | 'work.task.delete'
  | 'work.task_checklist_item.toggle'
  | 'work.factionattendance.respond'
  | 'work.factionagendaitem.propose'
  | 'work.appointment.respond'
  | 'work.agenda_private_note.save'
  | 'work.absence.create';

/** Befehle, nach denen die Liste neu vom Server kommt (neue Kennungen, gelöschte Einträge) */
export const BEFEHLE_MIT_ABGLEICH: readonly Befehl[] = ['work.task.create', 'work.task.delete', 'work.factionagendaitem.propose'];

/** Einstieg einer mandari-Installation (`GET /api/`). */
export type Einstieg = {
  name: string;
  system: string;
  openapi?: string;
  areas?: { key: string; title: string; entry: string }[];
};
