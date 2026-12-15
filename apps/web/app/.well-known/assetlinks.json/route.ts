/** Android App Links (SHA-256 des Signaturzertifikats per Env). */
export function GET() {
  return Response.json([{ relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: 'app.dropindex.mobile', sha256_cert_fingerprints: (process.env.ANDROID_SHA256_CERT ?? '').split(',').filter(Boolean) } }]);
}
