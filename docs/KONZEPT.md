# mandari App – Konzept

Stand: 12.12.2026 · Epic mandariOSS/mandari#113 (Bürger-App und Mandatsträger-Modus), Teil-Issue #111

Die mandari App bringt Ratsinformationen und die Fraktionsarbeit als echte native App auf Smartphone und Tablet,
für iOS und Android. Sie ist ein reiner Client der gemeinsamen mandari-Schnittstelle (OParl 1.1, `kommparl:`,
`/api/mandari/v1/…`, OpenID Connect). Was sie anzeigt, liegt auf dem Gerät und bleibt ohne Netz lesbar.

## 1. Wer die App benutzt und wofür

**Bürgerinnen und Bürger** wählen ihre Kommune und sehen, was im Rat und in den Ausschüssen ansteht: Sitzungen mit
Tagesordnung, Vorlagen mit Beratungsfolge, Gremien, Dokumente. Sie merken sich Vorgänge und finden sie offline wieder.
Ein Konto brauchen sie nicht.

**Mandatsträgerinnen und Mandatsträger** melden sich mit ihrem mandari-Konto an. Dazu kommen Termine und
Fraktionssitzungen ihrer Organisation, Anträge, Aufgaben und Zu- oder Absagen. Sitzungsunterlagen laden sie vorab auf
das Gerät und lesen sie im Zug, im Sitzungssaal oder im Funkloch.

Die eine App deckt beide Gruppen ab. Der Mandatsbereich erscheint erst nach der Anmeldung; an der Navigation ändert
sich dadurch nichts (Tabs verschwinden oder erscheinen nie, Apple HIG „Tab bars“).

## 2. Was bestehende Rats-Apps zeigen

Verbreitete Apps für Ratsinformationen und Sitzungsmappen bieten Offline-Mappen und Markierungen. In öffentlichen
Store-Bewertungen wünschen sich Nutzerinnen und Nutzer vor allem Notizen, die nicht verloren gehen, eine vertraute
Bedienung, eine bessere Suche und Barrierefreiheit (Stand 12.12.2026). Android und das Smartphone sind oft
zweitrangig. Daraus folgen unsere Schwerpunkte: Notizen gehen nie verloren, Android und iOS sind gleichwertig, die
Suche funktioniert offline über alle gespiegelten Daten, und die App folgt den Konventionen der Plattform.

## 3. Technik

### Entscheidung: React Native mit Expo

| Kriterium | React Native + Expo SDK 58 | Flutter 3.50 | Compose Multiplatform 1.13 |
|---|---|---|---|
| Oberfläche | native Bedienelemente der Plattform | eigener Renderer | iOS mit eigenem Renderer |
| Sprache | TypeScript wie das Web-Frontend | Dart | Kotlin |
| Typen aus OpenAPI | direkt aus `docs/schnittstelle/openapi.json` | Generator für Dart | Generator für Kotlin |
| iOS bauen ohne Mac | EAS Build in der Cloud | Cloud-CI | macOS-CI |
| Updates ohne Store | expo-updates, selbst hostbar | nur über Dritte | nein |

React Native zeichnet mit den Bausteinen der Plattform: Tab-Leiste mit Liquid Glass unter iOS 26, Material-Navigation
unter Android, Systemblätter, Systemschrift in den Leisten, VoiceOver und TalkBack über die nativen Schnittstellen.
Expo ist die von React Native empfohlene Grundlage und baut iOS ohne eigenen Mac. Die frühere Wahl aus #110 hält damit
der unabhängigen Prüfung stand. Capacitor und Ionic sind Web-Hüllen und scheiden aus (App Review 4.2).

Stand der Pakete: Expo SDK 58.1, React Native 0.88.2, React 19.3, Expo Router 58.1, TypeScript 6, React Compiler an.

### shadcn/ui in der App?

