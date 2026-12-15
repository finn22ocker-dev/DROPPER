# DROPINDEX

Streetwear-Discovery für Deutschland und Europa: Drops, Marken, Deals und Bildsuche. Es gibt eine Website (Next.js) und eine App für iOS und Android (Expo); beide nutzen dasselbe Backend.

> „DROPINDEX“ ist ein Arbeitsname. Den Namen ändert ihr an diesen Stellen: `apps/web/app/layout.tsx` (Metadaten), `apps/mobile/app.json` (`name`, `slug`, `scheme`, Bundle-IDs) und `packages/shared/src/i18n.ts`.

Den aktuellen Stand, was geprüft wurde und was noch extern freigeschaltet werden muss, steht in [STATUS.md](STATUS.md).

## Aufbau

```
apps/web        Next.js 16 (App Router): öffentliche Seiten, Konto, Brand-Dashboard, Admin, API (/api/v1), Stripe-Webhook, Cron-Endpunkte
apps/mobile     Expo SDK 58 (Expo Router, Native Tabs): Start, Kalender, Suche + Kamera, Merkliste, Konto, Deep Links, Push
packages/shared Typen, Validierung (zod), Taxonomie, Suchnormalisierung, Formatierung, i18n (de/en), API-Client
packages/db     SQL-Migrationen, Seed/Import, Suche, Werbebuchung, Feeds, Jobs, Bildsuche, CLI-Skripte, Integrationstests
```

- **Datenbank:** Postgres 16 mit `pg_trgm`, `unaccent`, `btree_gist` und `pgvector`, kompatibel mit Supabase (Rollen `anon`, `authenticated`, `service_role` und `auth.uid()`). Alle Tabellen mit Personen- oder Markendaten sind durch Row Level Security geschützt.
- **Auth:** lokal (scrypt + JWT im Supabase-Format) oder Supabase Auth (`AUTH_PROVIDER=supabase`). Im Web läuft die Sitzung über ein httpOnly-Cookie mit CSRF-Header, in der App über einen Bearer-Token aus dem Schlüsselbund.
- **Rollen:** Nutzer, Marken-Team (`brand_members`), Admin. Zugriffe von Marken werden zweifach geprüft, im Server-Code und per Datenbank-Policy.

## Lokales Setup

Voraussetzungen: Node 22, pnpm 10 und Postgres 16 mit pgvector (`apt install postgresql-16-pgvector`, oder Docker `pgvector/pgvector:pg16`).

```bash
cp .env.example .env              # AUTH_JWT_SECRET und CRON_SECRET auf zufällige Werte setzen
createuser -s dropindex && createdb -O dropindex dropindex   # Passwort laut DATABASE_URL setzen
pnpm install
pnpm db:migrate
pnpm db:seed -- --dev             # echte Katalogdaten + getrennte Testkonten/Testmarken (nur Entwicklung)
pnpm dev                          # http://localhost:3000
```

Testkonten (nur mit `--dev`, in Produktion gesperrt), Passwort jeweils `dropindex-dev-123`:

| Konto | Rolle |
|---|---|
| `admin@dropindex.local` | Admin (`/admin`) |
| `brand-a@dropindex.local` | Team der Testmarke „TESTMARKE A“ (`/brand`) |
| `brand-b@dropindex.local` | Team der Testmarke „TESTMARKE B“ |
| `fan@dropindex.local` | normales Konto |

Die Testmarken laufen über die Quelle `dev-test-data` und sind deutlich als Testdaten markiert. Sie zählen nicht als Marken.

### App starten

```bash
cd apps/mobile
EXPO_PUBLIC_API_URL=http://<LAN-IP>:3000 npx expo start   # Dev-Build oder Simulator; Push braucht einen Dev-Build
pnpm mobile:export                                         # JS-Bundles für iOS, Android und Web erzeugen (Build-Check)
```

Die Native-Ordner `ios/` und `android/` werden mit `npx expo prebuild` erzeugt und sind nicht im Repo.

## Daten und Quellen

| Daten | Quelle | Pflege |
|---|---|---|
| Marken (`packages/db/data/brands.csv`, `brand_aliases.csv`) | Offizielle Webseite oder offizieller Kanal je Marke, mit `source_url` und `verified_at` | versionierte CSV; `pnpm db:seed` ist wiederholbar und aktualisiert per Slug |
| Produkte 6PM, Daily Paper, Pegador | Öffentliche Shopify-Produktfeeds der offiziellen Shops (`/products.json`), Snapshot vom 15.12.2026 in `data/snapshots/` | Feed-Adapter `shopify` (`pnpm feeds:run`), läuft nur mit dokumentierter Freigabe |
| Releases (`data/releases.csv`) | Redaktionell aus öffentlichen Release-Berichten, jeweils mit Quell-URL | CSV oder Admin-Formular |
| Weitere Produkte | CSV-Import im Admin (Vorschau, Fehlerbericht, Duplikaterkennung) | Vorlage: `packages/db/data/templates/products-template.csv` |

