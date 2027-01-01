# SKNews

Persönliches News-Dashboard für World of Warcraft (inkl. eigener Charaktere), Tesla, SpaceX, Aktien und Crypto. Es sortiert die News danach, was dich interessiert, und lernt aus deinen Bewertungen.

## So funktioniert es

- **Sammler** (`collector/collect.py`): läuft stündlich als GitHub Action. Er liest `config/interests.json` und holt
  - RSS/Atom-Feeds (bei normalen Webseiten wird der Feed automatisch gesucht),
  - Google-News-Ergebnisse für jeden Suchbegriff,
  - Raider.io-Daten für deine WoW-Charaktere (M+-Wertung, Itemlevel, Raid-Fortschritt; jede Änderung wird zu einer Meldung),
  - neue Videos deiner YouTube-Kanäle (siehe unten).

  Ergebnis landet in `docs/data/`. Artikel älter als 14 Tage fallen raus.

  GitHubs stündlicher Zeitplan läuft in der Praxis nur etwa alle 5 Stunden. Deshalb stößt SK (Repo `sk-ki-os`) den Workflow jede Stunde selbst an (`workflow_dispatch`), sobald dort `SKNEWS_TOKEN` gesetzt ist; der Zeitplan bleibt als Rückfall.
  Pro Thema filtern `exclude` (reguläre Ausdrücke auf den Titel) unerwünschte Artikel heraus, `keep` übergeht den Filter, z. B. WoW ohne „Forever“/Classic, aber mit Midnight.
- **Dashboard** (`docs/index.html`): statische Seite unter https://news.skzone.de (Cloudflare Pages, die Action lädt `docs/` nach jedem Lauf hoch). Oben steht, wie alt die Daten sind (gelb ab 2 Stunden, rot ab 12 Stunden). Ranking = Frische × Themen-Gewicht + Treffer deiner Suchbegriffe + gelernte Gewichte aus deinen Bewertungen (+ / −, gelesen, ausgeblendet). Bei jedem Artikel steht, warum er oben ist.
- **Lernen und Anpassen**: Neue Begriffe, URLs, Charaktere und Themen gibst du direkt im Dashboard ein. Mit einem GitHub-Token (Einstellungen) werden sie in `config/interests.json` gespeichert und ein neuer Abruf startet sofort. Bewertungen landen in `docs/data/feedback.json`, damit sie auf allen Geräten gelten.

