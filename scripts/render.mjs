#!/usr/bin/env node
// Render a frame-by-frame canvas page to MP4 (H.264, yuv420p, faststart) or to PNG stills.
//
//   node scripts/render.mjs examples/before-after.html                       -> out/before-after.mp4
//   node scripts/render.mjs examples/before-after.html --query "ar=9:16"      -> any URL options
//   node scripts/render.mjs examples/before-after.html --only 0,48,200        -> PNG stills to check
//   node scripts/render.mjs page.html --out path/to/video.mp4
//
// Page contract: a <canvas id="c">, window.__N (frame count), window.__fps, window.frame(n) that draws frame n
// (called in order 0..N-1, so simulations can step once per frame), and window.__ready = true when loaded.
// Needs Google Chrome (or set CHROME=/path/to/chrome) and ffmpeg on PATH.
import puppeteer from 'puppeteer-core';
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const file = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
if (!file) { console.error('usage: node scripts/render.mjs page.html [--query "ar=9:16"] [--only 0,48] [--out out.mp4]'); process.exit(2); }

function chrome() {
  if (process.env.CHROME) return process.env.CHROME;
  for (const c of ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
    'C:/Program Files/Google/Chrome/Application/chrome.exe']) if (existsSync(c)) return c;
  for (const b of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) { try { return execFileSync('which', [b]).toString().trim(); } catch {} }
  throw new Error('Chrome not found: set CHROME=/path/to/chrome');
}

const name = path.basename(file, '.html');
const out = path.resolve(opt('--out') || path.join('out', `${name}.mp4`));
mkdirSync(path.dirname(out), { recursive: true });
const url = pathToFileURL(path.resolve(file)); url.search = 'render=1' + (opt('--query') ? '&' + opt('--query') : '');

const browser = await puppeteer.launch({ executablePath: chrome(), headless: true, args: ['--allow-file-access-from-files'] });
const errors = [];
try {
  const page = await browser.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url.href, { waitUntil: 'load' });
  await page.waitForFunction('window.__ready === true', { timeout: 30000 });
  const { N, fps } = await page.evaluate(() => ({ N: window.__N, fps: window.__fps }));
  const grab = n => page.evaluate(n => { window.frame(n); return document.getElementById('c').toDataURL('image/png'); }, n);
  const png = d => Buffer.from(d.split(',')[1], 'base64');

  if (opt('--only')) {
    const want = new Set(opt('--only').split(',').map(Number)), dir = path.join(path.dirname(out), `${name}-stills`);
    mkdirSync(dir, { recursive: true });
    for (let n = 0; n <= Math.max(...want); n++) { const d = await grab(n); if (want.has(n)) writeFileSync(path.join(dir, `${name}-${n}.png`), png(d)); }
    console.log(`stills in ${dir}`);
  } else {
    const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', '-preset', 'slow', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let n = 0; n < N; n++) {
      if (!ff.stdin.write(png(await grab(n)))) await new Promise(r => ff.stdin.once('drain', r));
      if (n % fps === 0) process.stdout.write(`\r${n}/${N}`);
    }
    ff.stdin.end(); const code = await new Promise(r => ff.on('close', r));
    if (code !== 0) throw new Error(`ffmpeg exited with ${code}`);
    console.log(`\r${N} frames, ${(N / fps).toFixed(2)} s -> ${out}`);
  }
} finally { await browser.close(); }
if (errors.length) { console.error('page errors:\n' + errors.join('\n')); process.exit(1); }
