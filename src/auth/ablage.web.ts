/** Im Browser gibt es keinen Schlüsselbund; die Webfassung dient nur zum Prüfen der Oberfläche. */
export async function sicherLesen(schluessel: string): Promise<string | null> {
  return globalThis.sessionStorage?.getItem(`mandari.${schluessel}`) ?? null;
}

export async function sicherSchreiben(schluessel: string, wert: string | null): Promise<void> {
  if (wert === null) globalThis.sessionStorage?.removeItem(`mandari.${schluessel}`);
  else globalThis.sessionStorage?.setItem(`mandari.${schluessel}`, wert);
}
