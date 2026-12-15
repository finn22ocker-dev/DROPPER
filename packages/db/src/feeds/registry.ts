import type { FeedAdapter } from './types';
import { shopifyAdapter } from './shopify';

export const FEED_ADAPTERS: Record<string, FeedAdapter<any>> = {
  [shopifyAdapter.name]: shopifyAdapter,
};
