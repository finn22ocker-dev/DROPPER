import { parseQuery, STOPWORDS, RELATED_CATEGORIES, categoryLabel, colorLabel, sortSizes, type SearchParams, type SearchResponse, type BrandSummary, type Facet } from '@dropindex/shared';
import type { Queryable } from '../client';
import { BEST_OFFER_CTE, CARD_COLUMNS, toCard } from './cards';

export const PAGE_SIZE = 24;
const FUZZY_BRAND_MIN = 0.45;

interface ResolvedBrand { id: string; slug: string; name: string; key: string; fuzzy: boolean }

/** Löst Markennamen in der Anfrage auf: exakter Alias (inkl. "6 pm" → "6pm") oder tippfehlertolerant per Trigramm. */
export async function resolveBrands(q: Queryable, raw: string) {
  const parsed = parseQuery(raw);
  const usedIdx = new Set<number>();
  const found: ResolvedBrand[] = [];
  const whole = parsed.brandCandidates.find((c) => c.start === 0 && c.end === parsed.tokens.length);
  for (const cand of parsed.brandCandidates) {
    if ([...Array(cand.end - cand.start).keys()].some((k) => usedIdx.has(cand.start + k))) continue;
    // Kurze Schlüssel ("on", "47") nur, wenn sie die ganze Anfrage sind – sonst zu viele Fehltreffer.
    if (cand.key.length < 3 && cand !== whole) continue;
    let r = await q.query(
      `select b.id, b.slug, b.name, false as fuzzy from brand_aliases a join brands b on b.id=a.brand_id
       where a.alias_key=$1 and b.status='published' limit 1`, [cand.key]);
    if (!r.rows[0] && cand.key.length >= 4) {
      r = await q.query(
        `select b.id, b.slug, b.name, true as fuzzy, similarity(a.alias_key, $1) as sim from brand_aliases a join brands b on b.id=a.brand_id
         where b.status='published' and a.alias_key % $1 and similarity(a.alias_key, $1) >= $2
         order by sim desc limit 1`, [cand.key, FUZZY_BRAND_MIN]);
    }
    const row = r.rows[0];
    if (row && !found.some((f) => f.id === row.id)) {
      found.push({ id: row.id, slug: row.slug, name: row.name, key: cand.key, fuzzy: row.fuzzy });
      for (let k = cand.start; k < cand.end; k++) usedIdx.add(k);
    }
  }
  const freeText = parsed.tokens
    .filter((_, i) => !usedIdx.has(i))
    .filter((t) => !STOPWORDS.has(t))
    .filter((t) => parsed.freeTokens.includes(t));
  return { parsed, brands: found, freeText };
}

function tsPrefixQuery(tokens: string[]): string | null {
  const clean = tokens.map((t) => t.replace(/[^\p{L}\p{N}]/gu, '')).filter((t) => t.length >= 2);
  return clean.length ? clean.map((t) => `${t}:*`).join(' & ') : null;
}

