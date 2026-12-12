/**
 * Gestaltungs-Tokens der mandari App.
 *
 * Namen nach Aufgabe (Fläche, Text, Linie, Rückmeldung), nicht nach Farbe, wie in KERN und in
 * `work-flaeche.css` (Web). Alle Textfarben erreichen mindestens 4,5 : 1 auf „inhalt“ und „gruppe“.
 */

export type Bereich = 'buerger' | 'mandat';
export type Schema = 'hell' | 'dunkel';

type Rueckmeldung = { text: string; flaeche: string };

export type Farben = {
  /** Seitengrund hinter Gruppen (Start, Detailseiten) */
  grund: string;
  /** Fläche einer Gruppe auf dem Seitengrund */
  karte: string;
  inhalt: string;
  gruppe: string;
  erhoeht: string;
  gedrueckt: string;
  text: string;
  textSekundaer: string;
  textLeise: string;
  linie: string;
  feldrand: string;
  fokus: string;
  akzent: string;
  akzentText: string;
  akzentFlaeche: string;
  aufAkzent: string;
  erfolg: Rueckmeldung;
  fehler: Rueckmeldung;
  warnung: Rueckmeldung;
  info: Rueckmeldung;
};

const basis: Record<Schema, Omit<Farben, 'akzent' | 'akzentText' | 'akzentFlaeche' | 'aufAkzent' | 'fokus'>> = {
  hell: {
    grund: '#f2f3f6',
    karte: '#ffffff',
    inhalt: '#ffffff',
    gruppe: '#eef0f4',
    erhoeht: '#ffffff',
    gedrueckt: '#e4e7ec',
    text: '#1f2430',
    textSekundaer: '#535a68',
    textLeise: '#636b7a',
    linie: '#e4e7ec',
    feldrand: '#7d8595',
    erfolg: { text: '#13743a', flaeche: '#e7f5ec' },
    fehler: { text: '#b91c1c', flaeche: '#fdecec' },
    warnung: { text: '#a14a07', flaeche: '#fff4e5' },
    info: { text: '#1d4ed8', flaeche: '#e8effd' },
  },
  dunkel: {
    grund: '#0d1320',
    karte: '#1a2231',
    inhalt: '#111827',
    gruppe: '#182131',
    erhoeht: '#1f2937',
    gedrueckt: '#263244',
    text: '#f3f4f6',
    textSekundaer: '#a3aab6',
    textLeise: '#8f97a5',
    linie: '#2d3748',
    feldrand: '#6b7280',
    erfolg: { text: '#4ade80', flaeche: '#0f2a1b' },
    fehler: { text: '#f87171', flaeche: '#3a1414' },
    warnung: { text: '#fbbf24', flaeche: '#33240a' },
    info: { text: '#93b4fb', flaeche: '#16233f' },
  },
};

const akzente: Record<Bereich, Record<Schema, Pick<Farben, 'akzent' | 'akzentText' | 'akzentFlaeche' | 'aufAkzent'>>> = {
  // Bürgerbereich: Grün wie das Bürgerportal (Insight)
  buerger: {
    hell: { akzent: '#17703f', akzentText: '#125c33', akzentFlaeche: '#e2f2e7', aufAkzent: '#ffffff' },
    dunkel: { akzent: '#86d6a4', akzentText: '#86d6a4', akzentFlaeche: '#16301f', aufAkzent: '#0b1f13' },
  },
  // Mandatsbereich: Indigo wie Work
  mandat: {
    hell: { akzent: '#4f46e5', akzentText: '#4338ca', akzentFlaeche: '#eef2ff', aufAkzent: '#ffffff' },
    dunkel: { akzent: '#a5b4fc', akzentText: '#a5b4fc', akzentFlaeche: '#222c40', aufAkzent: '#14163a' },
  },
};

export function farben(schema: Schema, bereich: Bereich): Farben {
  const a = akzente[bereich][schema];
  return { ...basis[schema], ...a, fokus: a.akzent };
}

/** 4er-Raster */
export const abstand = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40 } as const;

/** Bedienelemente klein; Gruppen (Listen auf dem Seitengrund) wie in den Systemen der Telefone rund */
export const radius = { klein: 4, normal: 6, gross: 8, gruppe: 14 } as const;

/** Mindestgröße einer Zielfläche (Apple 44 pt, Android 48 dp; wir nehmen 48) */
export const zielflaeche = 48;

/** Fensterbreiten (Material Window Size Classes) */
export const breite = { mittel: 600, weit: 840, sehrWeit: 1200 } as const;

/** Lesespalte und Inhaltsbreite */
export const lesebreite = 720;
export const inhaltsbreite = 1280;

export const schrift = {
  normal: 'Inter_400Regular',
  mittel: 'Inter_500Medium',
  halbfett: 'Inter_600SemiBold',
  fett: 'Inter_700Bold',
} as const;

/**
 * Typografische Rollen in pt/dp; sie wachsen mit der Schriftgröße des Systems. Inter wirkt durch die große x-Höhe
 * etwa eine Stufe größer als SF Pro und Roboto, deshalb liegen die Werte eine Stufe unter den Systemvorgaben
 * (Fließtext 15 statt 16/17, Nebenangaben 13).
 */
export const typo = {
  /** Nur für die Einrichtung: eine Frage je Bildschirm */
  gross: { fontFamily: schrift.halbfett, fontSize: 26, lineHeight: 32, letterSpacing: -0.4 },
  titel: { fontFamily: schrift.halbfett, fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  abschnitt: { fontFamily: schrift.halbfett, fontSize: 15, lineHeight: 20 },
  zeile: { fontFamily: schrift.mittel, fontSize: 15, lineHeight: 20 },
  text: { fontFamily: schrift.normal, fontSize: 15, lineHeight: 21 },
  lesen: { fontFamily: schrift.normal, fontSize: 15, lineHeight: 23 },
  meta: { fontFamily: schrift.normal, fontSize: 13, lineHeight: 18 },
  klein: { fontFamily: schrift.normal, fontSize: 12, lineHeight: 16 },
  marke: { fontFamily: schrift.fett, fontSize: 18, lineHeight: 22 },
  ziffer: { fontFamily: schrift.mittel, fontSize: 13, lineHeight: 20, fontVariant: ['tabular-nums' as const] },
} as const;

export type TypoRolle = keyof typeof typo;
