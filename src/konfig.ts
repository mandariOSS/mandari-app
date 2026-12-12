/**
 * Feste Werte der App. Der Server ist wählbar (eigene Installationen von mandari); Vorgabe ist mandari.de.
 */
export const VORGABE_SERVER = 'https://mandari.de';

/** Öffentlicher OIDC-Client, auf jeder Installation mit dieser Kennung angelegt (`oidc_anwendung anlegen --client-id`). */
export const CLIENT_ID = 'de.mandari.app';

/** Eigenes Schema nach RFC 8252 (umgekehrter Domainname, ohne Host). */
export const APP_SCHEMA = 'de.mandari.app';
export const REDIRECT_NATIV = `${APP_SCHEMA}:/oauth/callback`;

/** Lesen hält bis zu 90 Tage; Schreiben verlangt den zweiten Faktor und gilt höchstens 7 Tage. */
export const SCOPES_LESEN = ['openid', 'profile', 'email', 'ratsdaten:lesen', 'work:lesen', 'session:lesen'];
export const SCOPES_SCHREIBEN = ['openid', 'work:schreiben'];

/**
 * Seite des Servers, auf der man das Konto löschen lässt (Apple 5.1.1(v), Google „Account deletion“). Bis es eine
 * eigene Seite gibt, führt der Weg über das Kontaktformular.
 */
export const KONTO_LOESCHEN_PFAD = '/kontakt/';

/** Umfang des Abgleichs je Kommune */
export const ABGLEICH = {
  sitzungenTage: 180,
  vorlagenTage: 120,
  /** Unterlagen der nächsten Sitzungen gefolgter Gremien automatisch laden (nur im WLAN) */
  vorladenTage: 14,
  /** Erneut abgleichen, wenn der letzte Abgleich älter ist */
  mindestabstandMin: 15,
} as const;
