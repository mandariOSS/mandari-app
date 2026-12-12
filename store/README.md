# Store: Stand und offene Punkte

Alles für den Eintrag in App Store und Google Play. Die App selbst ist für die Einreichung fertig: Kennung
`de.mandari.app`, Version 1.0.0, Privacy Manifest, Exportangabe, keine überflüssigen Berechtigungen, Edge-to-Edge,
Predictive Back, iPad und Android-Tablet mit eigener Aufteilung.

| Datei | Inhalt |
|---|---|
| [texte.de.md](texte.de.md) | Name, Untertitel, Beschreibung, Schlüsselwörter, Kategorie, Altersfreigabe; Längen mit `node scripts/store-laengen.mjs` geprüft |
| [datenschutz-angaben.md](datenschutz-angaben.md) | Antworten für „App-Datenschutz“ (Apple) und „Datensicherheit“ (Google) |
| [datenschutzhinweise-app.md](datenschutzhinweise-app.md) | Entwurf des App-Abschnitts der Datenschutzerklärung auf mandari.de |
| [screenshots/](screenshots/) | Bildschirmfotos aus dem Android-Emulator (Telefon und Tablet) |

## Offene Punkte bei mandari

Diese Schritte kann nur mandari selbst erledigen, weil sie Konten, Verträge oder die Produktion betreffen.

1. **Entwicklerkonten als Organisation.** Apple Developer Program (D-U-N-S-Nummer, im EU-Raum Angaben als Händler
   nach DSA: Adresse, Telefon, E-Mail werden im Store angezeigt) und Google Play Console (Organisationskonto,
   D-U-N-S). Dazu ein Expo-Konto für EAS. Danach `EXPO_OWNER` und `EAS_PROJECT_ID` setzen (`eas init`).
2. **OIDC in Produktion.** Nach dem Release mit PR mandariOSS/mandari#1895 den Client anlegen (Befehl in
   `docs/schnittstelle/anmeldung.md`, Abschnitt „6. Anwendungen anlegen“) und den OIDC-Anbieter einschalten. Ohne
   das funktioniert alles außer der Anmeldung.
3. **Work-Schnittstelle in Produktion** freigeben, damit angemeldete Personen Termine, Anträge und Aufgaben sehen.
   Ist sie aus, zeigt die App das im Konto-Bildschirm an und bleibt sonst voll nutzbar.
4. **Datenschutzerklärung** um den App-Abschnitt ergänzen (Entwurf liegt bei) und die Adresse in beiden Stores
   eintragen.
5. **Seite zur Kontolöschung.** Bis es eine eigene Seite gibt, führt „Konto löschen“ in der App zum
   Kontaktformular. Für eine eigene Seite nur `KONTO_LOESCHEN_PFAD` in `src/konfig.ts` ändern.
6. **Demo-Zugang für die Prüfung durch Apple und Google.** Ein Konto auf mandari.de in einer Demo-Organisation mit
   Terminen, Anträgen und Aufgaben, ohne zweiten Faktor beim Lesen. Zugangsdaten nur im Feld „Prüfhinweise“ der
   Stores, nie im Repo.
7. **iOS-Bildschirmfotos.** Unter Windows läuft kein iOS-Simulator. Nach dem ersten EAS-Build für den Simulator
   (`eas build -p ios --profile preview`) die Fotos für iPhone 6,9 Zoll (1320 × 2868) und iPad 13 Zoll
   (2064 × 2752) aufnehmen. Die Android-Fotos liegen bei.
8. **Grafik für Google Play** (1024 × 500) liegt unter `screenshots/play-grafik.png`.

## Bauen und einreichen

```bash
eas build -p android --profile production   # App Bundle (.aab), versionCode zählt EAS hoch
eas build -p ios --profile production       # .ipa, buildNumber zählt EAS hoch
eas submit -p android --profile production  # interner Test-Track als Entwurf
eas submit -p ios --profile production      # TestFlight
```

Erst in den internen Test (Google) bzw. TestFlight, dort durchklicken, dann zur Prüfung einreichen.

## Vor der ersten Freigabe

- BITV-Test der App durch eine externe Prüfstelle und ein Durchgang mit VoiceOver auf einem echten iPhone
  (siehe `docs/KONZEPT.md`, Abschnitt 7)
- Barrierefreiheitserklärung der App auf mandari.de (für öffentliche Stellen, die die App empfehlen)
