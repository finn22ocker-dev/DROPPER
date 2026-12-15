import type { NormalizedItem, ShopRef } from '../catalog/upsert';

/** Ergebnis eines Feed-Abrufs. `complete` = vollständiger Katalog des Shops (erlaubt "nicht mehr geliefert"-Erkennung). */
export interface FeedResult {
  shop: ShopRef;
  items: NormalizedItem[];
  complete: boolean;
  fetchedAt: Date;
  warnings: string[];
}

/** Schnittstelle für weitere Feeds (z. B. Affiliate-Netzwerke, Brand-eigene JSON/XML-Feeds). */
export interface FeedAdapter<Config = unknown> {
  /** Eindeutiger Name, steht in sources.adapter. */
  readonly name: string;
  /** Validiert die Konfiguration aus sources.config. */
  parseConfig(raw: unknown): Config;
  /** Lädt und normalisiert den Feed. Wirft bei Transport- oder Formatfehlern. */
  fetch(config: Config, ctx: { fetch: typeof fetch; now: Date }): Promise<FeedResult>;
}
