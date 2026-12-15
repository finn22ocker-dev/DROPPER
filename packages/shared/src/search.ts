import { CATEGORIES, COLORS, type TaxonomyEntry } from './taxonomy';

/** Kleinschreibung, ohne Akzente, nur a-z0-9 – identisch zu SQL norm_key(). */
export function normKey(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

const NUMBER_WORDS: Record<string, string> = {
  zero: '0', null: '0', one: '1', eins: '1', two: '2', zwei: '2', three: '3', drei: '3', four: '4', vier: '4',
  five: '5', fuenf: '5', fünf: '5', six: '6', sechs: '6', seven: '7', sieben: '7', eight: '8', acht: '8',
  nine: '9', neun: '9', ten: '10', zehn: '10',
};

/** Zerlegt eine Suchanfrage in Wörter und ersetzt Zahlwörter ("six pm" -> "6 pm"). */
export function tokenize(q: string): string[] {
  return q
    .normalize('NFKC')
    .toLowerCase()
    .split(/[\s,;/+]+/)
    .map((t) => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter(Boolean)
    .map((t) => NUMBER_WORDS[t] ?? t);
}

function matchTaxonomy(entries: TaxonomyEntry[], phrase: string): TaxonomyEntry | undefined {
  const k = normKey(phrase);
  if (!k) return undefined;
  return entries.find((e) => normKey(e.de) === k || normKey(e.en) === k || e.synonyms.some((s) => normKey(s) === k));
}

export interface ParsedQuery {
  raw: string;
  tokens: string[];
  /** Kandidaten für Markenerkennung: zusammenhängende n-Gramme (normalisiert), längste zuerst. */
  brandCandidates: { key: string; start: number; end: number }[];
  category?: string;
  color?: string;
  /** Restliche Wörter nach Erkennung von Kategorie und Farbe. */
  freeTokens: string[];
}

/**
 * Erkennt Kategorie und Farbe (inkl. Synonyme, DE/EN) und liefert n-Gramme für die Markenerkennung.
 * Die eigentliche Markenauflösung passiert serverseitig gegen brand_aliases.
 */
export function parseQuery(raw: string): ParsedQuery {
  const tokens = tokenize(raw);
  const used = new Array(tokens.length).fill(false);
  let category: string | undefined;
  let color: string | undefined;

  for (let n = 3; n >= 1; n--) {
    for (let i = 0; i + n <= tokens.length; i++) {
      if (used.slice(i, i + n).some(Boolean)) continue;
      const phrase = tokens.slice(i, i + n).join(' ');
      if (!category) {
        const c = matchTaxonomy(CATEGORIES, phrase);
        if (c) { category = c.key; used.fill(true, i, i + n); continue; }
      }
      if (!color) {
        const c = matchTaxonomy(COLORS, phrase);
        if (c) { color = c.key; used.fill(true, i, i + n); }
      }
    }
  }

  const brandCandidates: ParsedQuery['brandCandidates'] = [];
  for (let n = Math.min(4, tokens.length); n >= 1; n--) {
    for (let i = 0; i + n <= tokens.length; i++) {
      if (used.slice(i, i + n).some(Boolean)) continue;
      const key = normKey(tokens.slice(i, i + n).join(''));
      if (key.length >= 2) brandCandidates.push({ key, start: i, end: i + n });
    }
  }

  return {
    raw,
    tokens,
    brandCandidates,
    category,
    color,
    freeTokens: tokens.filter((_, i) => !used[i]),
  };
}

/** Wörter, die als Suchbegriffe keine Aussage tragen. */
export const STOPWORDS = new Set(['der', 'die', 'das', 'von', 'the', 'of', 'und', 'and', 'in', 'mit', 'with', 'für', 'for']);
