import { loadEnv } from '../env';
import { closePool, getPool } from '../client';
import { checkBrands, checkBrandsInDb, loadBrandFiles, MIN_BRANDS } from '../catalog/brands';
import { DATA_DIR } from '../seed';

loadEnv();
const files = await loadBrandFiles(DATA_DIR);
const r = checkBrands(files.brands, files.aliases);
console.log('Katalogprüfung (data/brands.csv)');
console.log(`  Zeilen gesamt:            ${r.total}`);
console.log(`  strukturell gültig/eindeutig: ${r.structurallyValid}`);
console.log(`  mit Prüfdatum verifiziert: ${r.verified}`);
console.log(`  Prüfung ausstehend:       ${r.pending}`);
console.log(`  Prüfung fehlgeschlagen:   ${r.failed}`);
for (const i of r.issues) console.log(`  ✗ Zeile ${i.line}${i.slug ? ` (${i.slug})` : ''}: ${i.message}`);
if (r.missingRequired.length) console.log(`  ✗ Pflichtmarken ohne Verifizierung: ${r.missingRequired.join(', ')}`);

let dbOk = true;
if (process.env.DATABASE_URL) {
  try {
    const d = await checkBrandsInDb(getPool());
    console.log(`Datenbank: ${d.published} veröffentlicht, ${d.verified} verifiziert, Pflichtmarken: ${d.requiredPresent.join(', ') || '–'}`);
    dbOk = d.complete;
  } catch (e) {
    console.log(`Datenbank nicht prüfbar: ${(e as Error).message}`);
    dbOk = false;
  }
  await closePool();
}
if (r.complete && dbOk) {
  console.log(`✓ VOLLSTÄNDIG: ≥ ${MIN_BRANDS} gültige, eindeutige, verifizierte Marken inkl. NOFS und 6PM`);
} else {
  console.log(`✗ UNVOLLSTÄNDIG: ${r.verified}/${MIN_BRANDS} verifizierte Marken. „pnpm brands:verify“ mit Internetzugang ausführen (siehe README).`);
  process.exitCode = 1;
}
