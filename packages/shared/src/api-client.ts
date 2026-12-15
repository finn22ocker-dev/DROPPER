import { searchParamsToQueryString, type SearchParams } from './schemas';
import type {
  Brand, BrandSummary, ImageSearchResponse, Me, Placement, ProductCard, ProductDetail, Release, SearchResponse, Suggestion,
} from './types';

export class ApiError extends Error {
  constructor(public status: number, message: string, public body?: unknown) {
    super(message);
  }
}

export interface ApiClientOptions {
  baseUrl: string;
  getToken?: () => string | null | Promise<string | null>;
  fetchImpl?: typeof fetch;
}

/** Gemeinsamer API-Client für Web (Client-Komponenten) und Mobile. */
export function createApiClient(opts: ApiClientOptions) {
  const f = opts.fetchImpl ?? fetch;
  async function req<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = opts.getToken ? await opts.getToken() : null;
    const headers = new Headers(init.headers);
    if (token) headers.set('authorization', `Bearer ${token}`);
    if (init.body && !(init.body instanceof FormData) && !headers.has('content-type')) headers.set('content-type', 'application/json');
    const res = await f(`${opts.baseUrl}/api/v1${path}`, { ...init, headers });
    const text = await res.text();
    const body = text ? JSON.parse(text) : null;
    if (!res.ok) throw new ApiError(res.status, body?.error ?? res.statusText, body);
    return body as T;
  }
  const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

  return {
    home: () => req<{ editorial: Release | null; dropsThisWeek: Release[]; newInCatalog: ProductCard[]; hotDeals: ProductCard[]; brands: BrandSummary[]; placements: Placement[] }>('/home'),
    search: (p: Partial<SearchParams>) => req<SearchResponse>(`/search?${searchParamsToQueryString(p)}`),
    suggest: (q: string) => req<{ suggestions: Suggestion[] }>(`/suggest?q=${encodeURIComponent(q)}`),
    product: (slug: string) => req<ProductDetail>(`/products/${encodeURIComponent(slug)}`),
    brands: () => req<{ brands: BrandSummary[] }>('/brands'),
    brand: (slug: string) => req<{ brand: Brand; releases: Release[]; products: ProductCard[] }>(`/brands/${encodeURIComponent(slug)}`),
    releases: (range: 'today' | 'week' | 'all' = 'all') => req<{ releases: Release[] }>(`/releases?range=${range}`),
    release: (slug: string) => req<Release>(`/releases/${encodeURIComponent(slug)}`),
    imageSearch: (form: FormData) => req<ImageSearchResponse>('/image-search', { method: 'POST', body: form }),
    imageSearchStatus: () => req<{ available: boolean; model: string | null; reason?: string }>('/image-search/status'),
    signup: (email: string, password: string) => req<{ access_token: string }>('/auth/signup', json('POST', { email, password })),
    login: (email: string, password: string) => req<{ access_token: string }>('/auth/login', json('POST', { email, password })),
    me: () => req<Me>('/me'),
    state: () => req<{ signedIn: boolean; favorites: string[]; follows: string[]; reminders: string[] }>('/me/state'),
    favorites: () => req<{ items: ProductCard[] }>('/me/favorites'),
    setFavorite: (productId: string, on: boolean) => req<{ ok: true }>(`/me/favorites/${productId}`, { method: on ? 'PUT' : 'DELETE' }),
    follows: () => req<{ brands: BrandSummary[] }>('/me/follows'),
    setFollow: (brandId: string, on: boolean) => req<{ ok: true }>(`/me/follows/${brandId}`, { method: on ? 'PUT' : 'DELETE' }),
    reminders: () => req<{ releases: (Release & { lead_minutes: number })[] }>('/me/reminders'),
    setReminder: (releaseId: string, on: boolean, leadMinutes = 30) =>
      req<{ ok: true }>(`/me/reminders/${releaseId}`, on ? json('PUT', { leadMinutes }) : { method: 'DELETE' }),
    registerPushToken: (token: string, platform: 'ios' | 'android' | 'web') => req<{ ok: true }>('/me/push-tokens', json('POST', { token, platform })),
  };
}
export type ApiClient = ReturnType<typeof createApiClient>;
