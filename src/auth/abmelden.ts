/**
 * Abmelden mit Rückfrage: widerruft die Tokens und löscht die Work-Daten vom Gerät. Öffentliche Ratsdaten,
 * Merkliste und eigene Notizen bleiben.
 */
import { Alert, Platform } from 'react-native';

import { allesLoeschen } from '@/data/db';
import { zeigeMeldung } from '@/ui/meldung';

import { abmelden } from './tokens';

export function abmeldenFragen(): void {
  const ausfuehren = async () => {
    await abmelden();
    await allesLoeschen(true);
    zeigeMeldung('Abgemeldet');
  };
  if (Platform.OS === 'web') {
    void ausfuehren();
    return;
  }
  Alert.alert(
    'Abmelden?',
    'Aufgaben, Termine und Anträge aus Work werden von diesem Gerät gelöscht. Öffentliche Ratsdaten, Merkliste und Notizen bleiben.',
    [
      { text: 'Abbrechen', style: 'cancel' },
      { text: 'Abmelden', style: 'destructive', onPress: () => void ausfuehren() },
    ],
  );
}
