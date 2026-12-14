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

Unter Android gibt es seit 1.1.2 eine APK je Prozessorarchitektur, jede mit eigener Nummer: `VERSION_CODE` · 10 +
Ziffer, also 102001 für armeabi-v7a und 102002 für arm64-v8a. Ein Bau mit mehreren Architekturen (Probebau, Play-Bundle)
endet auf 0. Bis 1.1.1 war die Android-Nummer gleich `VERSION_CODE`.

## Ablauf

1. Während der Arbeit: jede Änderung, die man in der App merkt, als kurze Zeile unter `## Unveröffentlicht` in
   [CHANGELOG.md](../CHANGELOG.md). Aus Sicht der Nutzer, höchstens 500 Zeichen je Version (F-Droid zeigt den Text).
2. Auf `dev`: `npm run release -- 1.2.0`. Das Skript erhöht die Version in `app.config.ts`, `package.json` und
   `package-lock.json`, macht aus „Unveröffentlicht“ die Version mit Datum und schreibt die Änderungen für F-Droid nach
   `fastlane/metadata/android/de-DE/changelogs/102001.txt` und `102002.txt` (eine Datei je Architektur). Prüfen,
   committen („Release 1.2.0“), pushen.
3. Pull Request `dev` → `main`. Zusammenführen, wenn „Prüfen“ grün ist.
4. Auf `main` taggen: `git tag v1.2.0 && git push origin v1.2.0`. Der Workflow „Android“ baut die APKs wie F-Droid
   (Abschnitt „Reproducible Builds“), prüft den Bauplan wie fdroiddata, startet die App im Emulator, signiert die APKs
   und veröffentlicht die Version auf GitHub, mit `mandari-1.2.0-arm64-v8a.apk`, `mandari-1.2.0-armeabi-v7a.apk`,
   `SHA256SUMS.txt` und dem Text aus CHANGELOG.md. Der Lauf dauert etwa 25 Minuten. Schlägt ein Schritt fehl, wird
   nichts veröffentlicht: Fehler beheben und als neue Patch-Version taggen (den Tag hat F-Droid womöglich schon gesehen).
5. Prüfen, dass die Version unter Releases steht. Danach:
   - Google Play: App Bundle mit `eas build --platform android --profile production` und `eas submit`
     (oder hochladen in der Play Console), Text „Neu in dieser Version“ aus CHANGELOG.md.
   - App Store: `eas build --platform ios --profile production` und `eas submit`.
   - F-Droid und IzzyOnDroid holen sich die neue Version selbst (siehe unten).
6. Nach dem Release die Seiten prüfen, die die App erwähnen (mandari.de, Doku).

`node scripts/release.mjs --pruefen` prüft Version, Änderungsliste und Store-Texte; die CI macht das bei jedem Push.

Damit ein Tag nur noch durchläuft, was vorher schon grün war, baut der Workflow „Android“ auch ohne Tag, nur ohne zu
signieren und zu veröffentlichen: bei jeder Codeänderung auf `dev`, bei jedem Pull Request und montags auf `main`. Der
Montagslauf fängt Änderungen am Bauserver von F-Droid ab, bevor die nächste Version daran scheitert. Die beiden
Architekturen bauen gleichzeitig, ein Probebau dauert etwa 25 Minuten und kostet nichts (öffentliches Repository).

## Signieren

Die Release-Fassung baut ohne Signatur (`app.config.ts`, `releaseFuerAlleStores`). Die CI signiert danach mit dem
Release-Schlüssel aus den Repository-Secrets, nur mit `apksigner` und ohne `zipalign`: Die signierte APK darf sich
nur um die Signatur vom unsignierten Bau unterscheiden (siehe „Reproducible Builds“).

| Secret | Inhalt |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | Schlüsseldatei (PKCS12), Base64-kodiert |
| `ANDROID_KEYSTORE_PASSWORT` | Passwort der Schlüsseldatei und des Schlüssels |
| `ANDROID_KEY_ALIAS` | Alias des Schlüssels |

