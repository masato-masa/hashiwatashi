// アプリアイコン: 海の色の地に、橋でつながる島（コード製 SVG）。  node scripts/build-icons.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const sharp = require('sharp');

// sprites.ts の bridgeSvg / islandSvg を、そのまま使う（ts を直接読み込む）
const { bridgeSvg, islandSvg } = await import('../src/ui/sprites.ts');
void readFileSync;
const body =
  bridgeSvg(0, 0, 100, 100, 100, 2) + bridgeSvg(1, 100, 100, 100, 0, 1) + islandSvg(0, 0, 100, 3, 'idle') + islandSvg(1, 100, 100, 3, 'done') + islandSvg(2, 100, 0, 1, 'idle');
const svg = (size) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">` +
  `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8ecde8"/><stop offset="1" stop-color="#5fa9cc"/></linearGradient></defs>` +
  `<rect width="100" height="100" fill="url(#s)"/>` +
  `<g transform="translate(50 50) scale(0.5) translate(-50 -50)">${body}</g></svg>`;
for (const [size, name] of [[192, 'icon-192.png'], [512, 'icon-512.png'], [180, 'apple-touch-icon.png'], [64, 'favicon.png']]) {
  await sharp(Buffer.from(svg(size))).png({ compressionLevel: 9 }).toFile(`public/${name}`);
}
console.log('icons done');
