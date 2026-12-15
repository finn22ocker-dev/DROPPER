import type { AdFormat } from './schemas';

export type Availability = 'in_stock' | 'out_of_stock' | 'preorder' | 'unknown';
export type ReleaseStatus = 'announced' | 'live' | 'sold_out' | 'postponed' | 'cancelled';

export interface BrandSummary {
  id: string;
  slug: string;
  name: string;
  country: string | null;
  segment: string;
  logo_url: string | null;
}

export interface Brand extends BrandSummary {
  description: string | null;
  official_url: string;
  official_channel: string;
  instagram_url: string | null;
  source_url: string;
  verified_at: string | null;
  verification_status: 'verified' | 'pending' | 'failed';
  aliases: string[];
  product_count: number;
  follower_count: number;
}

export interface ProductCard {
  id: string;
  slug: string;
  name: string;
  brand: { slug: string; name: string };
  category: string;
  color_family: string | null;
  image: string | null;
  price_cents: number | null;
  compare_at_cents: number | null;
  discount_pct: number | null;
  availability: Availability;
  offer_count: number;
  last_checked_at: string | null;
  sponsored?: { campaign_id: string; label: string };
}

export interface OfferDetail {
  id: string;
  shop: { slug: string; name: string; url: string };
  url: string;
  price_cents: number | null;
  compare_at_cents: number | null;
  compare_at_basis: string | null;
  discount_pct: number | null;
  currency: string;
  availability: Availability;
  last_checked_at: string | null;
  stale: boolean;
  sizes: { size: string; available: boolean | null }[];
  source_name: string | null;
}

export interface ProductDetail extends Omit<ProductCard, 'image'> {
  description: string | null;
  color: string | null;
  source_category: string | null;
  images: { url: string; alt: string | null }[];
  variants: { size: string | null; color: string | null }[];
  offers: OfferDetail[];
  releases: Release[];
  brand: { slug: string; name: string; official_url: string };
}

export interface Release {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  brand: { slug: string; name: string };
  product_slug: string | null;
  release_date: string;
  release_at: string | null;
  time_confirmed: boolean;
  status: ReleaseStatus;
  retail_price_cents: number | null;
  image_url: string | null;
  source_url: string;
  editorial_pick: boolean;
  sponsored?: { campaign_id: string; label: string };
}

export interface Facet { value: string; label: string; count: number }

export interface SearchResponse {
  items: ProductCard[];
  total: number;
  page: number;
  pageSize: number;
  matchedBrands: BrandSummary[];
  interpreted: { brand?: string[]; category?: string; color?: string; text?: string };
  facets: { brand: Facet[]; category: Facet[]; size: Facet[]; color: Facet[] };
  sortsAvailable: string[];
}

export interface Suggestion { type: 'brand' | 'product' | 'category'; label: string; slug: string; sub?: string }

export type MatchTier = 'likely' | 'similar' | 'none';
export interface ImageSearchHit extends ProductCard { score: number; tier: Exclude<MatchTier, 'none'>; reasons: string[] }
export interface ImageSearchResponse {
  status: 'ok' | 'unavailable';
  tier: MatchTier;
  thresholds: { likely: number; similar: number; margin: number };
  hits: ImageSearchHit[];
  ocr_hints: string[];
  model: string | null;
}

export interface Placement {
  campaign_id: string;
  format: AdFormat;
  label: string;
  title: string;
  body: string | null;
  image_url: string | null;
  target_url: string | null;
  product?: ProductCard;
  release?: Release;
}

export interface CampaignSummary {
  id: string;
  brand_id: string;
  brand_name: string;
  format: AdFormat;
  status: string;
  payment_status: string;
  title: string;
  starts_at: string;
  ends_at: string;
  price_cents: number;
  impressions: number;
  clicks: number;
  ctr: number | null;
  rejection_reason: string | null;
}

export interface Me {
  id: string;
  email: string | null;
  role: 'user' | 'admin';
  locale: 'de' | 'en';
  timezone: string;
  brands: { id: string; slug: string; name: string; role: string }[];
}
