/**
 * Wege zu den Ansichten. Kennungen in Adressen sind die UUIDs aus OParl, nie die vollen URLs.
 * Innerhalb eines Tabs bleibt die App im Stapel dieses Tabs (geteilte Routen).
 */
import { router } from 'expo-router';

import { uuidAus } from '@/api/oparl';

export const zuSitzung = (id: string) => router.push({ pathname: '/sitzung/[id]', params: { id: uuidAus(id) } });
export const zuTop = (id: string) => router.push({ pathname: '/top/[id]', params: { id: uuidAus(id) } });
export const zuVorlage = (id: string) => router.push({ pathname: '/vorlage/[id]', params: { id: uuidAus(id) } });
export const zuGremium = (id: string) => router.push({ pathname: '/gremium/[id]', params: { id: uuidAus(id) } });
export const zuDokument = (id: string) => router.push({ pathname: '/dokument/[id]', params: { id: uuidAus(id) } });
export const zuFraktionssitzung = (id: string) => router.push({ pathname: '/fraktionssitzung/[id]', params: { id } });
export const zuTermin = (id: string) => router.push({ pathname: '/termin/[id]', params: { id } });
export const zuAntrag = (id: string) => router.push({ pathname: '/antrag/[id]', params: { id } });
export const zuAufgabe = (id: string) => router.push({ pathname: '/aufgabe/[id]', params: { id } });
export const zuNeuerAufgabe = () => router.push('/aufgabe/bearbeiten');

export function zuTreffer(art: string, ref: string) {
  if (art === 'sitzung') zuSitzung(ref);
  else if (art === 'top') zuTop(ref);
  else if (art === 'vorlage') zuVorlage(ref);
  else if (art === 'gremium') zuGremium(ref);
}
