import { defineConfig } from 'vitest/config';
import { existsSync } from 'node:fs';
import path from 'node:path';

// Tests laufen gegen eine eigene Datenbank (TEST_DATABASE_URL), niemals gegen Entwicklungs- oder Produktionsdaten.
const root = path.resolve(import.meta.dirname, '../..');
for (const f of ['.env.test', '.env']) if (existsSync(path.join(root, f))) process.loadEnvFile(path.join(root, f));
const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) throw new Error('TEST_DATABASE_URL fehlt (siehe .env.example)');

export default defineConfig({
  test: {
    globalSetup: ['./test/global-setup.ts'],
    env: { DATABASE_URL: testUrl, APP_ENV: 'test', AUTH_PROVIDER: 'local', AUTH_JWT_SECRET: process.env.AUTH_JWT_SECRET ?? 'test-secret-0123456789abcdef0123456789abcdef' },
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
});
