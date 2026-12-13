# mandari App

Native App von mandari für Android und iOS, Telefon und Tablet: Ratsinformationen der eigenen Kommune und, nach der
Anmeldung, die Arbeit der eigenen Fraktion aus mandari Work. Alles, was die App zeigt, liegt auf dem Gerät und bleibt
ohne Netz lesbar.

Die App ist ein reiner Client der mandari-Schnittstelle: OParl 1.1 mit `kommparl:`-Erweiterungen für die Ratsdaten,
`/api/mandari/v1/work/…` für Work, OpenID Connect mit PKCE für die Anmeldung. Ein eigenes Backend hat sie nicht.
Konzept und Entscheidungen: [docs/KONZEPT.md](docs/KONZEPT.md). Epic: mandariOSS/mandari#113.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `src/app/` | Bildschirme (Expo Router, dateibasiert); `(tabs)` mit Start, Sitzungen, Vorgänge, Suche, Mehr |
| `src/navigation/` | NativeTabs auf Telefon und iPad; eigene adaptive Navigation für Android-Tablet und Web (unten, Schiene ab 600 dp, Seitenleiste ab 1200 dp) |
| `src/screens/` | Inhalte, die mehrere Tabs teilen (Sitzung, Tagesordnungspunkt, Vorlage, Gremium, Work) |
| `src/data/` | SQLite mit FTS5 (`expo-sqlite`), Schema, Abfragen, Einstellungen |
| `src/sync/` | Abgleich je Kommune über `modified_since`, Ausgang mit `Idempotency-Key`, Dateien offline, Hintergrundabgleich |
| `src/api/` | HTTP mit ETag und Wiederholung, OParl, Work; Typen aus `openapi.json` (`npm run schnittstelle`) |
| `src/auth/` | Anmeldung, Tokens im Schlüsselbund bzw. Keystore, App-Sperre |
| `src/design/`, `src/ui/` | Tokens (mandari, KERN), Theme hell und dunkel, Bausteine |
| `store/` | Store-Texte, Datenschutzangaben, Entwurf für F-Droid, offene Punkte |
| `fastlane/metadata/android/` | Texte, Bildschirmfotos und Änderungslisten für F-Droid und die Stores |

## Entwickeln

Node 24, dann:

```bash
npm install
npm run web          # schnellster Weg: im Browser (react-native-web)
npm run android      # Entwicklungs-Build auf Emulator oder Gerät (Android SDK nötig)
npm run ios          # nur auf macOS
```

Lokale Android-Builds unter Windows brauchen CMake ab 3.31 (mit Ninja 1.12), sonst bricht der C++-Teil am
Pfadlimit von 260 Zeichen ab („Filename longer than 260 characters“). Lange Pfade müssen in Windows eingeschaltet sein
(`LongPathsEnabled`). Nach `npx expo prebuild` in `android/local.properties` eintragen:

```properties
cmake.dir=C\:/Pfad/zum/Android/sdk/cmake/3.31.6
```

EAS baut unter Linux bzw. macOS und braucht das nicht.

Vor jedem Commit:

```bash
npm run typecheck && npm run lint && npm test
node scripts/store-laengen.mjs   # wenn store/texte.de.md geändert wurde
```

Der Server ist in der App wählbar (Vorgabe `https://mandari.de`). Für eine lokale Installation von mandari dort die
eigene Adresse eintragen; die Anmeldung braucht dann einen öffentlichen OIDC-Client `de.mandari.app` mit der
Redirect-URI `de.mandari.app:/oauth/callback` (siehe `docs/schnittstelle/anmeldung.md` im mandari-Repo).

## Release

Alle zwei Wochen, mittwochs nach dem mandari-Release. Ablauf, Signatur und F-Droid stehen in
[docs/RELEASE.md](docs/RELEASE.md), die Änderungen in [CHANGELOG.md](CHANGELOG.md). Ein Tag `vX.Y.Z` baut die
signierte APK in GitHub Actions; App Bundle und iOS laufen über EAS (`eas.json`). Was vor dem ersten Store-Eintrag
noch offen ist, steht in [store/README.md](store/README.md).

## Lizenz

AGPL-3.0-or-later, wie mandari.
