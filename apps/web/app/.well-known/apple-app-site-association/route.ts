/** Universal Links für die iOS-App (Team-ID per Env). */
export function GET() {
  const appId = `${process.env.APPLE_TEAM_ID ?? 'TEAMID'}.app.dropindex.mobile`;
  return Response.json({ applinks: { details: [{ appIDs: [appId], components: [{ '/': '/produkt/*' }, { '/': '/marken/*' }, { '/': '/release/*' }, { '/': '/suche*' }] }] } });
}