shadcn/ui selbst läuft nur im Browser, weil es auf DOM-Primitiven (Radix, Base UI) aufbaut; eine „Version 2“ gibt es
nicht, aktuell ist die CLI 4.24. Übertragbar ist das Prinzip: Komponenten liegen als eigener Quelltext im Projekt, mit
Varianten statt Konfigurationsflut, auf gemeinsamen Tokens. Genau so ist `src/ui/` aufgebaut. Der React-Native-Port
react-native-reusables und Tailwind-Laufzeiten (Uniwind, NativeWind 5 als Release-Kandidat) haben wir geprüft und
bewusst nicht übernommen: Die App braucht wenige, gut zugängliche Bausteine, und `StyleSheet` mit typisierten Tokens
ist ohne Build-Magie, schnell und auf allen Plattformen gleich. Die Tokens tragen dieselben Namen wie im Web, damit
beide später aus einer Quelle entstehen können.

### Aufbau

```
src/app/            Bildschirme (Expo Router, Dateien = Routen)
src/api/            Client der gemeinsamen Schnittstelle: OParl, Work, Befehle, Fehler nach RFC 9457
src/auth/           OpenID Connect mit PKCE, Token-Ablage, App-Sperre
src/data/           SQLite-Spiegel, Migrationen, Abfragen, Volltextsuche
src/sync/           Abgleich je Kommune, Ausgangswarteschlange (Befehle), Dateiablage
src/design/         Tokens, Themes (hell/dunkel, Bürger/Mandat), Typografie
src/ui/             Bausteine: Text, Button, Zeile, Abschnitt, Hinweis, Status, Beschreibungsliste …
src/features/       fachliche Bausteine (Sitzung, Tagesordnung, Vorlage, Aufgabe …)
```

### Offline zuerst

Die App liest **immer** aus der lokalen Datenbank (expo-sqlite mit FTS5). Netzabrufe schreiben in diese Datenbank,
die Ansichten aktualisieren sich danach von selbst. Jede Ansicht zeigt ehrlich, wie aktuell sie ist („Stand 08:14“,
„offline“, „wird abgeglichen“).

- **Abgleich je Kommune** über die OParl-Listen mit `modified_since` (funktioniert für alle angebundenen Kommunen).
  Erstabgleich: Gremien vollständig, Sitzungen und Vorlagen der letzten Monate. Danach nur noch Änderungen seit dem
  letzten Stand, gelöschte Objekte (Tombstones) werden entfernt. Wo der kommParl-Änderungsfeed eingeschaltet ist,
  nutzt die App ihn später mit Cursor (`OPARL_CHANGES_ENABLED`, in Produktion noch aus).
- **Schonend:** höchstens ein Abruf zur Zeit, Pause bei 429 nach `Retry-After`, bedingte Abrufe mit `ETag`.
- **Dateien** (Vorlagen, Einladungen, Niederschriften) lädt die App auf Wunsch oder für „Offline verfügbar“
  markierte Sitzungen ins App-Verzeichnis und prüft sie gegen `mandari:sha256`.
- **Suche** läuft lokal über FTS5 auf Titeln, Aktenzeichen, Tagesordnungspunkten und Gremien, also auch offline.
- **Schreiben** (Zu-/Absage, Aufgabe erledigt, Notiz) geht in eine Ausgangswarteschlange: Eintrag mit
  `Idempotency-Key`, lokale Änderung sofort sichtbar, Versand der Reihe nach, sobald Netz und Anmeldung da sind.
  Konflikte (409/412) erscheinen als Hinweis am Objekt, nichts wird stillschweigend verworfen.
- **Notizen** zu Tagesordnungspunkten und Vorlagen speichert die App zuerst auf dem Gerät. Mit Work-Konto lassen sie
  sich als private Notiz an den TOP senden (`work.agenda_private_note.save`).

### Anmeldung und Sicherheit

- OpenID Connect des mandari-Servers, Code-Ablauf mit PKCE (S256), öffentlicher Client ohne Secret, Systembrowser
  (ASWebAuthenticationSession bzw. Custom Tabs). Rückweg über das eigene Schema `de.mandari.app:/oauth/callback`
  nach RFC 8252; dafür erweitert PR „OIDC: Redirect für native Apps“ die Prüfung im Backend.
