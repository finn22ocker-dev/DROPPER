import { readFile, writeFile } from 'node:fs/promises';
import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';
import { loadEnv } from '../env';
import { closePool, getPool } from '../client';
import { verifyBrandUrl } from '../catalog/verify';
import { DATA_DIR } from '../seed';

/**
 * Prüft offizielle Webauftritte und schreibt Prüfdatum/Status zurück in data/brands.csv (versioniert)
 * und – falls DATABASE_URL gesetzt – in die Datenbank. Instagram-/TikTok-Kanäle werden manuell geprüft.
 * Optionen: --all (auch bereits verifizierte erneut prüfen), --limit=N, --concurrency=N
 */
loadEnv();
const all = process.argv.includes('--all');
const limit = Number(process.argv.find((a) => a.startsWith('--limit='))?.split('=')[1] ?? Infinity);
const conc = Number(process.argv.find((a) => a.startsWith('--concurrency='))?.split('=')[1] ?? 8);
const file = `${DATA_DIR}/brands.csv`;
const rows = parse(await readFile(file, 'utf8'), { columns: true, skip_empty_lines: true }) as Record<string, string>[];
const today = new Date().toISOString().slice(0, 10);
const todo = rows.filter((r) => r.official_channel === 'website' && (all || r.verification_status !== 'verified')).slice(0, limit);
console.log(`Prüfe ${todo.length} Marken …`);
let ok = 0, failed = 0;
const queue = [...todo];
await Promise.all(Array.from({ length: conc }, async () => {
  for (let r = queue.shift(); r; r = queue.shift()) {
    const out = await verifyBrandUrl(r.name!, r.official_url!);
    if (out.ok) { r.verification_status = 'verified'; r.verified_at = today; ok++; }
    else { r.verification_status = 'failed'; failed++; }
    r.verification_note = `${today}: ${out.note}${out.finalUrl && out.finalUrl !== r.official_url ? ` → ${out.finalUrl}` : ''}`;
    console.log(`${out.ok ? '✓' : '✗'} ${r.slug}: ${out.note}`);
  }
}));
await writeFile(file, stringify(rows, { header: true, columns: Object.keys(rows[0]!) }));
console.log(`Fertig: ${ok} verifiziert, ${failed} fehlgeschlagen. data/brands.csv aktualisiert.`);
if (process.env.DATABASE_URL) {
  const db = getPool();
  for (const r of todo) {
    await db.query(`update brands set verification_status=$2, verified_at=nullif($3,'')::date, verification_note=$4 where slug=$1`,
      [r.slug, r.verification_status, r.verified_at, r.verification_note]);
  }
  await closePool();
}
