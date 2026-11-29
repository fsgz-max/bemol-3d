// Сборка.
//  docs/       — для GitHub Pages: index.html + assets/ (текстуры, модели, запечённый свет отдельными файлами — грузятся параллельно и кэшируются)
//  bemol-3d.html — автономный файл: всё встроено (работает офлайн на компьютере)
// three.js, код, стили и шрифты — внутри HTML, без CDN и import map → Telegram/Safari на iPhone с iOS 14+.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const rd = (p, enc = 'utf8') => fs.readFileSync(path.join(ROOT, p), enc);
const exists = (p) => fs.existsSync(path.join(ROOT, p));
const kb = (n) => (n / 1024).toFixed(0) + ' КБ';

const js = await esbuild.build({
  entryPoints: [path.join(ROOT, 'src/main.js')], bundle: true, minify: true, format: 'iife',
  target: ['safari14', 'ios14', 'chrome90', 'firefox90'], write: false, legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"' },
});
const bundle = js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');

// шрифты: кириллица и латиница нужных начертаний
const FONTS = [['oswald', ['500', '600', '700'], 'normal'], ['manrope', ['400', '500', '600'], 'normal'], ['cormorant-garamond', ['500', '600'], 'italic']];
let fontCss = '';
for (const [pkg, weights, style] of FONTS) for (const w of weights) {
  const css = rd(`node_modules/@fontsource/${pkg}/${w}${style === 'italic' ? '-italic' : ''}.css`);
  for (const block of css.match(/@font-face\s*{[^}]*}/g)) {
    const m = block.match(/url\(\.\/files\/([^)]+?-(cyrillic|latin)-\d+-(?:normal|italic)\.woff2)\)/); if (!m) continue;
    const data = rd(`node_modules/@fontsource/${pkg}/files/${m[1]}`, null).toString('base64');
    fontCss += `@font-face{font-family:'${block.match(/font-family:\s*'([^']+)'/)[1]}';font-style:${style};font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${data}) format('woff2');unicode-range:${block.match(/unicode-range:\s*([^;]+);/)[1]}}\n`;
  }
}

// ассеты: путь внутри assets/ → файл
const files = {};
for (const f of fs.readdirSync(path.join(ROOT, 'assets/tex'))) if (f.endsWith('.webp')) files['tex/' + f] = 'assets/tex/' + f;
for (const f of fs.readdirSync(path.join(ROOT, 'assets/models'))) if (f.endsWith('.glb')) files['models/' + f] = 'assets/models/' + f;
let bake = null;
const need = ['uv1.bin', 'bake-meta.json', 'lightmaps.json', 'lightmap-day.webp', 'lightmap-eve.webp'].map(f => 'bake/out/' + f);
if (!process.env.NOBAKE && need.every(exists)) {
  const lm = JSON.parse(rd('bake/out/lightmaps.json'));
  if (lm.day && lm.eve) {
    bake = { meta: JSON.parse(rd('bake/out/bake-meta.json')), scales: { day: lm.day.scale, eve: lm.eve.scale }, files: { uv1: 'bake/uv1.bin', day: 'bake/lightmap-day.webp', eve: 'bake/lightmap-eve.webp' } };
    for (const f of ['uv1.bin', 'lightmap-day.webp', 'lightmap-eve.webp']) files['bake/' + f] = 'bake/out/' + f;
    if (exists('bake/out/lightmap-day-m.webp') && exists('bake/out/lightmap-eve-m.webp')) {
      Object.assign(bake.files, { dayM: 'bake/lightmap-day-m.webp', eveM: 'bake/lightmap-eve-m.webp' });
      files['bake/lightmap-day-m.webp'] = 'bake/out/lightmap-day-m.webp'; files['bake/lightmap-eve-m.webp'] = 'bake/out/lightmap-eve-m.webp';
    }
  }
}
if (!bake) console.warn('⚠ запечённого света нет — страница будет с обычным освещением (npm run bake)');

const css = rd('src/styles.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n\s*/g, '\n');
const page = (extra) => rd('src/index.html').replace('/*FONTS*/', () => fontCss).replace('/*STYLES*/', () => css)
  .replace('<!--BAKE-->', () => `<script>window.__BAKE__=${JSON.stringify(bake)};${extra}</script>`)
  .replace('<!--APP-->', () => `<script>${bundle}</script>`);

// 1) GitHub Pages
const DOCS = path.join(ROOT, 'docs');
fs.rmSync(path.join(DOCS, 'assets'), { recursive: true, force: true });
let assetBytes = 0;
for (const [rel, src] of Object.entries(files)) { const dst = path.join(DOCS, 'assets', rel); fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(path.join(ROOT, src), dst); assetBytes += fs.statSync(dst).size; }
const htmlPages = page('');
fs.writeFileSync(path.join(DOCS, 'index.html'), htmlPages); fs.writeFileSync(path.join(DOCS, '.nojekyll'), '');

// 2) автономный файл: всё внутри (для запечённого света — облегчённые карты, если есть)
const mime = (f) => f.endsWith('.webp') ? 'image/webp' : f.endsWith('.glb') ? 'model/gltf-binary' : 'application/octet-stream';
const embed = {};
for (const [rel, src] of Object.entries(files)) {
  if (bake?.files.dayM && (rel === 'bake/lightmap-day.webp' || rel === 'bake/lightmap-eve.webp')) continue;
  embed[rel] = `data:${mime(rel)};base64,` + rd(src, null).toString('base64');
}
if (bake?.files.dayM) { embed['bake/lightmap-day.webp'] = embed['bake/lightmap-day-m.webp']; embed['bake/lightmap-eve.webp'] = embed['bake/lightmap-eve-m.webp']; }
const htmlSolo = page(`window.__ASSETS__=${JSON.stringify(embed)};`);
fs.writeFileSync(path.join(ROOT, 'bemol-3d.html'), htmlSolo);
console.log(`docs/index.html ${kb(Buffer.byteLength(htmlPages))} + assets ${kb(assetBytes)} (${Object.keys(files).length} файлов); bemol-3d.html ${kb(Buffer.byteLength(htmlSolo))}; код ${kb(Buffer.byteLength(bundle))}`);