- **YouTube-Kanäle**: Kanäle trägst du im Dashboard ein, als `@name` oder als Link zum Kanal, und wählst je Kanal, wie die Videos ausgewertet werden. Die Auswertung steht danach als Zusammenfassung und Kernpunkte an der Karte, auf Deutsch, auch bei englischen Videos.
  - **Gemini**: Der Sammler gibt Gemini die YouTube-URL, Gemini schaut sich Bild und Ton direkt an. Dafür braucht das Repo das Secret `GEMINI_API_KEY` (Settings → Secrets and variables → Actions; Schlüssel gibt es unter https://aistudio.google.com/apikey). Ein Video von zehn Minuten braucht etwa 45.000 Token, bei Gemini Flash sind das wenige Cent.
  - **Parakeet (lokal)**: Ein kleiner Dienst bei dir zu Hause lädt den Ton, Parakeet schreibt mit, dein Ollama-Modell zieht die Infos heraus. Kostet nichts und bleibt auf deinen Geräten. Anleitung in [`transkript/README.md`](transkript/README.md).
  - **Nur auflisten**: Die Videos erscheinen ohne Auswertung.

  Ausgewertet werden nur Videos der letzten drei Tage, Gemini nimmt höchstens vier pro Abruf, Shorts bleiben draußen. Das lässt sich in `config/interests.json` ändern, zum Beispiel `"videos": {"maxPerRun": 4, "maxAgeDays": 3, "maxMinutes": 60, "shorts": false, "geminiModel": "gemini-flash-latest"}`.

- **Telegram**: Der frühere Bot in `bot/` ist seit dem 08.11.2026 abgeschaltet und wird nicht mehr gepflegt. Seine Aufgaben hat SK übernommen (privates Repo `sk-ki-os`): SK liest die News aus `docs/data/`, schreibt Bewertungen und trägt nach Knopfdruck neue Themen aus „News zu …“ in `config/interests.json` ein.

## Einrichtung

1. **Pages aktivieren:** Settings → Pages → Source: *Deploy from a branch*, Branch `main`, Ordner `/docs`.
2. **Actions erlauben:** Settings → Actions → General → Workflow permissions: *Read and write permissions*.
3. Einmal manuell starten: Actions → *News sammeln* → *Run workflow*.
4. Dashboard öffnen: `https://<dein-login>.github.io/sknews/`
5. Optional für Sync: Fine-grained Token nur für dieses Repo mit `Contents: Read and write` und `Actions: Read and write`, im Dashboard unter *Einstellungen* eintragen.

Hinweis: Bei einem privaten Repo braucht GitHub Pages ein bezahltes Konto. Die Seite selbst enthält keine Geheimnisse, der Token bleibt nur in deinem Browser.

## Gedanken und KI

Oben auf der Seite steht ein schlankes Suchfeld, ohne Themenwahl. Du schreibst eine Frage oder einen Gedanken. Bei der ersten Frage fragt die KI kurz nach, was dich daran genau interessiert, mit 3 bis 4 Antworten zum Antippen (oder du tippst selbst, oder „Egal, leg los“); dabei schlägt sie gleich das Thema vor. Dann versteht sie den Zusammenhang, sucht live nach aktuellen Artikeln (Bing News, sonst Google News), liest sie sichtbar durch, liest die wichtigsten fünf Artikel im Volltext und antwortet als Analyse: Kernaussage, Punkte mit Quellen-Nummern und eine Einordnung (was belegt ist, was Ankündigung oder Hype). Darunter stehen die gefundenen Artikel mit Like-Knopf. Danach kannst du nachfragen, ein Thema wählen oder neu anlegen und festlegen, welche Suchanfragen ab jetzt stündlich mitlaufen.

- Ein Like (oder *Übernehmen*) legt das Gespräch in deiner Info-Welt ab: als Gedanke unter `notes` im Thema in `config/interests.json` und als Eintrag in `docs/data/wissen.json` (Verlauf, Antwort, Quellen, Likes). `wissen.json` wird nie gekürzt, damit sich aus der Historie später etwas ableiten lässt.
- Gelikte Artikel erscheinen 30 Tage im Feed ihres Themas und zählen fürs Lernen wie ein +.
- Der Sammler sucht pro Thema mit bis zu vier Suchanfragen aus den Gesprächen der letzten 60 Tage (`thought_searches` in `collector/collect.py`).
- In der Themenansicht ordnet die KI die aktuellen Artikel als „Lage“ ein, mit Quellen-Nummern statt nur Schlagzeilen.
- Zu jedem Gespräch und in jeder Themenansicht stehen klein bis zu 3 YouTube-Videos. Die Function holt Kandidaten aus der YouTube-Suche (ohne API-Schlüssel) und bewertet sie vor: Passung, Aufrufe, Alter und Länge zählen, Shorts und Clickbait verlieren, Kanäle aus dem Thema und gelikte Kanäle gewinnen. Aus den besten 10 wählt die KI höchstens 3 mit kurzer Begründung. Prüfen lässt sich die Suche mit `/api/ideen?yt=begriff`.
- Unter dem Feld zeigt ein Punkt, ob die KI erreichbar ist (`GET /api/ideen`).
- Jede neue Nachricht wird für sich verstanden, das bisherige Gespräch ist nur Hintergrund. Fragst du mitten im Gespräch nach etwas ganz anderem, beginnt automatisch ein neues Gespräch. Sagst du „regelmäßig“, „halt mich auf dem Laufenden“ o. ä., legt die KI das Thema dauerhaft an (Suchbegriffe in `config/interests.json`), der stündliche Abruf sammelt ab dann mit.
- **Spracheingabe**: Mikrofon-Knopf im Suchfeld (Deutsch, Web Speech API in Chrome, Edge und Safari, auch auf dem iPhone; in Firefox fehlt der Knopf). Nach einer Sprechpause wird automatisch gefragt, Tippen bricht das Zuhören ab.
- **Erkenntnisse aus der Historie**: In „Deine Info-Welt“ liest die KI auf Knopfdruck alle gespeicherten Gespräche und Likes und leitet ab, wofür du dich wirklich interessierst, welche Muster und Entwicklungen es gibt, was dir noch fehlt, und schlägt nächste Fragen vor (antippen startet das Gespräch).
- **Speichern ins Repo**: Am einfachsten einmal bei Cloudflare das Secret `SKNEWS_TOKEN` setzen (Workers & Pages → sknews → Einstellungen → Variablen und Geheimnisse, Production; Fine-grained Token nur für dieses Repo, `Contents` und `Actions` Read and write, z. B. derselbe wie bei SK), danach einen neuen Abruf starten. Dann speichert jedes angemeldete Gerät über `functions/api/github.js` (nur DataWrangler-Anmeldung, nur `config/interests.json`, `docs/data/feedback.json`, `docs/data/wissen.json` und der Abruf-Start), oben steht „Server-Sync“. Alternativ wie bisher ein Token in den Einstellungen des Browsers. Ohne beides bleibt alles im Browser. Test: `node --test tests/github.test.mjs`.

Die KI läuft als Cloudflare Pages Function (`functions/api/ideen.js`) mit Workers AI. Einmalig einrichten: Cloudflare → Workers & Pages → *sknews* → Settings → Bindings → *Add* → Workers AI, Variablenname `AI`, danach einen neuen Abruf starten (der Deploy nimmt die Bindung mit). Ohne Bindung, aber mit Secret `GEMINI_API_KEY` im Pages-Projekt, wird Gemini benutzt. Ohne KI funktioniert alles weiter, die Schlagworte zieht dann das Dashboard selbst heraus.

Achtung: Das Repo ist öffentlich, Gespräche, Likes und Gedanken sind es damit auch (wie Suchbegriffe und Bewertungen).

## Anmeldung

news.skzone.de ist nur mit dem DataWrangler-Konto erreichbar (Rolle Admin), einmal anmelden reicht für beide. Ohne gültiges Cookie `skz_sso` schickt `functions/_middleware.js` den Browser zu `https://dw.skzone.de/api/auth/sso`. Dort meldet man sich an (oder ist es schon) und kommt zurück. Das Cookie ist ein von DataWrangler signierter Vermerk (12 Stunden), geprüft wird er hier nur mit dem öffentlichen Schlüssel von `https://dw.skzone.de/api/auth/sso/key`; ein Geheimnis braucht die Seite nicht. Abmelden in DataWrangler meldet auch hier ab.

- `/api/*` bleibt ohne Anmeldung erreichbar, weil SK `/api/ideen` ohne Browser aufruft.
- Die Cloudflare-Adressen `sknews-6co.pages.dev` (und Vorschauen) zeigen nichts mehr an, dort gibt es kein skzone.de-Cookie. `sknews.pages.dev` ist eine fremde Seite.
- Die Daten selbst liegen weiter öffentlich in diesem Repo (siehe oben); die Anmeldung schützt die Seite, nicht das Repo.
- Weitere DW-Rollen freigeben: Variable `SSO_ROLES` im Pages-Projekt, z. B. `admin,editor` (Standard: nur `admin`).
- Telegram-Meldung bei jeder Anmeldung und jedem abgewiesenen Versuch (einmal pro 12-Stunden-Vermerk): `TELEGRAM_BOT_TOKEN` (Secret) und `TELEGRAM_CHAT_ID` im Pages-Projekt; eigene DW-Benutzernamen ohne Meldung in `NOTIFY_IGNORE`. Danach einen neuen Abruf starten, damit der Deploy die Variablen übernimmt.
- Test: `node --test tests/middleware.test.mjs`.

## Versionen

Jede Code-Änderung auf `main` (in der Regel ein gemergter PR) bekommt eine Version mit Git-Tag `vX.Y.Z` und GitHub-Release mit kurzen Notizen in Klartext. Die Patch-Nummer zählt bei jeder Änderung hoch, die mittlere bei größeren neuen Funktionen. Die Nummer steht auch unten im Dashboard (`docs/index.html`, Zeile „SK News v…“) und wird im selben Commit erhöht. Die stündlichen Daten-Commits der Action („Daten aktualisiert …“) bekommen keine Version.

## Lokal testen

```bash
python3 collector/collect.py
python3 -m http.server -d docs 8000
```
