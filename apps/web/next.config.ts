import type { NextConfig } from 'next';
import path from 'node:path';
import { existsSync } from 'node:fs';

// Gemeinsame .env im Repo-Root (Web, Jobs und Skripte nutzen dieselbe Konfiguration).
for (const f of ['../../.env.local', '../../.env']) {
  const p = path.join(__dirname, f);
  if (existsSync(p)) process.loadEnvFile(p);
}

const nextConfig: NextConfig = {
  transpilePackages: ['@dropindex/shared', '@dropindex/db'],
  serverExternalPackages: ['pg', 'sharp', '@huggingface/transformers', 'onnxruntime-node', 'stripe'],
  outputFileTracingRoot: path.join(__dirname, '../..'),
  images: {
    remotePatterns: [{ protocol: 'https', hostname: 'cdn.shopify.com' }],
  },
  poweredByHeader: false,
  async headers() {
    return [{
      source: '/(.*)',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    }];
  },
};

export default nextConfig;