export async function searchProducts(q: Queryable, p: SearchParams): Promise<SearchResponse & { related: ReturnType<typeof toCard>[]; relatedReason: string | null }> {
  const params: unknown[] = [];
  const add = (v: unknown) => { params.push(v); return `$${params.length}`; };
  const where: string[] = [`p.status = 'published'`, `b.status = 'published'`];
  let score = '0';
  const interpreted: SearchResponse['interpreted'] = {};
  let matchedBrands: BrandSummary[] = [];

  let detectedBrandIds: string[] = [];
  let category = p.category;
  let color = p.color;

  if (p.q) {
    const r = await resolveBrands(q, p.q);
    detectedBrandIds = r.brands.map((b) => b.id);
    if (r.brands.length) interpreted.brand = r.brands.map((b) => b.name);
    if (r.parsed.category && !category.length) { category = [r.parsed.category]; interpreted.category = r.parsed.category; }
    if (r.parsed.color && !color.length) { color = [r.parsed.color]; interpreted.color = r.parsed.color; }
    if (r.brands.length) {
      const mb = await q.query(`select id, slug, name, country, segment, logo_url from brands where id = any($1::uuid[])`, [detectedBrandIds]);
      matchedBrands = mb.rows as BrandSummary[];
    }
    const text = r.freeText.join(' ');
    if (text) {
      interpreted.text = text;
      const tsq = tsPrefixQuery(r.freeText);
      const textParam = add(text.toLowerCase());
      const conds = [`word_similarity(${textParam}, lower(f_unaccent(p.name))) >= 0.5`];
      if (tsq) {
        const tsParam = add(tsq);
        conds.unshift(`p.search_vector @@ to_tsquery('simple', f_unaccent(${tsParam}))`);
        score = `(ts_rank(p.search_vector, to_tsquery('simple', f_unaccent(${tsParam}))) + word_similarity(${textParam}, lower(f_unaccent(p.name))))`;
      } else {
        score = `word_similarity(${textParam}, lower(f_unaccent(p.name)))`;
      }
      where.push(`(${conds.join(' or ')})`);
    }
    if (detectedBrandIds.length) where.push(`p.brand_id = any(${add(detectedBrandIds)}::uuid[])`);
  }

  // Facetten werden auf der Treffermenge der Textsuche ohne explizite Filter berechnet.
  const facetWhere = [...where];
  const facetParams = [...params];

  if (p.brand.length) where.push(`b.slug = any(${add(p.brand)}::text[])`);
  if (category.length) where.push(`p.category = any(${add(category)}::text[])`);
  if (color.length) where.push(`p.color_family = any(${add(color)}::text[])`);
  if (p.size.length) {
    where.push(`exists (select 1 from offer_sizes os join product_variants v on v.id=os.variant_id join offers o on o.id=os.offer_id
      where v.product_id=p.id and o.status='published' and os.available is true and v.size = any(${add(p.size.map((s) => s.toUpperCase()))}::text[]))`);
  }
  if (p.minPrice !== undefined) where.push(`best.price_cents >= ${add(Math.round(p.minPrice * 100))}`);
  if (p.maxPrice !== undefined) where.push(`best.price_cents <= ${add(Math.round(p.maxPrice * 100))}`);
  if (p.inStock) where.push(`best.availability = 'in_stock'`);
  if (p.releasedFrom) where.push(`p.released_at >= ${add(p.releasedFrom)}::date`);
  if (p.minDiscount !== undefined) where.push(`best.discount_pct >= ${add(p.minDiscount)}`);
  if (p.deals) where.push(`best.discount_pct is not null`);

  const sort = p.sort ?? 'relevance';
  const orderBy = {
    relevance: `score desc, (best.availability='in_stock') desc, p.released_at desc nulls last, p.name`,
    newest: `p.released_at desc nulls last, p.created_at desc`,
    price_asc: `best.price_cents asc nulls last, p.name`,
    price_desc: `best.price_cents desc nulls last, p.name`,
    discount: `best.discount_pct desc nulls last, best.price_cents asc nulls last`,
  }[sort];

  const page = Math.max(1, Math.floor(p.page ?? 1));
  const sql = `with ${BEST_OFFER_CTE}
    select ${CARD_COLUMNS}, ${score} as score, count(*) over() as total
    from products p join brands b on b.id = p.brand_id left join best on best.product_id = p.id
    where ${where.join(' and ')}
    order by ${orderBy}
    limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`;
  const res = await q.query(sql, params);
  const items = res.rows.map(toCard);
  const total = res.rows[0]?.total ?? 0;

  const facets = await computeFacets(q, facetWhere, facetParams);

  // Keine Produkte der erkannten Marke: klar gekennzeichnete ähnliche Pieces anderer Marken anbieten.
  let related: ReturnType<typeof toCard>[] = [];
  let relatedReason: string | null = null;
  if (!items.length && (category.length || color.length)) {
    // Stufen: Kategorie+Farbe → verwandte Kategorien+Farbe → Kategorie → verwandte Kategorien.
    const relatedCats = [...new Set(category.flatMap((c) => RELATED_CATEGORIES[c] ?? []))].filter((c) => !category.includes(c));
    const ladder = category.length
      ? [{ cats: category, colors: color }, { cats: relatedCats, colors: color }, { cats: category, colors: [] }, { cats: relatedCats, colors: [] }]
      : [{ cats: [] as string[], colors: color }];
    for (const step of ladder) {
      if (category.length && !step.cats.length) continue;
      if (!step.cats.length && !step.colors.length) continue;
      const rp: unknown[] = [];
      const rw = [`p.status='published'`, `b.status='published'`];
      if (step.cats.length) { rp.push(step.cats); rw.push(`p.category = any($${rp.length}::text[])`); }
      if (step.colors.length) { rp.push(step.colors); rw.push(`p.color_family = any($${rp.length}::text[])`); }
      if (detectedBrandIds.length) { rp.push(detectedBrandIds); rw.push(`not (p.brand_id = any($${rp.length}::uuid[]))`); }
      const rr = await q.query(`with ${BEST_OFFER_CTE} select ${CARD_COLUMNS} from products p join brands b on b.id=p.brand_id left join best on best.product_id=p.id
        where ${rw.join(' and ')} order by (best.availability='in_stock') desc, p.released_at desc nulls last limit 12`, rp);
      if (rr.rows.length) { related = rr.rows.map(toCard); break; }
    }
    if (related.length) {
      relatedReason = matchedBrands.length
        ? `Für ${matchedBrands.map((b) => b.name).join(', ')} sind noch keine passenden verifizierten Produkte im Katalog. Ähnliche Pieces anderer Marken:`
        : 'Keine exakten Treffer. Ähnliche Pieces:';
    }
  }

  return {
    items, total, page, pageSize: PAGE_SIZE, matchedBrands, interpreted, facets,
    sortsAvailable: ['relevance', 'newest', 'price_asc', 'price_desc', 'discount'],
    related, relatedReason,
  };
}

