/** Kategorien, Farben und Größen mit deutschen/englischen Bezeichnungen und Suchsynonymen. */

export interface TaxonomyEntry {
  key: string;
  de: string;
  en: string;
  /** Suchbegriffe (normalisiert über normKey verglichen). */
  synonyms: string[];
}

export const CATEGORIES: TaxonomyEntry[] = [
  { key: 'tracksuit', de: 'Tracksuit', en: 'Tracksuit', synonyms: ['tracksuit', 'trackset', 'trainingsanzug', 'jogginganzug', 'tracksuits', 'track suit', 'sweatsuit', 'set'] },
  { key: 'track_jacket', de: 'Trackjacke', en: 'Track jacket', synonyms: ['trackjacket', 'trackjackets', 'track jacket', 'trackjacke', 'trainingsjacke', 'trackjacken'] },
  { key: 'hoodie', de: 'Hoodie', en: 'Hoodie', synonyms: ['hoodie', 'hoodies', 'hoody', 'kapuzenpullover', 'kapuzenpulli', 'hoodi'] },
  { key: 'zip_hoodie', de: 'Zip-Hoodie', en: 'Zip hoodie', synonyms: ['zip hoodie', 'ziphoodie', 'zip-hoodie', 'kapuzenjacke', 'sweatjacke', 'zipper'] },
  { key: 'sweatshirt', de: 'Sweatshirt', en: 'Sweatshirt', synonyms: ['sweatshirt', 'crewneck', 'crewnecks', 'sweater', 'pullover', 'pulli'] },
  { key: 'tshirt', de: 'T-Shirt', en: 'T-shirt', synonyms: ['tshirt', 't-shirt', 'tshirts', 't-shirts', 'tee', 'tees', 'shirt kurzarm'] },
  { key: 'longsleeve', de: 'Longsleeve', en: 'Longsleeve', synonyms: ['longsleeve', 'longsleeves', 'langarmshirt', 'henley'] },
  { key: 'shirt', de: 'Hemd', en: 'Shirt', synonyms: ['hemd', 'shirts', 'flannel', 'flanell', 'overshirt', 'button up'] },
  { key: 'jacket', de: 'Jacke', en: 'Jacket', synonyms: ['jacke', 'jacket', 'jackets', 'jacken', 'puffer', 'parka', 'windbreaker', 'bomber', 'coat', 'mantel'] },
  { key: 'pants', de: 'Hose', en: 'Pants', synonyms: ['hose', 'pants', 'sweatpants', 'jogger', 'joggers', 'jogginghose', 'trackpants', 'trousers', 'cargo', 'hosen'] },
  { key: 'jeans', de: 'Jeans', en: 'Jeans', synonyms: ['jeans', 'denim'] },
  { key: 'shorts', de: 'Shorts', en: 'Shorts', synonyms: ['shorts', 'kurze hose', 'sweatshorts'] },
  { key: 'dress', de: 'Kleid', en: 'Dress', synonyms: ['kleid', 'dress', 'dresses', 'kleider'] },
  { key: 'knitwear', de: 'Strick', en: 'Knitwear', synonyms: ['strick', 'knit', 'knitwear', 'strickpullover', 'cardigan'] },
  { key: 'sneakers', de: 'Sneaker', en: 'Sneakers', synonyms: ['sneaker', 'sneakers', 'schuhe', 'shoes', 'trainers', 'turnschuhe'] },
  { key: 'headwear', de: 'Kopfbedeckung', en: 'Headwear', synonyms: ['cap', 'caps', 'beanie', 'beanies', 'mütze', 'muetze', 'hat', 'hats', 'kappe'] },
  { key: 'bags', de: 'Taschen', en: 'Bags', synonyms: ['bag', 'bags', 'tasche', 'taschen', 'backpack', 'rucksack'] },
  { key: 'accessories', de: 'Accessoires', en: 'Accessories', synonyms: ['accessoires', 'accessories', 'accessory', 'handyhülle', 'phone case', 'iphone case', 'socken', 'socks'] },
];

export const COLORS: TaxonomyEntry[] = [
  { key: 'black', de: 'Schwarz', en: 'Black', synonyms: ['schwarz', 'black', 'schwarze', 'schwarzer', 'schwarzes', 'onyx'] },
  { key: 'white', de: 'Weiß', en: 'White', synonyms: ['weiß', 'weiss', 'white', 'weisse', 'weiße'] },
  { key: 'grey', de: 'Grau', en: 'Grey', synonyms: ['grau', 'grey', 'gray', 'anthracite', 'anthrazit', 'melange', 'graue', 'heather'] },
  { key: 'beige', de: 'Beige', en: 'Beige', synonyms: ['beige', 'ecru', 'creme', 'cream', 'sand', 'offwhite', 'off-white', 'bone'] },
  { key: 'brown', de: 'Braun', en: 'Brown', synonyms: ['braun', 'brown', 'mocha', 'chocolate'] },
  { key: 'blue', de: 'Blau', en: 'Blue', synonyms: ['blau', 'blue', 'navy', 'ice blue', 'dunkelblau', 'hellblau'] },
  { key: 'green', de: 'Grün', en: 'Green', synonyms: ['grün', 'gruen', 'green', 'olive', 'emerald', 'khaki', 'oliv', 'teal'] },
  { key: 'red', de: 'Rot', en: 'Red', synonyms: ['rot', 'red', 'burgundy', 'bordeaux', 'weinrot'] },
  { key: 'pink', de: 'Rosa', en: 'Pink', synonyms: ['rosa', 'pink'] },
  { key: 'purple', de: 'Lila', en: 'Purple', synonyms: ['lila', 'purple', 'violett', 'lavender', 'lavendel'] },
  { key: 'yellow', de: 'Gelb', en: 'Yellow', synonyms: ['gelb', 'yellow'] },
  { key: 'orange', de: 'Orange', en: 'Orange', synonyms: ['orange'] },
  { key: 'multi', de: 'Mehrfarbig', en: 'Multicolour', synonyms: ['multi', 'mehrfarbig', 'multicolor', 'two tone', 'two-tone'] },
];

