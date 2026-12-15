import { importProductsCsv } from '@dropindex/db';
import { db } from '@/lib/server/db';
import { requireAdmin } from '@/lib/server/auth';
import { HttpError, json, route } from '@/lib/server/http';

export const POST = route(async (req: Request) => {
  const admin = await requireAdmin(req);
  const form = await req.formData();
  const file = form.get('file');
  if (!(file instanceof File)) throw new HttpError(400, 'CSV-Datei fehlt');
  if (file.size > 5 * 1024 * 1024) throw new HttpError(413, 'CSV zu groß (max. 5 MB)');
  const source = String(form.get('source') || 'csv-admin').toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 60);
  const commit = form.get('commit') === '1';
  const publish = form.get('publish') === '1';
  const report = await importProductsCsv(db(), await file.text(), {
    sourceSlug: source, sourceName: `CSV: ${source}`, dryRun: !commit, actorId: admin, status: publish ? 'published' : 'pending_review',
  });
  return json(report);
});
