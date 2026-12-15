# Store: Stand und offene Punkte

Alles für den Eintrag in App Store und Google Play. Die App selbst ist für die Einreichung fertig: Kennung
`de.mandari.app`, Version 1.1.0, Privacy Manifest, Exportangabe, keine überflüssigen Berechtigungen, Edge-to-Edge,
Predictive Back, iPad und Android-Tablet mit eigener Aufteilung.

| Datei | Inhalt |
|---|---|
| [texte.de.md](texte.de.md) | Name, Untertitel, Beschreibung, Schlüsselwörter, Kategorie, Altersfreigabe; Längen mit `node scripts/store-laengen.mjs` geprüft |
| [datenschutz-angaben.md](datenschutz-angaben.md) | Antworten für „App-Datenschutz“ (Apple) und „Datensicherheit“ (Google) |
| [datenschutzhinweise-app.md](datenschutzhinweise-app.md) | Entwurf des App-Abschnitts der Datenschutzerklärung auf mandari.de |
| [../fastlane/metadata/android/](../fastlane/metadata/android/) | Texte für F-Droid (Deutsch und Englisch), Bildschirmfotos, Grafik und Symbol für alle Stores |
| [fdroid/de.mandari.app.yml](fdroid/de.mandari.app.yml) | Entwurf des Bauplans für F-Droid (docs/RELEASE.md) |

## Bildschirmfotos

Liegen unter `fastlane/metadata/android/de-DE/images/`, weil die App deutsch ist: Unter `en-US` gehören nach F-Droid
nur englische Fotos (Hinweis aus fdroiddata!62297). Das Symbol `icon.png` hat keinen Text und bleibt in `en-US`, das
F-Droid für alle Sprachen als Rückfall nimmt.
Aufgenommen am 12.12.2026 mit der Release-Fassung im Android-Emulator, Daten aus Münster. Format 1080 × 2160
(Google Play erlaubt höchstens 2 : 1), Statusleiste im Demo-Modus (9:41 Uhr, ohne Benachrichtigungen). Auf den
Fotos stehen keine personenbezogenen Daten; Vorlagen-PDFs mit Namen und Telefonnummern von Mitarbeitenden der
Stadt sind bewusst nicht dabei.

| Datei | Zeigt |
|---|---|
| `phoneScreenshots/1-start.png` | Start: nächste Sitzungen mit Datumskachel |
| `phoneScreenshots/2-sitzung.png` | Sitzung des Rates mit Unterlagen, „Offline speichern“ und Tagesordnung |
| `phoneScreenshots/3-vorlage.png` | Vorlage mit Zusammenfassung und Beratungsfolge |
| `phoneScreenshots/4-suche.png` | Suche „Radverkehr“ auf dem Gerät |
| `phoneScreenshots/5-pdf.png` | Tagesordnung als PDF in der App |
| `phoneScreenshots/6-dunkel.png` | Tagesordnung mit Zwischenüberschriften im dunklen Erscheinungsbild |
| `tenInchScreenshots/1-start.png` | Tablet quer (2560 × 1600): Seitenleiste, Sitzungen und Vorlagen nebeneinander |
| `tenInchScreenshots/2-sitzungen.png` | Tablet: Sitzungsliste und Sitzung nebeneinander |
| `tenInchScreenshots/3-vorgang.png` | Tablet: Vorgänge und Vorlage nebeneinander |
| `featureGraphic.png` | Grafik für Google Play und F-Droid (1024 × 500), erzeugt mit `python scripts/play-grafik.py fastlane/metadata/android/de-DE/images/phoneScreenshots/1-start.png` |
| `icon.png` | App-Symbol 512 × 512 für die Stores (in `en-US/images/`) |

Neu aufnehmen: `adb shell wm size 1080x2160`, Demo-Modus der Statusleiste einschalten
(`am broadcast -a com.android.systemui.demo -e command enter` und `… -e command clock -e hhmm 0941`), danach
`adb shell wm size reset`.

## Offene Punkte bei mandari

Erledigt: Anmeldung und Work-Schnittstelle laufen in Produktion seit mandari 0.15.2 (12.12.2026), der Client
`de.mandari.app` ist angelegt.

Diese Schritte kann nur mandari selbst erledigen, weil sie Konten, Verträge oder die Produktion betreffen.

1. **Entwicklerkonten als Organisation.** Apple Developer Program (D-U-N-S-Nummer, im EU-Raum Angaben als Händler
   nach DSA: Adresse, Telefon, E-Mail werden im Store angezeigt) und Google Play Console (Organisationskonto,
   D-U-N-S). Dazu ein Expo-Konto für EAS. Danach `EXPO_OWNER` und `EAS_PROJECT_ID` setzen (`eas init`).
2. **Datenschutzerklärung** um den App-Abschnitt ergänzen (Entwurf liegt bei) und die Adresse in beiden Stores
   eintragen.
3. **Seite zur Kontolöschung.** Bis es eine eigene Seite gibt, führt „Konto löschen“ in der App zum
   Kontaktformular. Für eine eigene Seite nur `KONTO_LOESCHEN_PFAD` in `src/konfig.ts` ändern.
4. **Demo-Zugang für die Prüfung durch Apple und Google.** Ein Konto auf mandari.de in einer Demo-Organisation mit
   Terminen, Anträgen und Aufgaben, ohne zweiten Faktor beim Lesen. Zugangsdaten nur im Feld „Prüfhinweise“ der
   Stores, nie im Repo.
5. **iOS-Bildschirmfotos.** Unter Windows läuft kein iOS-Simulator. Nach dem ersten EAS-Build für den Simulator
   (`eas build -p ios --profile preview`) die Fotos für iPhone 6,9 Zoll (1320 × 2868) und iPad 13 Zoll
   (2064 × 2752) aufnehmen. Die Android-Fotos für Telefon und Tablet liegen bei.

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
