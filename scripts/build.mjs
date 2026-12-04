/**
 * Inline game.js, three.js and the art slots into one offline HTML file.
 * Same shape as a DSH Game Studio build: canvas#game, window.THREE, window.GAME.
 */
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const mime = {
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

function inlineSafe(text) {
  return String(text).replace(/<\/(script)/gi, '<\\/$1');
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

const manifest = JSON.parse(await readFile(join(root, 'game.json'), 'utf8'));
const code = await readFile(join(root, 'game.js'), 'utf8');
let ledger = { assets: {} };
try { ledger = JSON.parse(await readFile(join(root, 'assets', 'ASSETS.json'), 'utf8')); } catch { /* slots still inline */ }

const assets = {};
for (const [slot, spec] of Object.entries(manifest.slots)) {
  const bytes = await readFile(join(root, spec.file));
  const type = mime[extname(spec.file).toLowerCase()] || 'application/octet-stream';
  assets[slot] = `data:${type};base64,${bytes.toString('base64')}`;
}

const game = {
  title: manifest.title,
  rules: manifest.rules || {},
  slots: Object.fromEntries(Object.entries(manifest.slots).map(([slot, spec]) => [slot, {
    tile: spec.tile === true,
    custom: ledger.assets?.[slot] !== undefined && ledger.assets[slot].source !== 'template',
  }])),
  assets,
};

const bundled = await esbuild.build({
  stdin: {
    contents: `import * as THREE from 'three';\nwindow.THREE = THREE;\n`,
    resolveDir: root,
    sourcefile: 'three-entry.js',
  },
  bundle: true,
  format: 'iife',
  write: false,
  minify: true,
  legalComments: 'none',
  logLevel: 'silent',
});
const threeSource = bundled.outputFiles[0].text;

const csp = [
  "default-src 'none'",
  "img-src data: blob:",
  "media-src data: blob:",
  "font-src data:",
  "style-src 'unsafe-inline'",
  "script-src 'unsafe-inline'",
  "connect-src 'none'",
  "form-action 'none'",
].join('; ');

const shellStyle = 'html,body{margin:0;width:100%;height:100%;height:100dvh;overflow:hidden;background:#9fd0ee;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;overscroll-behavior:none}'
  + 'canvas{display:block;width:100vw;height:100vh;height:100dvh;touch-action:none;outline:none;-webkit-tap-highlight-color:transparent}';

const html = [
  '<!doctype html>',
  '<html lang="zh-CN"><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">',
  `<meta http-equiv="Content-Security-Policy" content="${csp}">`,
  `<title>${escapeHtml(manifest.title)}</title>`,
  `<style>${shellStyle}</style></head><body>`,
  '<canvas id="game" tabindex="0"></canvas>',
  `<script>${inlineSafe(threeSource)}</script>`,
  `<script>window.addEventListener("keydown",function(e){if(e.key==="Escape")try{parent.postMessage({type:"dsh-wall-escape"},"*")}catch(_){}});window.GAME=${inlineSafe(JSON.stringify(game))};</script>`,
  `<script>${inlineSafe(code)}</script>`,
  '</body></html>',
  '',
].join('\n');

await mkdir(join(root, 'dist'), { recursive: true });
await writeFile(join(root, 'dist', 'index.html'), html);
const kb = (Buffer.byteLength(html) / 1024).toFixed(0);
console.log(`dist/index.html  ${kb} KB`);