export const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', 'ONE SIZE'];

export function sortSizes(sizes: string[]): string[] {
  return [...sizes].sort((a, b) => {
    const ia = SIZE_ORDER.indexOf(a.toUpperCase());
    const ib = SIZE_ORDER.indexOf(b.toUpperCase());
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    const na = parseFloat(a.replace(',', '.'));
    const nb = parseFloat(b.replace(',', '.'));
    if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
    return a.localeCompare(b);
  });
}

export function categoryLabel(key: string, locale: 'de' | 'en' = 'de'): string {
  return CATEGORIES.find((c) => c.key === key)?.[locale] ?? key;
}
export function colorLabel(key: string | null | undefined, locale: 'de' | 'en' = 'de'): string | null {
  if (!key) return null;
  return COLORS.find((c) => c.key === key)?.[locale] ?? key;
}

const SIZE_ALIASES: Record<string, string> = {
  'extra extra small': 'XXS', 'extra small': 'XS', small: 'S', medium: 'M', large: 'L', 'extra large': 'XL',
  'extra extra large': 'XXL', 'xx-large': 'XXL', '2xl': 'XXL', '3xl': 'XXXL', 'one size': 'ONE SIZE', onesize: 'ONE SIZE', os: 'ONE SIZE',
};
export function normalizeSize(s: string): string {
  const k = s.trim().toLowerCase();
  return SIZE_ALIASES[k] ?? s.trim().toUpperCase();
}

const norm = (s: string) =>
  s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, ' ').trim();

/** Reihenfolge = Priorität: spezifischere Kategorien zuerst. */
const CATEGORY_PRIORITY = ['tracksuit', 'zip_hoodie', 'track_jacket', 'hoodie', 'sweatshirt', 'longsleeve', 'tshirt', 'jeans', 'shorts',
  'pants', 'dress', 'knitwear', 'jacket', 'shirt', 'sneakers', 'headwear', 'bags', 'accessories'];

function findEntry(entries: TaxonomyEntry[], text: string, order?: string[]): TaxonomyEntry | undefined {
  const t = ` ${norm(text)} `;
  const list = order ? order.map((k) => entries.find((e) => e.key === k)!).filter(Boolean) : entries;
  for (const e of list) {
    const terms = [e.de, e.en, ...e.synonyms].map(norm).filter(Boolean);
    if (terms.some((term) => t.includes(` ${term} `))) return e;
  }
  return undefined;
}

/** Leitet die normalisierte Kategorie aus Produkttyp und Titel ab (Produkttyp hat Vorrang). */
export function inferCategory(productType: string | null | undefined, title: string): string {
  return (productType && findEntry(CATEGORIES, productType, CATEGORY_PRIORITY)?.key)
    || findEntry(CATEGORIES, title, CATEGORY_PRIORITY)?.key
    || 'other';
}

/** Erkennt Farbe(n) im Titel. Mehrere Farben mit "/" ergeben die erste als Familie. */
export function inferColor(title: string): { color: string | null; family: string | null } {
  const t = norm(title);
  const found: { key: string; idx: number; term: string }[] = [];
  for (const e of COLORS) {
    if (e.key === 'multi') continue;
    for (const term of [e.en, e.de, ...e.synonyms].map(norm)) {
      const idx = ` ${t} `.indexOf(` ${term} `);
      if (term && idx >= 0) { found.push({ key: e.key, idx, term }); break; }
    }
  }
  if (!found.length) return { color: null, family: null };
  found.sort((a, b) => a.idx - b.idx);
  const color = found.map((f) => f.term.replace(/\b\w/g, (c) => c.toUpperCase())).join('/');
  return { color, family: found[0]!.key };
}

/** Verwandte Kategorien für „Ähnliche Pieces“, wenn eine Kategorie keine Treffer liefert. */
export const RELATED_CATEGORIES: Record<string, string[]> = {
  tracksuit: ['track_jacket', 'pants', 'zip_hoodie', 'hoodie'],
  track_jacket: ['tracksuit', 'zip_hoodie', 'jacket'],
  hoodie: ['zip_hoodie', 'sweatshirt'],
  zip_hoodie: ['hoodie', 'track_jacket'],
  sweatshirt: ['hoodie', 'knitwear'],
  pants: ['tracksuit', 'jeans', 'shorts'],
  jacket: ['track_jacket', 'zip_hoodie'],
  tshirt: ['longsleeve'],
  longsleeve: ['tshirt', 'sweatshirt'],
};
