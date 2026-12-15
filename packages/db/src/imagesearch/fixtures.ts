import sharp from 'sharp';

/**
 * Reproduzierbare Testbilder für die Bildsuche: synthetische „Produktfotos“, ein Handy-Screenshot,
 * in den ein Katalogbild eingebettet ist (mit UI-Leisten), und ein themenfremdes Bild.
 * Werden in automatisierten Tests (Fixture-Embedder) und im Prüfskript gegen das echte Modell verwendet.
 */
const svg = (w: number, h: number, body: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`);

/** Einfache Kleidungsstück-Silhouette (Hoodie) in einer Farbe, optional mit Streifen. */
export async function garmentImage(color: string, opts: { stripes?: string; bg?: string } = {}): Promise<Buffer> {
  const stripes = opts.stripes
    ? Array.from({ length: 6 }, (_, i) => `<rect x="150" y="${300 + i * 70}" width="500" height="22" fill="${opts.stripes}"/>`).join('')
    : '';
  return sharp(svg(800, 1000, `
    <rect width="800" height="1000" fill="${opts.bg ?? '#f2f2f2'}"/>
    <path d="M250 150 Q400 60 550 150 L720 300 L650 420 L600 380 L600 900 L200 900 L200 380 L150 420 L80 300 Z" fill="${color}"/>
    ${stripes}
    <circle cx="400" cy="170" r="55" fill="${opts.bg ?? '#f2f2f2'}"/>`)).jpeg({ quality: 92 }).toBuffer();
}

/** Bettet ein Bild wie in einem Social-Media-Screenshot ein. Gibt Bild und relativen Ausschnitt des Pieces zurück. */
export async function screenshotOf(image: Buffer): Promise<{ screenshot: Buffer; crop: { x: number; y: number; w: number; h: number } }> {
  const W = 1170, H = 2532, top = 420, imgW = 1170, imgH = Math.round((imgW * 1000) / 800);
  const resized = await sharp(image).resize(imgW, imgH).toBuffer();
  const ui = svg(W, H, `
    <rect width="${W}" height="${H}" fill="#000"/>
    <rect y="0" width="${W}" height="140" fill="#111"/>
    <circle cx="90" cy="300" r="50" fill="#555"/><rect x="170" y="270" width="380" height="30" rx="8" fill="#ddd"/>
    <rect x="40" y="${top + imgH + 40}" width="700" height="34" rx="8" fill="#ddd"/>
    <rect x="40" y="${top + imgH + 100}" width="980" height="26" rx="8" fill="#888"/>
    <rect y="${H - 180}" width="${W}" height="180" fill="#111"/>`);
  const screenshot = await sharp(ui).composite([{ input: resized, top, left: 0 }]).jpeg({ quality: 85 }).toBuffer();
  return { screenshot, crop: { x: 0, y: top / H, w: 1, h: imgH / H } };
}

/** Themenfremdes Bild (Landschaft aus Himmel, Wiese, Sonne) – darf keinen verlässlichen Treffer liefern. */
export async function offTopicImage(): Promise<Buffer> {
  return sharp(svg(1000, 750, `
    <defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b6cd4"/><stop offset="1" stop-color="#9fd3ff"/></linearGradient></defs>
    <rect width="1000" height="450" fill="url(#s)"/><rect y="450" width="1000" height="300" fill="#2f8f2f"/>
    <circle cx="780" cy="150" r="80" fill="#ffd84a"/>`)).jpeg({ quality: 90 }).toBuffer();
}