- **Jede Anmeldung neu:** Die App verlangt `prompt=login`, auch wenn der Browser noch angemeldet ist: Passwort oder
  Passkey und, falls für das Konto eingerichtet, der zweite Faktor. Schreiben in Work verlangt den zweiten Faktor
  immer (geschützter Scope, prüft der Server). Die neue Anmeldung erzwingt der Server: mandari führt bei
  `prompt=login` zur Anmeldeseite. `max_age` (zehn Minuten) sorgt dafür, dass `auth_time` im ID-Token steht. Daran
  prüft die App zusätzlich das Alter der Anmeldung: Zwischen ihr und der Ausstellung des ID-Tokens (`iat`) liegt
  höchstens die Dauer des Ablaufs, vom Öffnen der Anmeldeseite bis zum Eingang der Tokenantwort (nie mehr als
  `max_age`), plus fünf Sekunden für das Runden. Ein Server, der `prompt=login` nicht beachtet, könnte damit nur eine
  Anmeldung kurz vor dem Ablauf wiederverwenden: höchstens so lange davor, wie die Tokenantwort nach ihrer Ausstellung
  bis zur App brauchte (ein Abruf bricht nach 30 Sekunden ab), plus fünf Sekunden. Unter iOS läuft die Anmeldung in
  einer flüchtigen Browsersitzung (`preferEphemeralSession`), danach bleibt dort keine Sitzung zurück.
- **Prüfungen** (`src/auth/pruefung.ts`): Serveradressen nur über https (`http://` wird zu `https://`). Aussteller und
  alle Anmeldeadressen der Discovery müssen über https auf demselben Host liegen wie der gewählte Server. Die Antwort
  der Anmeldeseite muss `iss` tragen, wenn der Server es zusagt (RFC 9207). Das ID-Token ist Pflicht und muss
  Aussteller, Empfänger (`aud`, bei mehreren `azp`), Ablauf, `nonce` und `auth_time` dieser Anmeldung tragen
  (siehe oben: Alter höchstens die Dauer des Ablaufs bis zur Tokenantwort, nie mehr als `max_age`, plus fünf
  Sekunden); es kommt über TLS vom Token-Endpunkt des geprüften Servers, die Signatur prüft die App deshalb nicht
  (OIDC Core 3.1.3.7). Antworten mit Zugangsdaten und die Discovery nimmt sie nur von dessen Ursprung an: Leitet der
  Server woandershin weiter, verwirft sie die Antwort. Passt etwas nicht, verwirft die App die eben erhaltenen Tokens
  und bittet den Server, sie zu widerrufen, sofern er dafür eine Adresse nennt. Gelingt das nicht, gelten sie bis zu
  ihrem Ablauf weiter, die App nutzt sie aber nicht.
- **Zwei Berechtigungsstufen:** Lesen (`work:lesen`, `ratsdaten:lesen`, `session:lesen`) gilt bis zu 90 Tage.
  Schreiben in Work (`work:schreiben`) ist ein geschützter Scope mit zweitem Faktor und höchstens sieben Tagen; die
  App fordert ihn erst an, wenn jemand etwas ändern will, und hält ihn getrennt vom Lese-Token. Läuft er ab, bleibt
  die App lesbar und fragt beim nächsten Ändern neu.
- Refresh-Tokens liegen im Schlüsselbund bzw. Keystore (expo-secure-store, nur dieses Gerät), Access-Tokens nur im
  Speicher. Abmelden widerruft die Tokens am Server und löscht alle Work-Daten vom Gerät.
- **Angemeldet bleiben:** Refresh-Tokens rotieren, ein zweimal benutztes beendet die ganze Kette. Die App erneuert je
  Stufe nur einmal zur Zeit, wiederholt eine Erneuerung nie von selbst und meldet nur ab, wenn der Server die Kette
  ausdrücklich beendet (`invalid_grant`, `invalid_client`, `unauthorized_client`); Netz- und Serverfehler lassen sie
  stehen. Der Server erneuert nur Ketten mit bekanntem Anmeldezeitpunkt; da jede Anmeldung frisch ist, kennt er ihn
  immer (bis 1.1.2 lieferte eine ältere Browsersitzung ohne gemerkten Zeitpunkt eine Kette, die nach 15 Minuten
  endete, der Grund, warum die App nach dem Schließen abgemeldet war).
- **App-Sperre** mit Face ID, Touch ID oder Fingerabdruck (abschaltbar), **Sichtschutz** im App-Umschalter für den
  Mandatsbereich.
