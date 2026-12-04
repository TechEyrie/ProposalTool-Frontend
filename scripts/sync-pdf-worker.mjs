/**
 * Copies pdf.js' worker into public/ so the browser can load it from the same
 * origin. Runs before dev/build; no CDN dependency and no bundler magic.
 */
import fs from 'node:fs';
import path from 'node:path';

const source = path.join(process.cwd(), 'node_modules', 'pdfjs-dist', 'build', 'pdf.worker.min.mjs');
const target = path.join(process.cwd(), 'public', 'pdf.worker.min.mjs');

if (!fs.existsSync(source)) {
  console.error('pdfjs-dist worker not found; run npm install first.');
  process.exit(1);
}

fs.mkdirSync(path.dirname(target), { recursive: true });
fs.copyFileSync(source, target);
console.log(`pdf worker ready (${Math.round(fs.statSync(target).size / 1024)} KB)`);
