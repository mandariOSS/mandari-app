/** Geheime Ablage im Schlüsselbund (iOS) bzw. Keystore (Android); nur auf diesem Gerät, nicht in Sicherungen. */
import * as SecureStore from 'expo-secure-store';

const OPTIONEN: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export function sicherLesen(schluessel: string): Promise<string | null> {
  return SecureStore.getItemAsync(schluessel, OPTIONEN);
}

export async function sicherSchreiben(schluessel: string, wert: string | null): Promise<void> {
  if (wert === null) await SecureStore.deleteItemAsync(schluessel, OPTIONEN);
  else await SecureStore.setItemAsync(schluessel, wert, OPTIONEN);
}
