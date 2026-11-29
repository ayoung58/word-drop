/**
 * Downloads the two Chakra Petch WOFF2 weights that the game needs and writes
 * a @font-face CSS file alongside them.  Uses only Node built-ins (https, fs).
 *
 * Run once: node scripts/download-fonts.mjs
 * Output:
 *   public/fonts/chakra-petch-600.woff2
 *   public/fonts/chakra-petch-700.woff2
 *   public/fonts/chakra-petch.css
 */
import { createWriteStream, mkdirSync, writeFileSync } from 'fs';
import { get }                                          from 'https';
import { join, dirname }                                from 'path';
import { fileURLToPath }                                from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FONTS_DIR = join(__dirname, '..', 'public', 'fonts');

/** Follows redirects and returns the response body as a string. */
function fetchText(url, headers = {}) {
  return new Promise((resolve, reject) => {
    get(url, { headers }, (res) => {
      if (res.statusCode === 301 || res.statusCode === 302) {
        fetchText(res.headers.location, headers).then(resolve, reject);
        return;
      }
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end',  ()  => resolve(body));
      res.on('error', reject);
    }).on('error', reject);
  });
}

/** Downloads a binary URL to a local file, following redirects. */
function fetchFile(url, dest) {
  return new Promise((resolve, reject) => {
    get(url, { headers: { 'User-Agent': UA } }, (res) => {
      if (res.statusCode === 301 || res.statusCode === 302) {
        fetchFile(res.headers.location, dest).then(resolve, reject);
        return;
      }
      const file = createWriteStream(dest);
      res.pipe(file);
      file.on('finish', () => file.close(resolve));
      file.on('error',  reject);
    }).on('error', reject);
  });
}

// A desktop Chrome UA so Google Fonts returns WOFF2 (the most compressed format).
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

mkdirSync(FONTS_DIR, { recursive: true });

console.log('Fetching Google Fonts CSS…');
const css = await fetchText(
  'https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@600;700&display=swap',
  { 'User-Agent': UA },
);

if (!css.includes('woff2')) {
  console.error('Error: no WOFF2 URLs found.  CSS snippet:', css.slice(0, 200));
  process.exit(1);
}

// Extract (font-weight, url) pairs from the CSS.
// Google Fonts returns multiple @font-face blocks per weight (one per Unicode range).
// The last block for each weight is the basic Latin subset, which covers all ASCII
// letters the game needs and is the smallest file. We keep only that last entry.
const faceRe = /font-weight:\s*(\d+)[\s\S]*?url\((https:\/\/[^)]+\.woff2)\)/g;
const allFaces = [...css.matchAll(faceRe)].map((m) => ({ weight: m[1], url: m[2] }));

// Deduplicate: keep the last entry per weight (= basic Latin subset).
const latestByWeight = new Map();
for (const face of allFaces) latestByWeight.set(face.weight, face.url);
const faces = [...latestByWeight.entries()].map(([weight, url]) => ({ weight, url }));

if (faces.length === 0) {
  // Fallback: grab every woff2 URL in document order and assign weights 600, 700.
  const urlRe  = /url\((https:\/\/[^)]+\.woff2)\)/g;
  const urls   = [...css.matchAll(urlRe)].map((m) => m[1]);
  faces.push(...[600, 700].map((w, i) => ({ weight: String(w), url: urls[i] ?? urls[0] })));
}

for (const { weight, url } of faces) {
  const name = `chakra-petch-${weight}.woff2`;
  const dest = join(FONTS_DIR, name);
  console.log(`Downloading ${name}…`);
  await fetchFile(url, dest);
  console.log(`✓  ${name}`);
}

// Write the @font-face CSS that index.html will reference instead of Google Fonts.
const fontCss = `/* Chakra Petch — self-hosted.  Source: Google Fonts.  Licence: SIL Open Font Licence 1.1. */
@font-face {
  font-family: 'Chakra Petch';
  font-style:  normal;
  font-weight: 600;
  font-display: swap;
  src: url('./chakra-petch-600.woff2') format('woff2');
}
@font-face {
  font-family: 'Chakra Petch';
  font-style:  normal;
  font-weight: 700;
  font-display: swap;
  src: url('./chakra-petch-700.woff2') format('woff2');
}
`;

writeFileSync(join(FONTS_DIR, 'chakra-petch.css'), fontCss, 'utf8');
console.log('✓  chakra-petch.css');
console.log('Done.  All font files are in public/fonts/.');
