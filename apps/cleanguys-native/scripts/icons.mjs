#!/usr/bin/env node
// Draws the app icons and the store graphics from the brand's own logo file (public/cleanguys white transparent.png), so
// they are never a hand edit: node scripts/icons.mjs. On the brand teal the whole mark is white: the logo's teal heart and
// letters would not be readable on it.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); const ROOT = path.resolve(APP, '../..');
const { chromium } = createRequire(path.join(ROOT, 'package.json'))('@playwright/test');
const logo = `data:image/png;base64,${readFileSync(path.join(ROOT, 'public/cleanguys white transparent.png')).toString('base64')}`;
const TEAL = '#007C7A';
// file, width, height, what to draw, its share of the width, background
const OUT = [
  ['assets/icon.png', 1024, 1024, 'house', 0.62, TEAL], ['assets/icon-foreground.png', 1024, 1024, 'house', 0.44, null], ['assets/splash.png', 1242, 1242, 'logo', 0.66, TEAL],
  ['store/ios/app-icon-1024.png', 1024, 1024, 'house', 0.62, TEAL], ['store/android/play-icon-512.png', 512, 512, 'house', 0.62, TEAL], ['store/android/feature-graphic.png', 1024, 500, 'logo', 0.62, TEAL]
];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const page = await browser.newPage();
await page.setContent('<body style="margin:0"><canvas id="c" style="display:block"></canvas></body>');
await page.evaluate(async (src) => {
  const img = new Image(); img.src = src; await img.decode();
  const c = document.createElement('canvas'); const w = c.width = 3696; const h = c.height = Math.round(3696 * img.height / img.width); const x = c.getContext('2d');
  x.drawImage(img, 0, 0, w, h); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
  const a = x.getImageData(0, 0, w, h).data; const has = (i, j) => a[(j * w + i) * 4 + 3] > 20;
  const cols = Array.from({ length: w }, (_, i) => { for (let j = 0; j < h; j += 2) if (has(i, j)) return true; return false; });
  const rows = Array.from({ length: h }, (_, j) => { for (let i = 0; i < w; i += 2) if (has(i, j)) return true; return false; });
  const left = cols.indexOf(true); const gap = cols.indexOf(false, left); // the house ends at the first empty column
  const box = (x0, x1) => [x0, rows.indexOf(true), x1 - x0, rows.lastIndexOf(true) - rows.indexOf(true) + 1];
  window.mark = c; window.parts = { house: box(left, gap), logo: box(left, cols.lastIndexOf(true) + 1) };
}, logo);
for (const [file, w, h, part, share, bg] of OUT) {
  await page.setViewportSize({ width: w, height: h });
  await page.evaluate(([w, h, part, share, bg]) => {
    const c = document.getElementById('c'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
    if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
    const [sx, sy, sw, sh] = window.parts[part]; const dw = w * share; const dh = dw * sh / sw; x.drawImage(window.mark, sx, sy, sw, sh, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }, [w, h, part, share, bg]);
  mkdirSync(path.dirname(path.join(APP, file)), { recursive: true });
  writeFileSync(path.join(APP, file), await page.screenshot({ omitBackground: !bg }));
}
await browser.close(); console.log(`${OUT.length} files written`);