Die Schlüsseldatei selbst liegt nie im Repository. Geht sie verloren, kann niemand, der die App über GitHub oder
IzzyOnDroid installiert hat, noch ein Update einspielen. Sie gehört deshalb zusätzlich in die Sicherung.

Bei Google Play beim Einrichten „Eigenen App-Signaturschlüssel verwenden“ wählen und diesen Schlüssel hochladen. Dann
passen Updates aus Play und von GitHub zueinander. F-Droid verteilt unsere signierten APKs (Reproducible Builds), also
passen auch Updates von F-Droid und GitHub zueinander. Das Zertifikat (SHA-256) steht als `SCHLUESSEL_SHA256` in
`scripts/release.mjs` und im F-Droid-Bauplan (`AllowedAPKSigningKeys`).

Lokaler Probebau mit Testsignatur: `cd android && ./gradlew assembleRelease -Pmandari.testsignatur=true`.

## F-Droid

F-Droid baut jede App selbst aus dem Quelltext. Voraussetzungen, die die App erfüllt: freie Lizenz (AGPL), keine Google-Dienste, kein Tracking, kein Abhängigkeitsblock von Google in der APK,
Expo-Module aus dem Quelltext (`expo.autolinking.android.buildFromSource` in `package.json`), Store-Texte und Bilder
in `fastlane/metadata/android/`.

Aufnahme:

1. Konto auf gitlab.com anlegen.
2. Entweder einen Antrag stellen (https://gitlab.com/fdroid/rfp, Formular „Request for Packaging“), dann baut ein
   Freiwilliger den Plan. Oder schneller: https://gitlab.com/fdroid/fdroiddata forken, den Bauplan als
   `metadata/de.mandari.app.yml` hinzufügen und einen Merge Request stellen. Den Bauplan schreibt
   `node scripts/release.mjs --fdroid <Commit des Release-Tags>`, die letzte eingereichte Fassung liegt in
   [store/fdroid/de.mandari.app.yml](../store/fdroid/de.mandari.app.yml). Die Pipeline baut die App dort probeweise
   (in einer eigenen Kopie erst nach der Identitätsprüfung von GitLab).
3. Fragen der Prüfer beantworten und Fehler der Pipeline im Merge Request beheben. Den fertigen Hermes-Compiler
   behalten auch Jitsi Meet und Joplin in fdroiddata (`scanignore`); falls die Prüfer einen Bau aus dem Quelltext
   verlangen, kommt er als srclib aus https://github.com/facebook/hermes dazu.
4. Nach der Aufnahme erkennt F-Droid neue Versionen an den Tags `vX.Y.Z` und liest Version und `VERSION_CODE` aus
   `app.config.ts` (`UpdateCheckData`); die Nummern je Architektur rechnet es selbst (`VercodeOperation`). Bis eine
   Version im F-Droid-Katalog steht, vergehen nach dem Tag einige Tage. F-Droid vergleicht seinen Bau mit unseren APKs
   aus der GitHub-Veröffentlichung, die der Workflow nach dem Tag anlegt.
5. Für jede neue Version kopiert F-Droid den letzten Bauabschnitt aus fdroiddata und ändert nur Version und Commit.
   Ändert sich bei uns der Bau (NDK, Bauschritte, scanignore in `scripts/release.mjs`), meldet die F-Droid-Prüfung des
   Workflows „Android“ die Abweichung zum Plan in fdroiddata als Warnung mit Unterschied. Dann den neuen Plan per
   Merge Request in fdroiddata einreichen, bevor die Version getaggt wird.

Stand: Der erste Antrag (https://gitlab.com/fdroid/fdroiddata/-/merge_requests/62297, 14.12.2026) lief grün durch,
F-Droid will aber erst eine Wartungsgeschichte des App-Repositorys sehen: wieder öffnen, wenn es einige Monate gepflegt
ist (frühestens März 2027). Store-Fotos mit deutscher Oberfläche liegen unter `de-DE`, nicht unter `en-US`.

Die F-Droid-Prüfung ([scripts/fdroid-pruefung.sh](../scripts/fdroid-pruefung.sh)) führt dieselben Prüfungen aus wie die
Pipeline von fdroiddata: `fdroid lint`, `fdroid rewritemeta` (Format), Schema, Git-Weiterleitungen und zum Tag
`fdroid checkupdates`. Ein Fehler im Bauplan fällt so in unserer CI auf und nicht erst bei GitLab, wo jeder Lauf eine
halbe Stunde dauert und gegen das Kontingent des Kontos zählt.

### Reproducible Builds

F-Droid baut jede Version selbst und vergleicht das Ergebnis mit unserer signierten APK (`binary` im Bauplan). Sind
beide bis auf die Signatur gleich, verteilt F-Droid unsere APK mit unserer Signatur; sonst verteilt es diese Version
nicht. Damit beide gleich ausfallen, baut unser Workflow „Android“ genauso wie F-Droid
([scripts/fdroid-bau.sh](../scripts/fdroid-bau.sh)): im Bauserver-Abbild `registry.gitlab.com/fdroid/fdroidserver:
buildserver-trixie`, mit fdroidserver und demselben Bauplan, im selben Verzeichnis `/home/vagrant/build/de.mandari.app`,
mit Java 21. Was den Bau verändert (Node-Version, Gradle, Abbild, fdroidserver), ändert sich deshalb für beide Seiten
gleich. Neue Versionen von fdroidserver und dem Abbild übernehmen wir aus dem Auftrag „fdroid build“ in
https://gitlab.com/fdroid/fdroiddata/-/blob/master/.gitlab-ci.yml.

Prüfen ohne Veröffentlichung: Die SHA-256-Summen der unsignierten APKs eines Probebaus (Artefakte `apk-<Architektur>`)
mit dem Bau der F-Droid-Pipeline für denselben Commit vergleichen (Artefakt `tmp/de.mandari.app_<versionCode>.apk`).

Vor dem Veröffentlichen startet ein Rauchtest ([scripts/rauchtest.sh](../scripts/rauchtest.sh)) die arm64-APK aus
dem Bau im Emulator (Android 11, x86_64 mit ARM-Übersetzung) und prüft, dass sie nach 30 Sekunden noch läuft und nicht
abgestürzt ist. Bildschirmfoto, Oberfläche und Log liegen im Artefakt `rauchtest`.

IzzyOnDroid (eigene Quelle in F-Droid-Apps wie Neo Store oder Droid-ify) übernimmt statt eines eigenen Baus die
signierte APK aus den GitHub-Veröffentlichungen und ist deshalb in wenigen Tagen erreichbar. Antrag als Issue unter
https://gitlab.com/IzzyOnDroid/repo. Die Grenze liegt dort bei etwa 30 MB je APK; seit 1.1.2 gibt es eine APK
je Architektur.

## Größe der APK

Die APK soll unter 30 MB bleiben (Grenze bei IzzyOnDroid). Was sie klein hält:

- Native Bibliotheken liegen komprimiert im APK (`useLegacyPackaging` in `app.config.ts`).
- Icons kommen einzeln aus `src/ui/icons.ts`, Inter-Schnitte einzeln; ESLint verbietet die Paketeinstiege, die alle
  1.700 Icons oder alle 18 Schnitte mitbrächten.
- Tab-Symbole unter Android sind Vektorgrafiken aus Lucide, keine Symbolschrift.
- Nur Pakete, die der Code nutzt: Ein Expo-Paket bringt seinen nativen Teil für jede Architektur mit, auch ungenutzt.

Prüfen: die APKs aus den Artefakten eines Probebaus laden (Actions, „Android“; von Hand mit „Run workflow“).
Mit beiden Architekturen in einer APK waren es seit 1.1.1 rund 24 MB, je Architektur sind es weniger.
