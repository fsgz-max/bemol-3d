// Сборка в ОДИН самодостаточный HTML: three.js, код, стили, шрифты и запечённый свет внутри.
// Никаких CDN и import map → работает в Telegram/Safari на iPhone с iOS 14+, офлайн и с GitHub Pages.
// Результат: docs/index.html (для GitHub Pages) и bemol-3d.html (тот же файл для отправки/офлайна).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const rd = (p, enc = 'utf8') => fs.readFileSync(path.join(ROOT, p), enc);
const exists = (p) => fs.existsSync(path.join(ROOT, p));

// ---------- JS ----------
const js = await esbuild.build({
  entryPoints: [path.join(ROOT, 'src/main.js')], bundle: true, minify: true, format: 'iife',
  target: ['safari14', 'ios14', 'chrome90', 'firefox90'], write: false, legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"' },
});
const bundle = js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');

// ---------- шрифты (только кириллица и латиница нужных начертаний) ----------
const FONTS = [
  ['oswald', ['500', '600', '700'], 'normal'],
  ['manrope', ['400', '500', '600'], 'normal'],
  ['cormorant-garamond', ['500', '600'], 'italic'],
];
let fontCss = '';
for (const [pkg, weights, style] of FONTS) {
  for (const w of weights) {
    const css = rd(`node_modules/@fontsource/${pkg}/${w}${style === 'italic' ? '-italic' : ''}.css`);
    for (const block of css.match(/@font-face\s*{[^}]*}/g)) {
      const m = block.match(/url\(\.\/files\/([^)]+?-(cyrillic|latin)-\d+-(?:normal|italic)\.woff2)\)/);
      if (!m) continue;
      const data = rd(`node_modules/@fontsource/${pkg}/files/${m[1]}`, null).toString('base64');
      const family = block.match(/font-family:\s*'([^']+)'/)[1];
      const range = block.match(/unicode-range:\s*([^;]+);/)[1];
      fontCss += `@font-face{font-family:'${family}';font-style:${style};font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${data}) format('woff2');unicode-range:${range}}\n`;
    }
  }
}

// ---------- запечённый свет ----------
let bakeTag = '<script>window.__BAKE__=null</script>';
const need = ['bake/out/uv1.bin', 'bake/out/bake-meta.json', 'bake/out/lightmaps.json', 'bake/out/lightmap-day.webp', 'bake/out/lightmap-eve.webp'];
if (need.every(exists)) {
  const lm = JSON.parse(rd('bake/out/lightmaps.json'));
  if (lm.day && lm.eve) {
    const B = {
      meta: JSON.parse(rd('bake/out/bake-meta.json')),
      scales: { day: lm.day.scale, eve: lm.eve.scale },
      uv1: rd('bake/out/uv1.bin', null).toString('base64'),
      day: 'data:image/webp;base64,' + rd('bake/out/lightmap-day.webp', null).toString('base64'),
      eve: 'data:image/webp;base64,' + rd('bake/out/lightmap-eve.webp', null).toString('base64'),
    };
    bakeTag = `<script>window.__BAKE__=${JSON.stringify(B)}</script>`;
  }
} else console.warn('⚠ запечённого света нет — страница будет с обычным освещением (npm run bake)');

const css = rd('src/styles.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n\s*/g, '\n');
let html = rd('src/index.html')
  .replace('/*FONTS*/', () => fontCss)
  .replace('/*STYLES*/', () => css)
  .replace('<!--BAKE-->', () => bakeTag)
  .replace('<!--APP-->', () => `<script>${bundle}</script>`);

fs.mkdirSync(path.join(ROOT, 'docs'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'docs/index.html'), html);
fs.writeFileSync(path.join(ROOT, 'bemol-3d.html'), html);
fs.writeFileSync(path.join(ROOT, 'docs/.nojekyll'), '');
const kb = (s) => (Buffer.byteLength(s) / 1024).toFixed(0) + ' КБ';
console.log(`готово: docs/index.html и bemol-3d.html — ${kb(html)} (код ${kb(bundle)}, шрифты ${kb(fontCss)}, свет ${kb(bakeTag)})`);