Regeln, die im Code durchgesetzt werden:
- Unbekannte Preise, Termine und Verfügbarkeiten bleiben leer und werden als „unbekannt“ angezeigt. Ein Rabatt erscheint nur, wenn ein Vergleichspreis mit benannter Quelle (`compare_at_basis`) existiert (View `offer_discounts`).
- Händler und Marktplätze zählen nicht als Marken. Namensvarianten werden als Aliasse geführt (z. B. „6 PM“, „Six PM“ → 6PM).
- Jeder Abruf speichert Quelle, Lauf (`import_runs`) und letzten Erfolg. Daten, die älter sind als `stale_after_hours`, werden als veraltet markiert.
- Produktfotos kommen nur aus der freigegebenen Quelle (Shop der Marke) oder sind von der Marke hochgeladen.

**Katalogprüfung:** `pnpm catalog:check` meldet erst dann „VOLLSTÄNDIG“, wenn mindestens 200 gültige, eindeutige und verifizierte Marken vorhanden sind, NOFS und 6PM eingeschlossen. `pnpm brands:verify` prüft die offiziellen Webauftritte automatisch und schreibt Prüfdatum und Status zurück in die CSV. Dafür braucht es offenen Internetzugang (lokal oder per GitHub-Workflow „Marken verifizieren“).

**Neue Feed-Quelle:** einen Adapter in `packages/db/src/feeds/` anlegen, der `FeedAdapter` implementiert (`parseConfig`, `fetch` → `NormalizedItem[]`), ihn in `registry.ts` eintragen und eine Zeile in `sources` anlegen. Im Admin unter „Quellen & Jobs“ die Freigabe der Marke mit Nachweis eintragen (`permission_status = granted`).

## Zugangsdaten

Alle Werte stehen in `.env.example`. Geheimnisse gehören nur in `.env` oder die Umgebungsvariablen des Hosters, nie ins Repo oder in Client-Code. Nur Variablen mit `NEXT_PUBLIC_`/`EXPO_PUBLIC_` landen im Client und enthalten keine Geheimnisse.

| Dienst | Variablen | Wo erzeugen |
|---|---|---|
| Supabase | `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `AUTH_PROVIDER=supabase`, `STORAGE_PROVIDER=supabase` | Projekt → Settings → Database/API. Migrationen: `DATABASE_URL=… pnpm db:migrate` |
| Stripe | `STRIPE_SECRET_KEY` (`sk_test_…`), `STRIPE_WEBHOOK_SECRET` | Dashboard → Developers. Webhook-Ziel `https://<domain>/api/stripe/webhook` mit den Events `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`. Lokal: `stripe listen --forward-to localhost:3000/api/stripe/webhook` |
| Bildmodell | `EMBEDDING_MODEL`, `MODEL_CACHE_DIR` | Wird beim ersten Lauf von Hugging Face geladen (CLIP ViT-B/32, ONNX); `huggingface.co` muss erreichbar sein |
| Expo/EAS | `EAS_PROJECT_ID`, optional `EXPO_ACCESS_TOKEN` | `npx eas-cli init` im Ordner `apps/mobile` |
| Universal Links | `APPLE_TEAM_ID`, `ANDROID_SHA256_CERT`, `EXPO_PUBLIC_WEB_URL` | Apple Developer, Google Play Console |

**Live-Zahlungen:** Ohne `STRIPE_MODE=live` lehnt der Server Live-Schlüssel ab. Für den Livebetrieb: Live-Schlüssel und Live-Webhook-Secret setzen, `STRIPE_MODE=live` setzen und einen Testkauf mit kleinem Betrag machen. **Erst nach ausdrücklicher Freigabe.**

## Werbung

Ablauf: Marke beansprucht ihr Profil, ein Admin gibt frei. Danach bucht die Marke eine Anzeige (Startseiten-Banner, gesponserter Deal oder hervorgehobener Drop). Ein Admin gibt die Anzeige frei oder lehnt sie mit Begründung ab. Die Marke zahlt per Stripe Checkout, die Anzeige läuft dann automatisch im gebuchten Zeitraum und kann pausiert werden.

