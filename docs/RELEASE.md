# Releases der App

## Takt

Die App erscheint alle zwei Wochen, jeweils am Mittwoch nach dem mandari-Release (dienstags). Dann laufen neue
Schnittstellen schon in Produktion, die App kann sie also nutzen. Hat `dev` seit dem letzten Release nichts, was
Nutzerinnen und Nutzer merken, entfällt der Termin.

| Version | Termin | mandari |
|---|---|---|
| 1.1.0 | 13.12.2026 | 0.15.2 |
| 1.2.0 | 13.01.2027 | 0.16 (12.01.) |
| 1.3.0 | 27.01.2027 | 0.17 |
| danach | alle 14 Tage mittwochs | |

Dazwischen nur PATCH-Versionen (1.2.1) für Abstürze, Datenverlust, eine kaputte Anmeldung oder Sicherheitslücken,
auf demselben Weg wie ein normales Release.

Versionsnummern nach SemVer. `VERSION_CODE` in `app.config.ts` ist Major · 10000 + Minor · 100 + Patch (1.2.0 →
10200) und gilt für Android und iOS. Sie steigt mit jeder Version, auch wenn nur ein Store sie bekommt.

## Ablauf

1. Während der Arbeit: jede Änderung, die man in der App merkt, als kurze Zeile unter `## Unveröffentlicht` in
   [CHANGELOG.md](../CHANGELOG.md). Aus Sicht der Nutzer, höchstens 500 Zeichen je Version (F-Droid zeigt den Text).
2. Auf `dev`: `npm run release -- 1.2.0`. Das Skript erhöht die Version in `app.config.ts`, `package.json` und
   `package-lock.json`, macht aus „Unveröffentlicht“ die Version mit Datum und schreibt die Änderungen für F-Droid nach
   `fastlane/metadata/android/de-DE/changelogs/10200.txt`. Prüfen, committen („Release 1.2.0“), pushen.
3. Pull Request `dev` → `main`. Zusammenführen, wenn „Prüfen“ grün ist.
4. Auf `main` taggen: `git tag v1.2.0 && git push origin v1.2.0`. Der Workflow „Release“ baut die APK, signiert sie und
   legt einen Entwurf der Veröffentlichung an, mit APK, `SHA256SUMS.txt` und dem Text aus CHANGELOG.md.
5. Entwurf ansehen und veröffentlichen. Danach:
   - Google Play: App Bundle mit `eas build --platform android --profile production` und `eas submit`
     (oder hochladen in der Play Console), Text „Neu in dieser Version“ aus CHANGELOG.md.
   - App Store: `eas build --platform ios --profile production` und `eas submit`.
   - F-Droid und IzzyOnDroid holen sich die neue Version selbst (siehe unten).
6. Nach dem Release die Seiten prüfen, die die App erwähnen (mandari.de, Doku).

`node scripts/release.mjs --pruefen` prüft Version, Änderungsliste und Store-Texte; die CI macht das bei jedem Push.

## Signieren

Die Release-Fassung baut ohne Signatur (`app.config.ts`, `releaseFuerAlleStores`). Die CI signiert danach mit dem
Release-Schlüssel aus den Repository-Secrets:

| Secret | Inhalt |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | Schlüsseldatei (PKCS12), Base64-kodiert |
| `ANDROID_KEYSTORE_PASSWORT` | Passwort der Schlüsseldatei und des Schlüssels |
| `ANDROID_KEY_ALIAS` | Alias des Schlüssels |

Die Schlüsseldatei selbst liegt nie im Repository. Geht sie verloren, kann niemand, der die App über GitHub oder
IzzyOnDroid installiert hat, noch ein Update einspielen. Sie gehört deshalb zusätzlich in die Sicherung.

Bei Google Play beim Einrichten „Eigenen App-Signaturschlüssel verwenden“ wählen und diesen Schlüssel hochladen. Dann
passen Updates aus Play und von GitHub zueinander. F-Droid signiert mit einem eigenen Schlüssel; wer von dort
installiert, bekommt Updates nur von F-Droid.

Lokaler Probebau mit Testsignatur: `cd android && ./gradlew assembleRelease -Pmandari.testsignatur=true`.

## F-Droid

F-Droid baut jede App selbst aus dem Quelltext und signiert sie mit eigenem Schlüssel. Voraussetzungen, die die App
erfüllt: freie Lizenz (AGPL), keine Google-Dienste, kein Tracking, kein Abhängigkeitsblock von Google in der APK,
Expo-Module aus dem Quelltext (`expo.autolinking.android.buildFromSource` in `package.json`), Store-Texte und Bilder
in `fastlane/metadata/android/`.

Aufnahme:

1. Konto auf gitlab.com anlegen.
2. Entweder einen Antrag stellen (https://gitlab.com/fdroid/rfp, Formular „Request for Packaging“), dann baut ein
   Freiwilliger den Plan. Oder schneller: https://gitlab.com/fdroid/fdroiddata forken,
   [store/fdroid/de.mandari.app.yml](../store/fdroid/de.mandari.app.yml) als `metadata/de.mandari.app.yml` hinzufügen
   und einen Merge Request stellen. Die Pipeline baut die App dort probeweise.
3. Fragen der Prüfer beantworten und Fehler der Pipeline im Merge Request beheben. Den fertigen Hermes-Compiler
   behalten auch Jitsi Meet und Joplin in fdroiddata (`scanignore`); falls die Prüfer einen Bau aus dem Quelltext
   verlangen, kommt er als srclib aus https://github.com/facebook/hermes dazu.
4. Nach der Aufnahme erkennt F-Droid neue Versionen an den Tags `vX.Y.Z` und liest Version und `VERSION_CODE` aus
   `app.config.ts` (`UpdateCheckData`). Bis eine Version im F-Droid-Katalog steht, vergehen nach dem Tag einige Tage.

IzzyOnDroid (eigene Quelle in F-Droid-Apps wie Neo Store oder Droid-ify) übernimmt statt eines eigenen Baus die
signierte APK aus den GitHub-Veröffentlichungen und ist deshalb in wenigen Tagen erreichbar. Antrag als Issue unter
https://gitlab.com/IzzyOnDroid/repo. Die Grenze liegt dort bei etwa 30 MB je APK; die APK mit beiden Architekturen
hat seit 1.1.1 rund 24 MB.

## Größe der APK

Die APK soll unter 30 MB bleiben (Grenze bei IzzyOnDroid). Was sie klein hält:

- Native Bibliotheken liegen komprimiert im APK (`useLegacyPackaging` in `app.config.ts`).
- Icons kommen einzeln aus `src/ui/icons.ts`, Inter-Schnitte einzeln; ESLint verbietet die Paketeinstiege, die alle
  1.700 Icons oder alle 18 Schnitte mitbrächten.
- Tab-Symbole unter Android sind Vektorgrafiken aus Lucide, keine Symbolschrift.
- Nur Pakete, die der Code nutzt: Ein Expo-Paket bringt seinen nativen Teil für jede Architektur mit, auch ungenutzt.

Prüfen: Probebau von Hand starten (Actions, „Release“, „Run workflow“), die APK aus den Artefakten des Laufs laden.
