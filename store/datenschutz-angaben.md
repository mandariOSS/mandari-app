# Datenschutzangaben für die Stores

Grundlage: was die App tatsächlich tut (Stand Version 1.0.0). Bei jeder neuen Funktion, die Daten sendet, hier und im
Privacy Manifest (`app.config.ts`, `ios.privacyManifests`) nachziehen.

## Was die App sendet und speichert

| Was | Wohin | Wann |
|---|---|---|
| Abrufe der Ratsdaten (OParl) | gewählter mandari-Server (Vorgabe mandari.de) | immer; ohne Konto, ohne Kennung |
| Anmeldung (OpenID Connect mit PKCE) | mandari-Server im Systembrowser | nur wer sich anmeldet |
| Name und E-Mail-Adresse aus dem Konto | kommt vom Server, liegt auf dem Gerät | nur angemeldet |
| Zu- und Absagen, erledigte Aufgaben, Notizen an die Fraktion | mandari-Server (Work) | nur angemeldet, nur auf Aktion der Person |
| Merkliste und eigene Notizen | nur auf dem Gerät | immer |
| Tokens | Schlüsselbund (iOS) bzw. Keystore (Android), nur dieses Gerät | nur angemeldet |

Keine Werbe-ID, kein Tracking, keine Analyse- oder Absturzdienste, keine Standortabfrage, keine Kontakte, kein Mikrofon,
keine Kamera. Android-Sicherung ist ausgeschlossen (`allowBackup: false`). Abmelden widerruft die Tokens und löscht die
Work-Daten vom Gerät.

## App Store: App-Datenschutz

**Datenerhebung: Ja.** Nur bei angemeldeter Nutzung, mit der Identität verknüpft, nicht für Tracking:

| Datentyp | Zweck |
|---|---|
| Kontaktinformationen › Name | App-Funktionalität |
| Kontaktinformationen › E-Mail-Adresse | App-Funktionalität |
| Nutzerinhalte › Andere Nutzerinhalte (Notizen an die Fraktion, Zu- und Absagen) | App-Funktionalität |

Tracking: Nein. Alle anderen Kategorien: nicht erhoben. Das deckt sich mit dem Privacy Manifest in `app.config.ts`.

## Google Play: Datensicherheit

| Frage | Antwort |
|---|---|
| Erhebt oder teilt die App Daten der erforderlichen Typen? | Ja |
| Werden alle Daten bei der Übertragung verschlüsselt? | Ja (nur HTTPS) |
| Können Nutzer das Löschen ihrer Daten anfordern? | Ja, Adresse: Seite zur Kontolöschung (siehe offene Punkte) |
| Geteilte Daten | keine |

Erhobene Daten:

| Kategorie › Typ | Erforderlich oder optional | Zweck | Flüchtig verarbeitet |
|---|---|---|---|
| Personenbezogene Daten › Name | optional (nur mit Anmeldung) | App-Funktionen, Kontoverwaltung | nein |
| Personenbezogene Daten › E-Mail-Adresse | optional (nur mit Anmeldung) | App-Funktionen, Kontoverwaltung | nein |
| Personenbezogene Daten › Nutzer-IDs | optional (nur mit Anmeldung) | App-Funktionen, Kontoverwaltung | nein |
| App-Aktivitäten › Andere von Nutzern erstellte Inhalte | optional (nur mit Anmeldung) | App-Funktionen | nein |

Nicht erhoben: Standort, Finanzdaten, Gesundheit, Nachrichten, Fotos und Videos, Audio, Dateien, Kalender, Kontakte,
Web-Browsing, App-Infos und -Leistung, Geräte-IDs.

## Kontolöschung

Die App legt keine Konten an; Konten entstehen auf mandari.de. Die Pflicht zur Löschung in der App (Apple 5.1.1(v),
Google „Account deletion“) greift deshalb nicht. Für den Datensicherheitsbogen braucht Google trotzdem eine Webseite,
auf der steht, wie man Konto und Daten löschen lässt. Diese Seite gibt es noch nicht (siehe `store/README.md`).