- Den Preis berechnet der Server aus `ad_prices`; Admins ändern die Preise unter „Preise“. Die Startpreise sind Platzhalter der Plattform.
- Beim Bezahlen wird der Slot per Exclusion-Constraint reserviert, sodass derselbe Platz nicht doppelt belegt werden kann. Eine unbezahlte Reservierung verfällt nach 35 Minuten (Checkout-Sitzung: 30 Minuten).
- Als bezahlt gilt eine Buchung nur über den signaturgeprüften Webhook. Wiederholte Events werden idempotent verarbeitet (`stripe_events`).
- Ausgespielt werden nur bezahlte, nicht pausierte Kampagnen im gebuchten Zeitfenster. Sie sind als „Anzeige“ oder „Gesponsert“ gekennzeichnet, die organische Sortierung bleibt unverändert.
- Eine Impression zählt, wenn die Anzeige mindestens 50 % sichtbar ist, und das eine Sekunde lang. Je Besucher und 30-Minuten-Fenster wird höchstens einmal gezählt; Klicks laufen über `/r/<kampagne>`.

## Jobs

`pnpm jobs --loop` (lokal) oder der Cron-Endpunkt `GET /api/cron/<job>` mit `Authorization: Bearer $CRON_SECRET`:

| Job | Takt | Aufgabe |
|---|---|---|
| `campaigns` | alle 5 Min. | Reservierungen verfallen lassen, Kampagnen starten oder beenden |
| `notifications` | alle 5 Min. | Drop-Erinnerungen und neue Drops gefolgter Marken per Expo Push; beachtet Zeitzone, Ruhezeiten und Einstellungen und sendet nie doppelt |
| `feeds` | stündlich | freigegebene Feeds nach `schedule_minutes` abrufen, Fehler protokollieren |
| `cleanup` | täglich | abgelaufene Uploads und alte Rate-Limit-Einträge löschen |
| Bild-Embeddings | nach Feeds | `pnpm embeddings:build` |

## Tests

```bash
pnpm typecheck && pnpm lint
pnpm test          # Integrationstests gegen TEST_DATABASE_URL (wird bei jedem Lauf neu angelegt)
pnpm test:e2e      # Playwright gegen http://localhost:3000 (Dev-Seed); PLAYWRIGHT_CHROME_PATH optional
pnpm build && pnpm mobile:export
```

Die Integrationstests decken ab: Markenprüfung, Suche (Synonyme, Tippfehler, kombinierte Filter, URL-Zustand), CSV-Reimport ohne Duplikate, Feed-Freigabe und Fehlerprotokoll, kompletter Buchungsablauf mit echter Stripe-Signaturprüfung, doppelte Webhooks, gleichzeitige Slot-Buchung, verfallene/pausierte/unbezahlte Kampagnen, Impressionen ohne Doppelzählung, Mandantentrennung per RLS, Push-Deduplizierung und -Ruhezeiten sowie die Bildsuche mit Katalogbild, Screenshot-Zuschnitt und themenfremdem Bild.

**Bildsuche mit dem echten Modell:** Die automatisierten Tests nutzen einen deterministischen Fixture-Embedder, der dieselbe Pipeline (Zuschnitt, pgvector, Schwellen) prüft. Für das echte Modell:

```bash
pnpm embeddings:build          # Katalogbilder mit CLIP einbetten
pnpm imagesearch:eval 20       # Katalogbild, Screenshot-Zuschnitt und themenfremdes Bild prüfen → docs/imagesearch-eval-<datum>.json
```

Die Schwellen (`IMAGE_SEARCH_LIKELY`, `_SIMILAR`, `_MARGIN`) danach anhand des Berichts anpassen.

## Deployment

- **Web:** Vercel oder ein Node-Host mit `pnpm build` und `pnpm --filter web start`. Die Umgebungsvariablen kommen aus `.env.example`; dazu der Stripe-Webhook und Cron-Aufrufe (Vercel Cron oder Supabase `pg_cron` + `net.http_get`) für `/api/cron/campaigns`, `/notifications`, `/feeds` und `/cleanup`.
- **Datenbank:** Supabase-Projekt anlegen, `pnpm db:migrate`, dann `pnpm db:seed` (ohne `--dev`). Storage-Buckets `ad-creatives` (privat) und `search-uploads` (privat) anlegen.
- **Jobs:** über Cron wie oben oder als dauerhafter Worker `pnpm jobs --loop`. Das Bildmodell braucht etwa 600 MB Arbeitsspeicher.
- **App Store / Play Store:** Im Ordner `apps/mobile` nacheinander `npx eas-cli init`, `npx eas-cli build --profile production --platform all` und `npx eas-cli submit` ausführen. Vorher `EXPO_PUBLIC_WEB_URL` auf die Produktionsdomain setzen, und `APPLE_TEAM_ID` und `ANDROID_SHA256_CERT` im Web setzen, damit `/.well-known/apple-app-site-association` und `/.well-known/assetlinks.json` stimmen.
