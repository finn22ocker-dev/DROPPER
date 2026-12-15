import 'server-only';
import { embedderFromEnv, thresholdsFromEnv, type Embedder } from '@dropindex/db';

let e: Embedder | null = null;
export function embedder() {
  e ??= embedderFromEnv();
  return e;
}
export const thresholds = () => thresholdsFromEnv(embedder());