async function computeFacets(q: Queryable, where: string[], params: unknown[]): Promise<SearchResponse['facets']> {
  const base = `from products p join brands b on b.id=p.brand_id where ${where.join(' and ')}`;
  const [brand, category, color, size] = await Promise.all([
    q.query(`select b.slug as value, b.name as label, count(*)::int as count ${base} group by b.slug, b.name order by count desc, label limit 40`, params),
    q.query(`select p.category as value, count(*)::int as count ${base} group by p.category order by count desc`, params),
    q.query(`select p.color_family as value, count(*)::int as count ${base} and p.color_family is not null group by p.color_family order by count desc`, params),
    q.query(`select v.size as value, count(distinct p.id)::int as count ${base.replace('where', 'join product_variants v on v.product_id=p.id join offer_sizes os on os.variant_id=v.id and os.available is true where')} and v.size is not null group by v.size`, params),
  ]);
  const sizes = sortSizes(size.rows.map((r) => r.value as string));
  return {
    brand: brand.rows as Facet[],
    category: category.rows.map((r) => ({ value: r.value, label: categoryLabel(r.value), count: r.count })),
    color: color.rows.map((r) => ({ value: r.value, label: colorLabel(r.value) ?? r.value, count: r.count })),
    size: sizes.map((s) => ({ value: s, label: s, count: size.rows.find((r) => r.value === s)!.count })),
  };
}

export async function suggest(q: Queryable, raw: string) {
  const term = raw.trim();
  if (term.length < 1) return [];
  const { normKey, CATEGORIES } = await import('@dropindex/shared');
  const key = normKey(term.replace(/\bsix\b|\bsechs\b/gi, '6'));
  const brands = await q.query(
    `select distinct on (b.id) b.slug, b.name, greatest(similarity(a.alias_key, $1), case when a.alias_key like $1 || '%' then 1 else 0 end) as s
     from brand_aliases a join brands b on b.id=a.brand_id
     where b.status='published' and (a.alias_key like $1 || '%' or (length($1) >= 3 and a.alias_key % $1))
     order by b.id, s desc`, [key]);
  const products = await q.query(
    `select p.slug, p.name, b.name as brand from products p join brands b on b.id=p.brand_id
     where p.status='published' and (lower(f_unaccent(p.name)) like '%' || lower(f_unaccent($1)) || '%' or word_similarity(lower(f_unaccent($1)), lower(f_unaccent(p.name))) > 0.5)
     order by word_similarity(lower(f_unaccent($1)), lower(f_unaccent(p.name))) desc limit 5`, [term]);
  const cats = CATEGORIES.filter((c) => [c.de, c.en, ...c.synonyms].some((s) => normKey(s).startsWith(key) && key.length >= 3)).slice(0, 3);
  return [
    ...brands.rows.sort((a, b) => b.s - a.s).slice(0, 5).map((r) => ({ type: 'brand' as const, label: r.name, slug: r.slug })),
    ...cats.map((c) => ({ type: 'category' as const, label: c.de, slug: c.key })),
    ...products.rows.map((r) => ({ type: 'product' as const, label: r.name, slug: r.slug, sub: r.brand })),
  ];
}
