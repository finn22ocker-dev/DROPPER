# STATUS

Stand: 15.12.2026. Ehrlicher Überblick darüber, was gebaut und geprüft ist und was noch eine externe Freischaltung braucht.

## Kurz

| Bereich | Stand |
|---|---|
| Web (alle Ansichten, Konto, Brand-Dashboard, Admin) | ✅ gebaut, Build grün, lokal gestartet und im Browser getestet |
| App (Expo SDK 58) | ✅ gebaut; JS-Bundles für iOS, Android und Web exportiert, `expo prebuild` erfolgreich. ⏳ Native Builds brauchen EAS (siehe unten) |
| Datenbank, RLS, Rollen | ✅ 6 Migrationen, Mandantentrennung getestet |
| Markenkatalog | ⚠️ 222 eindeutige Marken mit offizieller URL, aber erst **2 verifiziert** (NOFS, 6PM). `catalog:check` meldet daher korrekt „UNVOLLSTÄNDIG 2/200“ |
| Produkte und Releases | ✅ 45 echte Produkte (6PM 21, Daily Paper 12, Pegador 12), 12 echte Releases mit Quelle, 12 Deals mit belegtem Streichpreis |
| Suche | ✅ Synonyme, Tippfehler, kombinierte Anfragen, Filter, Sortierung, URL-Zustand |
| Bildsuche | ✅ Pipeline + pgvector + Tests. ⏳ Lauf mit echtem CLIP-Modell steht aus (Hugging Face aus dieser Umgebung gesperrt) |
| Werbung + Stripe | ✅ kompletter Ablauf getestet (mit echter Stripe-Signaturprüfung, ohne Netzwerk). ⏳ Testmodus-Schlüssel fehlen |
| Push | ✅ Versand-Job getestet (Dedupe, Ruhezeiten, Zeitzonen). ⏳ EAS-Projekt-ID fehlt |

## Ausgeführte Prüfungen (15.12.2026)

| Befehl | Ergebnis |
|---|---|
| `pnpm typecheck` | ✅ alle Pakete (shared, db, web, mobile) |
| `pnpm lint` | ✅ ohne Fehler |
| `pnpm test` | ✅ 47 Tests (db: 39, shared: 8) |
| `pnpm test:e2e` | ✅ 9 Playwright-Tests (Desktop + Pixel 7), zweimal hintereinander stabil |
| `pnpm build` (web) | ✅ |
| `expo export --platform ios/android/web` | ✅ Hermes-Bundles iOS 3,5 MB, Android 3,9 MB |
| `expo prebuild` | ✅ Kamera- und Foto-Texte, App-Link-Intent-Filter und Associated Domains korrekt erzeugt |
| `expo-doctor` | 18/20; die 2 offenen Checks brauchen die Expo-API, die hier gesperrt ist |
| `pnpm catalog:check` | ⚠️ Exit 1: 222 Zeilen strukturell gültig, 2 verifiziert, 220 ausstehend |
| `pnpm embeddings:build` | ⏳ „Modell nicht verfügbar: fetch failed“ (Hugging Face gesperrt) |

Die Tests decken ab:
- 6PM-Drop finden, Marke folgen, Erinnerung setzen (E2E + Push-Job);
- „NOFS Tracksuit schwarz“ und Bildsuche: Katalogbild, Screenshot-Zuschnitt, themenfremdes Bild;
- Deals filtern und den Shop-Link öffnen;
- Marke reicht ein, Admin gibt frei, Bezahlung per Webhook (inkl. doppelter Events und gleichzeitiger Buchungen), gekennzeichnete Ausspielung, Pausieren, Statistik.

## Externe Freischaltungen (in dieser Reihenfolge sinnvoll)

1. **Netzwerk für Modell, Stripe und Shops.** Die Cloud-Umgebung „DROPINDEX (Modell, Stripe, Shop-Feeds)“ ist angelegt und als Projektstandard gesetzt; die aktuelle Sitzung lief noch in der alten Umgebung. In einer neuen Sitzung:
   - `pnpm embeddings:build`
   - `pnpm imagesearch:eval 20` und das Ergebnis hier eintragen
2. **Stripe-Testschlüssel.** `STRIPE_SECRET_KEY=sk_test_…` und `STRIPE_WEBHOOK_SECRET` in `.env` setzen, dann den Ablauf einmal im Browser mit Testkarte `4242 4242 4242 4242` durchspielen. Live-Modus nur nach ausdrücklicher Freigabe.
3. **Markenverifizierung.** Den GitHub-Workflow „Marken verifizieren“ starten oder lokal `pnpm brands:verify` ausführen, Ergebnis-PR prüfen und Marken, deren Prüfung fehlschlägt, von Hand nachprüfen. Erst danach meldet `catalog:check` „VOLLSTÄNDIG“.
4. **Feed-Freigaben.** Die Shopify-Feeds von 6PM, Daily Paper und Pegador stehen auf `permission_status = pending`. Bitte die Erlaubnis der Marken einholen und im Admin unter „Quellen & Jobs“ mit Nachweis eintragen. Bis dahin laufen keine automatischen Abrufe; der Snapshot vom 15.12. bleibt sichtbar und ist als solcher datiert.
5. **NOFS-Produkte.** Für NOFS gibt es bisher keine erlaubte Produktquelle, denn es existieren mehrere Fake-Shops. Die Suche zeigt deshalb „Ähnliche Pieces“ mit Begründung statt erfundener Treffer. Lösung: Produkte von der Marke selbst per CSV oder Feed.
6. **Supabase-Projekt** (kostenpflichtig je nach Plan): anlegen, Variablen setzen, `pnpm db:migrate`, `pnpm db:seed`.
7. **EAS/Expo:** `npx eas-cli init` im Ordner `apps/mobile`, `EAS_PROJECT_ID` setzen, dann `eas build --profile development` für Push-Tests auf dem Gerät. Store-Builds brauchen Apple- und Google-Developer-Konten.
8. **Domain und Universal Links:** `EXPO_PUBLIC_WEB_URL`, `APPLE_TEAM_ID` und `ANDROID_SHA256_CERT` setzen.

## Bewusste Entscheidungen

- Werbepreise (z. B. Banner 7 Tage 490 €) sind Startwerte der Plattform und im Admin änderbar; sie sind keine Angaben von Dritten.
- Release-Zeiten aus US-Quellen sind nur dort bestätigt, wo die Quelle eine Uhrzeit mit Zeitzone nennt; sonst steht „Uhrzeit offen“. US-Preise stehen nur in der Beschreibung, nicht als EUR-Preis.
- Daily Paper: Die Währung des Feeds ist als EUR angenommen (EU-Shop). Das ist im Snapshot vermerkt und sollte beim ersten Live-Abruf bestätigt werden.
- Die App bucht keine Kampagnen; sie verlinkt ins Brand-Dashboard im Web, wie vorgegeben.
