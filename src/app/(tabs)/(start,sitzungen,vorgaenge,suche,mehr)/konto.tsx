/**
 * Konto: Anmelden im Browser, Stand der Berechtigungen (lesen, ändern), Abmelden mit Löschen der Work-Daten.
 */
import { Stack } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Alert, Platform, View } from 'react-native';

import { anmelden, nichtEingerichtet } from '@/auth/anmeldung';
import { useAnmeldung } from '@/auth/konto';
import { abmelden, schreibenBis } from '@/auth/tokens';
import { allesLoeschen } from '@/data/db';
import { useFaehigkeiten, useKv } from '@/data/kv';
import { useFensterklasse } from '@/design/theme';
import { KONTO_LOESCHEN_PFAD } from '@/konfig';
import { abstand } from '@/design/tokens';
import { kurz } from '@/lib/format';
import { useJetzt } from '@/lib/zeit';
import { useAbgleich } from '@/sync/abgleich';
import { faehigkeitenAuffrischen } from '@/sync/alles';
import { ausgangSenden } from '@/sync/ausgang';
import { Abschnitt, Beschreibung, Hinweis } from '@/ui/bausteine';
import { Button } from '@/ui/button';
import { Zeile } from '@/ui/liste';
import { Seite, Spalte } from '@/ui/seite';
import { T } from '@/ui/text';

export default function Konto() {
  const { rand } = useFensterklasse();
  const anmeldung = useAnmeldung();
  const server = useKv('server');
  const faeh = useFaehigkeiten();
  const { abgleichen } = useAbgleich();
  const [laeuft, setLaeuft] = useState<'lesen' | 'schreiben' | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const angemeldet = !!anmeldung.lesen;

  // Ob der Server die App inzwischen eingetragen hat, kann sich seit der Einrichtung geändert haben
  useEffect(() => {
    if (server && !angemeldet) void faehigkeitenAuffrischen(server);
  }, [server, angemeldet]);

  async function los(stufe: 'lesen' | 'schreiben') {
    if (!server) return;
    setLaeuft(stufe);
    setFehler(null);
    const r = await anmelden(server, stufe);
    setLaeuft(null);
    if (r.ok) {
      if (stufe === 'lesen') void abgleichen();
      else void ausgangSenden();
    } else if (r.grund === 'fehler') setFehler(r.meldung ?? 'Die Anmeldung ist fehlgeschlagen.');
  }

  function abmeldenFragen() {
    const ausfuehren = async () => {
      await abmelden();
      await allesLoeschen(true);
    };
    if (Platform.OS === 'web') {
      void ausfuehren();
      return;
    }
    Alert.alert('Abmelden?', 'Aufgaben, Termine und Anträge aus Work werden von diesem Gerät gelöscht. Öffentliche Ratsdaten, Merkliste und Notizen bleiben.', [
      { text: 'Abbrechen', style: 'cancel' },
      { text: 'Abmelden', style: 'destructive', onPress: () => void ausfuehren() },
    ]);
  }

  const lesen = anmeldung.lesen;
  const bis = schreibenBis(anmeldung.schreiben);
  const jetzt = useJetzt();
  const schreibenGueltig = !!bis && bis.getTime() > jetzt;
  return (
    <>
      <Stack.Screen options={{ title: 'Konto' }} />
      <Seite>
        <View style={{ paddingHorizontal: rand, paddingTop: abstand[4], gap: abstand[4] }}>
          <Spalte>
            {lesen ? (
              <View style={{ gap: abstand[1] }}>
                <T rolle="titel" ueberschrift>
                  {lesen.person?.name ?? 'Angemeldet'}
                </T>
                {lesen.person?.email ? (
                  <T rolle="text" farbe="sekundaer">
                    {lesen.person.email}
                  </T>
                ) : null}
              </View>
            ) : (
              <View style={{ gap: abstand[3] }}>
                <T rolle="titel" ueberschrift>
                  Mit mandari-Konto anmelden
                </T>
                <T rolle="text" farbe="sekundaer">
                  Für Mandatsträgerinnen und Mandatsträger: Aufgaben, Fraktionssitzungen, Termine und Anträge aus Work, auch
                  offline. Die Anmeldung öffnet die Seite von mandari; Passwort und zweiter Faktor bleiben dort.
                </T>
                {faeh && !faeh.anmeldung ? (
                  <Hinweis ton="info" titel="Anmelden geht hier noch nicht" text={nichtEingerichtet(faeh.server)} />
                ) : (
                  <View style={{ alignItems: 'flex-start' }}>
                    <Button variante="haupt" titel="Anmelden" onPress={() => los('lesen')} laedt={laeuft === 'lesen'} />
                  </View>
                )}
              </View>
            )}
            {fehler ? <Hinweis ton="fehler" titel="Anmeldung nicht möglich" text={fehler} style={{ marginTop: abstand[3] }} /> : null}
          </Spalte>
        </View>

        {lesen ? (
          <>
            <Abschnitt titel="Berechtigungen" text>
              <View style={{ paddingHorizontal: rand, gap: abstand[3] }}>
                <Spalte>
                  <Beschreibung
                    eintraege={[
                      ['Lesen', `angemeldet seit ${kurz(new Date(lesen.angemeldetAm))}`],
                      ['Ändern', schreibenGueltig && bis ? `bestätigt bis ${kurz(bis)}` : 'nicht bestätigt'],
                      ['Server', server ?? null],
                    ]}
                  />
                  {faeh && !faeh.work ? (
                    <Hinweis
                      ton="info"
                      titel="Work ist auf diesem Server noch nicht über die App erreichbar."
                      text="Sobald die Installation die Schnittstelle von Work freigibt, erscheinen deine Aufgaben und Termine hier."
                      style={{ marginTop: abstand[3] }}
                    />
                  ) : null}
                  {!schreibenGueltig ? (
                    <View style={{ gap: abstand[2], marginTop: abstand[3], alignItems: 'flex-start' }}>
                      <T rolle="meta" farbe="sekundaer">
                        Zum Ändern (Aufgaben abhaken, zu- und absagen, Notizen übernehmen) bestätigst du einmal mit deinem
                        zweiten Faktor. Das gilt 7 Tage.
                      </T>
                      <Button variante="zweit" titel="Ändern bestätigen" onPress={() => los('schreiben')} laedt={laeuft === 'schreiben'} />
                    </View>
                  ) : null}
                </Spalte>
              </View>
            </Abschnitt>
            <Abschnitt>
              {server ? (
                <Zeile pfeil
                  titel="Verbundene Anwendungen"
                  untertitel="Im Browser ansehen und Zugriffe widerrufen"
                  onPress={() => WebBrowser.openBrowserAsync(`${server}/accounts/verbundene-anwendungen/`)}
                  einzug={rand}
                />
              ) : null}
              <Zeile pfeil titel="Abmelden" onPress={abmeldenFragen} einzug={rand} />
              {server ? (
                <Zeile pfeil
                  titel="Konto löschen"
                  untertitel="Im Browser; löscht dein mandari-Konto, nicht nur die Anmeldung in der App"
                  onPress={() => WebBrowser.openBrowserAsync(`${server}${KONTO_LOESCHEN_PFAD}`)}
                  ohneLinie
                  einzug={rand}
                />
              ) : null}
            </Abschnitt>
          </>
        ) : null}
      </Seite>
    </>
  );
}