- Keine Tracking- oder Analyse-SDKs, keine Werbe-ID, keine Inhalte bei Dritten. Absturzberichte nur selbst gehostet
  (später).
- Nichtöffentliche Sitzungsunterlagen zeigt die App noch nicht. Sie hängt an keiner bestimmten Quelle dafür: Die
  nichtöffentliche Ausgabe #565 geht in heutiger Fassung nicht in Betrieb, die Quelle folgt nach dem Piloten
  kommParl 2.0 (Stand 12.12.2026). Der Abgleich liest über die Schicht in `src/api/` und `src/sync/`; eine neue
  Quelle kommt dort als weiterer Leser dazu, ohne Bildschirme zu ändern. Voraussetzung bleibt, dass die
  Körperschaft die Offline-Ablage erlaubt (#761). Dann zusätzlich SQLCipher für die Datenbank und die
  Exportangaben für Apple; bis dahin nutzt die App nur die Verschlüsselung der Plattform.

### Datensparsamkeit

Personen zeigt die App nur so, wie die Schnittstelle sie liefert (laufendes Amt, keine Fotos, keine Kontaktdaten,
siehe `insight_core/services/personen_sichtbarkeit.py`). Die App fragt keine Standortfreigabe ab; die Kommune wird über
Suche nach Name oder Gemeindeschlüssel gewählt.

## 4. Gestaltung

### Grundsätze

Die App wirkt wie mandari im Web, folgt aber den Regeln der Plattform statt Web-Mustern: keine Hover-Zustände, kein
Hamburger-Menü als Hauptnavigation, keine Textlink-Reihen. Rahmen klein, Inhalt groß. Gegliedert wird wie in den
System-Apps (Einstellungen, Kalender, Mail): **Gruppen** mit runden Ecken auf einem hellgrauen Seitengrund, die
Überschrift darüber. Eine Ebene, keine Kästen in Kästen. Status steht als Punkt mit Text, nie als bunte Pille.
Hinweise erscheinen nur, wenn man etwas tun kann.

**Eine Ansicht, eine Frage** (Überarbeitung 12.12.2026 nach Svens Durchsicht: „sperrig, Texte zu groß, zu viel auf
einmal“). Oben steht nur, was man zum Verstehen braucht: Art, Titel und Stand. Fachangaben wie Aktenzeichen und
Datum der Vorlage stehen unten unter „Details“. Aktionen (Merken, Teilen, Browser) sitzen rechts in der Kopfleiste,
die Kopfleiste selbst trägt keinen zweiten Titel. Inhaltslisten zeigen keine Pfeile, nur Menülisten (Mehr, Konto).

Prägend sind die **Tagesordnung** (TOP-Nummer in einer schmalen, leisen Spalte, Titel höchstens drei Zeilen, darunter
nur das Ergebnis) und die **Beratungsfolge als Zeitleiste** (Punkt je Gremium, grün für beschlossen, rot für
abgelehnt, hohl für angesetzt). Sitzungen tragen links eine kleine **Datumskachel** (Wochentag, Tag) auf der
Akzentfläche.

### Was wir aus KERN übernehmen

KERN (kern-ux.de, Version 2.10, ab 2027 Produkt des IT-Planungsrats) ist ein Web-Standard ohne Vorgaben für native
Apps. Übernommen werden die Prinzipien und Muster, nicht die Optik einer Behördenseite:

- semantische Tokens nach Aufgabe (Aktion, Rückmeldung, Fläche, Linie) statt Farbnamen
- Rückmeldefarben immer als Paar aus Text- und Flächenfarbe, nie Farbe allein
- Hinweis (Alert) mit Titel, Text und höchstens einer Aktion
- Beschreibungsliste für Metadaten (Aktenzeichen, Art, Datum, Federführung)
- Aufgabenliste für mehrschrittige Abläufe (Anmeldung, Offline-Mappe)
- deutlich sichtbarer Fokusrahmen für die Bedienung per Tastatur (iPad, Android-Tablet)
- Beschriftung über dem Feld, Fehler als Text darunter, klare Sprache

Nicht übernommen: Kopfzeile und Dachmarke (öffentlichen Stellen vorbehalten), Fira Sans, das KERN-Blau, 18-px-Webtext.

### Tokens

| Token | Hell | Dunkel |
|---|---|---|
| Seitengrund (hinter Gruppen) | `#f2f3f6` | `#0d1320` |
| Gruppe (Karte auf dem Grund, Listen) | `#ffffff` | `#1a2231` |
| Fläche Inhalt | `#ffffff` | `#111827` |
| Fläche grau (Segmente, Suchfeld) | `#eef0f4` | `#182131` |
| Fläche erhöht (Blätter) | `#ffffff` | `#1f2937` |
| Text | `#1f2430` | `#f3f4f6` |
| Text sekundär | `#535a68` | `#a3aab6` |
| Text leise | `#636b7a` | `#8f97a5` |
| Linie | `#e4e7ec` | `#2d3748` |
| Feldrand (≥ 3 : 1) | `#7d8595` | `#6b7280` |
| Akzent Mandat (Indigo) | `#4f46e5` | `#a5b4fc` |
| Akzent Bürger (Grün) | `#17703f` | `#86d6a4` |
| Zustimmung / Erfolg | `#13743a` auf `#e7f5ec` | `#4ade80` auf `#0f2a1b` |
| Ablehnung / Fehler | `#b91c1c` auf `#fdecec` | `#f87171` auf `#3a1414` |
| Warnung | `#a14a07` auf `#fff4e5` | `#fbbf24` auf `#33240a` |
| Information | `#1d4ed8` auf `#e8effd` | `#93b4fb` auf `#16233f` |

Alle Textfarben erreichen mindestens 4,5 : 1 auf beiden Flächen. Der Akzent richtet sich nach dem Bereich: Grün im
öffentlichen Teil wie das Bürgerportal, Indigo im Mandatsbereich wie Work.

Schrift: Inter (wie im Web) für Inhalte, die Systemschrift in den nativen Leisten. Inter wirkt durch die große
x-Höhe etwa eine Stufe größer als SF Pro und Roboto, deshalb liegen die Größen eine Stufe unter den Systemvorgaben.
Größen in pt/dp, sie wachsen mit der Schriftgröße des Systems: Titel 20/26 halbfett, Abschnitt 15/20 halbfett,
Zeile 15/20 mittel, Text 15/21, Lesetext 15/23, Meta 13/18, klein 12/16; nur die Einrichtung hat eine große Frage
26/32. Abstände im 4er-Raster, Rand 16 auf dem Smartphone und 24 ab Tablet-Breite. Zielflächen mindestens 44 pt
bzw. 48 dp. Radius: Gruppen 14, Knöpfe rund (Material 3, iOS), Felder 12. Schatten nur bei Systemblättern. Icons:
Lucide im Inhalt, SF Symbols und Material Symbols in den nativen Tabs.

### Navigation

| Fensterbreite | iOS | Android |
|---|---|---|
| unter 600 dp (Smartphone) | native Tab-Leiste unten | native Navigationsleiste unten |
| 600–840 dp | native Tab-Leiste oben (iPadOS) | Navigation Rail am Rand |
| ab 840 dp | wie oben, Liste und Detail nebeneinander | Seitenleiste, Liste und Detail nebeneinander |

Fünf feste Tabs: **Start**, **Sitzungen**, **Vorgänge**, **Suche**, **Mehr**.

- *Start:* nächste Sitzungen der gemerkten Kommunen, neue Vorlagen, Gemerktes; angemeldet zusätzlich offene
  Aufgaben, nächste Termine und die nächste Fraktionssitzung.
- *Sitzungen:* Ratssitzungen nach Tagen, Filter nach Gremium; angemeldet zusätzlich Fraktionssitzungen und Termine.
- *Vorgänge:* Vorlagen der Kommune; angemeldet zusätzlich die Anträge der Organisation.
- *Suche:* lokal und offline über alles Gespiegelte.
- *Mehr:* Gremien, Aufgaben, Gemerktes, Offline-Speicher, Kommunen, Konto, Einstellungen, Über die App.

Die Spaltenaufteilung folgt der Fensterbreite, nicht dem Gerät (iPadOS 26 skaliert Fenster frei, Android ignoriert ab
600 dp Orientierungssperren). Die Sitzung auf dem Tablet zeigt links die Tagesordnung und rechts den gewählten Punkt
mit Vorlage und Dokumenten.

## 5. Umfang Version 1.0

1. Einrichtung: Server (Vorgabe mandari.de, eigene Installationen möglich), Kommune suchen und merken, optional
   anmelden
2. Start, Sitzungen mit Tagesordnung und Dokumenten, Tagesordnungspunkt, Vorlage mit Beratungsfolge, Gremium
3. Offline-Spiegel je Kommune, Dateien offline, „Offline verfügbar“ je Sitzung, Speicherübersicht
4. Volltextsuche offline
5. Merkliste und eigene Notizen zu Tagesordnungspunkten und Vorlagen
6. Mandatsbereich: Organisationen, Termine mit Zu-/Absage, Fraktionssitzungen mit Tagesordnung und Rückmeldung,
   Anträge lesen, Aufgaben mit Erledigt-Haken, Notiz an Work senden
7. PDF-Ansicht in der App, auch offline
8. Hell und dunkel nach Systemeinstellung, Dynamic Type, VoiceOver und TalkBack, Tastaturbedienung auf Tablets
9. App-Sperre, Sichtschutz, Abmelden mit Löschen
10. Deutsch; Texte zentral, damit weitere Sprachen folgen können

Später: Push als inhaltsleerer Anstoß (#109, Backend fehlt), Benachrichtigungen aus Work lesen (Schnittstelle fehlt),
Vorbereitung und geteilte Notizen lesen (Schnittstelle fehlt), Markierungen im PDF, nichtöffentliche Mappen,
Abstimmung am eigenen Gerät (#141), F-Droid-Variante mit UnifiedPush.

## 6. Was das Backend dafür braucht

| Baustein | Stand |
|---|---|
| OParl-Aggregator, Listen mit `modified_since`, ETag, CORS | vorhanden |
| Work lesen (`/api/mandari/v1/work/…`) | vorhanden |
| Work-Befehle (Aufgabe, Zu-/Absage, Notiz) mit `Idempotency-Key` | vorhanden |
| OIDC-Anbieter mit PKCE, öffentliche Clients | vorhanden, in Produktion an |
| Redirect auf das eigene Schema der App (RFC 8252) | vorhanden seit mandari 0.15.2 (mandari#1895) |
| Client der App registrieren | in Produktion angelegt (12.12.2026); eigene Installationen: `manage.py oidc_anwendung anlegen --client-id de.mandari.app …` |
| Benachrichtigungen, Vorbereitung, Notizen lesen | fehlt, Folge-Issues |
| Push-Geräte | fehlt (#109) |
| Kontolöschung als Web-Seite für die Stores | fehlt, vor Store-Start nötig |
| `assetlinks.json` / `apple-app-site-association` | fehlt, nach Anlage der Store-Konten |

## 7. Prüfung

- TypeScript streng, ESLint (Expo), Unit-Tests mit jest-expo für Abgleich, Warteschlange, Suche und API-Client
- Durchgang der Oberfläche im Browser (react-native-web) bei 390, 820 und 1280 px, hell und dunkel
- Durchgang auf Android-Emulatoren (Pixel 9, Pixel Tablet, API 36), Screenshots für die Stores
- Vor dem Store-Start: BITV-Test (App) durch eine externe Prüfstelle, Durchgang mit VoiceOver auf einem iPhone

## 8. Store

- Kennung `de.mandari.app` auf beiden Plattformen, Version 1.0.0
- iOS: iPhone und iPad (`supportsTablet`), keine Vollbildpflicht, Privacy Manifest, keine Tracking-Angaben,
  `ITSAppUsesNonExemptEncryption = false` (nur HTTPS und Plattformverschlüsselung)
- Android: targetSdk 36, Edge-to-Edge, Predictive Back, keine überflüssigen Berechtigungen, App-Backup ausgeschlossen
- EAS-Profile `development`, `preview` und `production`; Store-Texte und Screenshots unter `store/`
- Offen bei mandari: Organisationskonten bei Apple (D-U-N-S, EU-Händlerstatus) und Google Play, Expo-Konto,
  Demo-Zugang für die App-Prüfung, Datenschutzhinweise der App auf mandari.de
