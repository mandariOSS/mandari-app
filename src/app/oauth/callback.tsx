/**
 * Rückweg der Anmeldung. Die Antwort nimmt die Anmeldesitzung (expo-auth-session) entgegen; diese Route sorgt
 * nur dafür, dass Android und der Browser nach dem Rücksprung wieder dort landen, wo die Person war.
 */
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect } from 'react';

WebBrowser.maybeCompleteAuthSession();

export default function Rueckweg() {
  useEffect(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, []);
  return null;
}
