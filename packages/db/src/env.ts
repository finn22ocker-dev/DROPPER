import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Lädt .env aus dem Repo-Root (falls vorhanden), ohne gesetzte Variablen zu überschreiben. */
export function loadEnv() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
  for (const f of ['.env.local', '.env']) {
    const p = path.join(root, f);
    if (existsSync(p)) process.loadEnvFile(p);
  }
}
