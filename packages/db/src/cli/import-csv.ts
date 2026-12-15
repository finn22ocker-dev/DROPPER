import { readFile, writeFile } from 'node:fs/promises';
import { loadEnv } from '../env';
import { closePool, getPool } from '../client';
import { importProductsCsv } from '../catalog/csv-import';

loadEnv();
const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const source = args.find((a) => a.startsWith('--source='))?.split('=')[1] ?? 'csv-manual';
const commit = args.includes('--commit');
const reportPath = args.find((a) => a.startsWith('--report='))?.split('=')[1];
if (!file) {
  console.log('Aufruf: pnpm import:csv <datei.csv> [--source=slug] [--commit] [--report=bericht.json]\nOhne --commit nur Vorschau.');
  process.exit(2);
}
const report = await importProductsCsv(getPool(), await readFile(file, 'utf8'), { sourceSlug: source, dryRun: !commit });
console.log(`${report.dryRun ? 'VORSCHAU' : 'IMPORT'}: ${JSON.stringify(report.totals)}`);
for (const r of report.rows.filter((x) => x.status === 'error' || x.status === 'duplicate')) {
  console.log(`  Zeile ${r.line} [${r.status}] ${r.external_ref ?? ''}: ${r.messages.join('; ')}`);
}
if (reportPath) await writeFile(reportPath, JSON.stringify(report, null, 2));
await closePool();
