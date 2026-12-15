import { z } from 'zod';

export const SORTS = ['relevance', 'newest', 'price_asc', 'price_desc', 'discount'] as const;
export type Sort = (typeof SORTS)[number];

const list = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((v) => (v === undefined ? [] : (Array.isArray(v) ? v : v.split(',')).map((s) => s.trim()).filter(Boolean)));
const num = z.union([z.string(), z.number()]).optional().transform((v, ctx) => {
  if (v === undefined || v === '') return undefined;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) { ctx.addIssue({ code: 'custom', message: 'Ungültige Zahl' }); return z.NEVER; }
  return n;
});
const bool = z.union([z.string(), z.boolean()]).optional().transform((v) => v === true || v === '1' || v === 'true');

export const SearchParamsSchema = z.object({
  q: z.string().max(200).optional().transform((v) => v?.trim() || undefined),
  brand: list,
  category: list,
  size: list,
  color: list,
  minPrice: num,
  maxPrice: num,
  inStock: bool,
  releasedFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  minDiscount: num,
  deals: bool,
  sort: z.enum(SORTS).optional(),
  page: num,
});
export type SearchParams = z.output<typeof SearchParamsSchema>;

/** Filterzustand <-> URL-Parameter (teilbar). Leere Werte werden weggelassen. */
export function searchParamsToQueryString(p: Partial<SearchParams>): string {
  const u = new URLSearchParams();
  if (p.q) u.set('q', p.q);
  for (const k of ['brand', 'category', 'size', 'color'] as const) {
    const v = p[k];
    if (v && v.length) u.set(k, v.join(','));
  }
  if (p.minPrice !== undefined) u.set('minPrice', String(p.minPrice));
  if (p.maxPrice !== undefined) u.set('maxPrice', String(p.maxPrice));
  if (p.inStock) u.set('inStock', '1');
  if (p.releasedFrom) u.set('releasedFrom', p.releasedFrom);
  if (p.minDiscount !== undefined) u.set('minDiscount', String(p.minDiscount));
  if (p.deals) u.set('deals', '1');
  if (p.sort && p.sort !== 'relevance') u.set('sort', p.sort);
  if (p.page && p.page > 1) u.set('page', String(p.page));
  return u.toString();
}

export function parseSearchParams(input: URLSearchParams | Record<string, string | string[] | undefined>): SearchParams {
  const obj: Record<string, unknown> = {};
  if (input instanceof URLSearchParams) input.forEach((v, k) => { obj[k] = v; });
  else Object.assign(obj, input);
  const r = SearchParamsSchema.safeParse(obj);
  return r.success ? r.data : SearchParamsSchema.parse({});
}

export const AD_FORMATS = ['home_banner', 'deals_sponsored', 'featured_drop'] as const;
export type AdFormat = (typeof AD_FORMATS)[number];

const httpsUrl = z.string().url().max(500).refine((u) => u.startsWith('https://'), 'Nur https-URLs');

export const CampaignInputSchema = z
  .object({
    brandId: z.string().uuid(),
    format: z.enum(AD_FORMATS),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    durationDays: z.number().int().positive().max(90),
    title: z.string().trim().min(3).max(60),
    body: z.string().trim().max(140).optional(),
    targetUrl: httpsUrl.optional(),
    offerId: z.string().uuid().optional(),
    releaseId: z.string().uuid().optional(),
    creativePath: z.string().max(300).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.format === 'home_banner' && (!v.targetUrl || !v.creativePath))
      ctx.addIssue({ code: 'custom', message: 'Banner benötigt Motiv und Ziel-URL', path: ['format'] });
    if (v.format === 'deals_sponsored' && !v.offerId)
      ctx.addIssue({ code: 'custom', message: 'Gesponserter Deal benötigt ein freigegebenes Angebot', path: ['offerId'] });
    if (v.format === 'featured_drop' && !v.releaseId)
      ctx.addIssue({ code: 'custom', message: 'Hervorgehobener Drop benötigt einen Release', path: ['releaseId'] });
  });
export type CampaignInput = z.infer<typeof CampaignInputSchema>;

export const BrandClaimSchema = z.object({
  brandId: z.string().uuid(),
  companyName: z.string().trim().min(2).max(120),
  contactEmail: z.string().email().max(200),
  evidenceUrl: httpsUrl.optional(),
  message: z.string().trim().max(1000).optional(),
});

export const ReminderSchema = z.object({
  releaseId: z.string().uuid(),
  leadMinutes: z.number().int().min(0).max(10080).default(30),
});

export const NotificationPrefsSchema = z.object({
  pushEnabled: z.boolean(),
  emailEnabled: z.boolean(),
  dropReminders: z.boolean(),
  followedBrandDrops: z.boolean(),
  defaultLeadMinutes: z.number().int().min(0).max(10080),
  quietStart: z.number().int().min(0).max(23).nullable(),
  quietEnd: z.number().int().min(0).max(23).nullable(),
  timezone: z.string().min(1).max(64),
});
export type NotificationPrefs = z.infer<typeof NotificationPrefsSchema>;

export const PushTokenSchema = z.object({
  token: z.string().min(10).max(300),
  platform: z.enum(['ios', 'android', 'web']),
});

export const CredentialsSchema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(8).max(200),
});

export const CropSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  w: z.number().gt(0).max(1),
  h: z.number().gt(0).max(1),
});
export type Crop = z.infer<typeof CropSchema>;
