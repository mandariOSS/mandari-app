/// <reference types="node" />
import { befehlEinreihen } from '@/sync/ausgang';

type Zeile = { id: string; art: string; ziel: string; body: string; status: string };
const mockAusgang: Zeile[] = [];
let mockNr = 0;

jest.mock('expo-crypto', () => ({ randomUUID: () => `id-${++mockNr}` }));
jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));
jest.mock('@/sync/work', () => ({ workAbgleichen: jest.fn() }));
jest.mock('@/data/db', () => ({
  melden: jest.fn(),
  kvLesen: jest.fn(),
  alle: jest.fn(async (_sql: string, art: string, ziel: string) => mockAusgang.filter((a) => a.art === art && a.ziel === ziel && a.status !== 'gesendet')),
  ausfuehren: jest.fn(async (sql: string, ...werte: string[]) => {
    if (sql.startsWith('DELETE')) mockAusgang.splice(mockAusgang.findIndex((a) => a.id === werte[0]), 1);
    else mockAusgang.push({ id: werte[0], art: werte[1], body: werte[4], ziel: werte[5], status: 'offen' });
  }),
}));

describe('Ausgang', () => {
  beforeEach(() => {
    mockAusgang.length = 0;
  });

  it('führt noch nicht gesendete Änderungen an derselben Aufgabe zusammen', async () => {
    await befehlEinreihen('https://x/befehle', 'work.task.update', { task: 'a1', title: 'Alt' }, 'aufgabe:a1');
    await befehlEinreihen('https://x/befehle', 'work.task.update', { task: 'a1', due_date: '2026-12-20' }, 'aufgabe:a1');
    await befehlEinreihen('https://x/befehle', 'work.task.update', { task: 'a1', title: 'Neu' }, 'aufgabe:a1');
    expect(mockAusgang).toHaveLength(1);
    expect(JSON.parse(mockAusgang[0].body)).toEqual({ task: 'a1', title: 'Neu', due_date: '2026-12-20' });
  });

  it('hält Änderungen an verschiedenen Aufgaben getrennt', async () => {
    await befehlEinreihen('https://x/befehle', 'work.task.update', { task: 'a1', title: 'Eins' }, 'aufgabe:a1');
    await befehlEinreihen('https://x/befehle', 'work.task.update', { task: 'a2', title: 'Zwei' }, 'aufgabe:a2');
    expect(mockAusgang).toHaveLength(2);
  });

  it('ersetzt beim Status den älteren Befehl, statt beide zu senden', async () => {
    await befehlEinreihen('https://x/befehle', 'work.task.change_status', { task: 'a1', status: 'in_progress' }, 'aufgabe:a1');
    await befehlEinreihen('https://x/befehle', 'work.task.change_status', { task: 'a1', status: 'done' }, 'aufgabe:a1');
    expect(mockAusgang).toHaveLength(1);
    expect(JSON.parse(mockAusgang[0].body)).toEqual({ task: 'a1', status: 'done' });
  });

  it('hebt zweimal Abhaken desselben Checklistenpunkts auf, statt beides zu senden', async () => {
    await befehlEinreihen('https://x/befehle', 'work.task_checklist_item.toggle', { task_checklist_item: 'p1' }, 'checkliste:p1');
    await befehlEinreihen('https://x/befehle', 'work.task_checklist_item.toggle', { task_checklist_item: 'p1' }, 'checkliste:p1');
    expect(mockAusgang).toHaveLength(0);
  });
});
