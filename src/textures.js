// Процедурные canvas-текстуры (терраццо, паркет, сапели, постеры…).
// Генерируются в браузере за доли секунды и ничего не весят в файле.
// В Node (экспорт для запекания) canvas нет — возвращаем пустые текстуры с теми же repeat.
import * as THREE from 'three';
import { rndT as rnd, pick as pickR } from './rng.js';

const pick = (a) => pickR(a, rnd);
const HAS_DOM = typeof document !== 'undefined';
let maxAniso = 4;
export function setMaxAnisotropy(v) { maxAniso = v; }

function tex(w, h, draw, rx = 1, ry = 1) {
  let t;
  if (HAS_DOM) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    t = new THREE.CanvasTexture(c);
  } else {
    t = new THREE.Texture();
  }
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = maxAniso;
  return t;
}
function textTex(w, h, draw) { const t = tex(w, h, draw); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; }

export function makeTextures() {
  const T = {};
  T.terrazzo = (rx, ry, base = '#D8CCB6') => tex(512, 512, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); const cols = ['#C47A2C', '#C47A2C', '#3E4A35', '#3E4A35', '#F1E9DA', '#8A6A48', '#A3302A', '#5c5048']; for (let i = 0; i < 1100; i++) { g.fillStyle = pick(cols); const x = rnd() * w, y = rnd() * h, s = 2 + rnd() * 8; g.beginPath(); for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 + rnd() * .8, r = s * (.5 + rnd() * .6); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.fill(); } }, rx, ry);
  T.parquet = (rx, ry) => tex(512, 480, (g, w, h) => { g.fillStyle = '#2a1a10'; g.fillRect(0, 0, w, h); const cw = 64, Wd = 24, s = cw * .55; for (let c = 0; c < w / cw; c++) { const x0 = c * cw, sg = c % 2 ? 1 : -1; for (let y = -2 * cw; y < h + 2 * cw; y += Wd) { const v = 40 + rnd() * 28; g.fillStyle = `hsl(25,38%,${v * .45}%)`; g.beginPath(); g.moveTo(x0 + 1, y); g.lineTo(x0 + cw - 1, y + sg * s); g.lineTo(x0 + cw - 1, y + sg * s + Wd - 2); g.lineTo(x0 + 1, y + Wd - 2); g.fill(); g.strokeStyle = 'rgba(255,220,180,.05)'; for (let k = 0; k < 3; k++) { g.beginPath(); const yy = y + 4 + k * 6; g.moveTo(x0 + 2, yy); g.lineTo(x0 + cw - 2, yy + sg * s); g.stroke(); } } } }, rx, ry);
  T.oliveTiles = (rx, ry) => tex(256, 256, (g, w, h) => { g.fillStyle = '#26301f'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 32) for (let y = 0; y < h; y += 128) { const l = 24 + rnd() * 8; const gr = g.createLinearGradient(x, 0, x + 32, 0); gr.addColorStop(0, `hsl(95,16%,${l + 6}%)`); gr.addColorStop(.5, `hsl(95,16%,${l}%)`); gr.addColorStop(1, `hsl(95,16%,${l - 3}%)`); g.fillStyle = gr; g.fillRect(x + 2, y + 2, 28, 124); } }, rx, ry);
  T.sapele = (rx, ry, grid = true) => tex(512, 512, (g, w, h) => { g.fillStyle = '#4a2219'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(${rnd() < .5 ? 20 : 120},${rnd() < .5 ? 8 : 50},0,${.05 + rnd() * .12})`; g.lineWidth = 1 + rnd() * 2; const x = rnd() * w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + rnd() * 10 - 5, h * .3, x + rnd() * 10 - 5, h * .6, x + rnd() * 8 - 4, h); g.stroke(); } if (grid) { g.fillStyle = '#24100b'; for (let k = 0; k <= w; k += 128) { g.fillRect(k - 3, 0, 6, h); g.fillRect(0, k - 3, w, 6); } g.fillStyle = 'rgba(255,190,140,.08)'; for (let k = 0; k <= w; k += 128) { g.fillRect(k + 3, 0, 2, h); g.fillRect(0, k + 3, w, 2); } } }, rx, ry);
  T.slats = (rx, ry, light = true) => tex(256, 256, (g, w, h) => { g.fillStyle = light ? '#6b4a2c' : '#140c07'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 32) { const l = light ? 58 + rnd() * 10 : 24 + rnd() * 6; g.fillStyle = `hsl(${light ? 30 : 24},${light ? 38 : 35}%,${l}%)`; g.fillRect(x + 3, 0, 26, h); g.strokeStyle = 'rgba(0,0,0,.08)'; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(x + 6 + k * 6, 0); g.lineTo(x + 6 + k * 6 + rnd() * 3, h); g.stroke(); } } }, rx, ry);
  T.deck = (rx, ry) => tex(256, 256, (g, w, h) => { g.fillStyle = '#4d3522'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 32) { g.fillStyle = `hsl(30,34%,${46 + rnd() * 10}%)`; g.fillRect(0, y + 2, w, 28); } }, rx, ry);
  T.grass = tex(256, 256, (g, w, h) => { g.fillStyle = '#55703f'; g.fillRect(0, 0, w, h); for (let i = 0; i < 4000; i++) { g.fillStyle = `hsla(${85 + rnd() * 25},${30 + rnd() * 20}%,${26 + rnd() * 20}%,.6)`; g.fillRect(rnd() * w, rnd() * h, 1.5, 3); } }, 60, 60);
  T.pave = (rx, ry) => tex(256, 256, (g, w, h) => { g.fillStyle = '#8d877c'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 32) for (let x = (y / 32 % 2) * 32; x < w + 64; x += 64) { g.fillStyle = `hsl(35,6%,${58 + rnd() * 10}%)`; g.fillRect(x - 62, y + 2, 60, 28); } }, rx, ry);
  T.rugRings = (base, line) => tex(512, 512, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); g.strokeStyle = line; g.lineWidth = 6; for (let k = 1; k < 9; k++) { g.beginPath(); g.ellipse(256 + k * 3, 256 - k * 2, k * 30, k * 27, .2, 0, Math.PI * 2); g.stroke(); } });
  T.pleat = tex(256, 64, (g, w, h) => { for (let x = 0; x < w; x += 8) { const gr = g.createLinearGradient(x, 0, x + 8, 0); gr.addColorStop(0, '#f6ead2'); gr.addColorStop(.5, '#e2cfae'); gr.addColorStop(1, '#fff4de'); g.fillStyle = gr; g.fillRect(x, 0, 8, h); } }, 3, 1);
  T.rattan = tex(64, 64, (g, w, h) => { g.fillStyle = '#CC8E46'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8A5424'; g.lineWidth = 2; for (let i = -64; i < 128; i += 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.stroke(); g.beginPath(); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); } }, 3, 2);
  T.verde = tex(256, 256, (g, w, h) => { g.fillStyle = '#1f3a2c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(220,235,220,${.15 + rnd() * .3})`; g.lineWidth = .5 + rnd() * 1.6; g.beginPath(); let x = rnd() * w, y = rnd() * h; g.moveTo(x, y); g.bezierCurveTo(x + rnd() * 120 - 60, y + rnd() * 120 - 60, x + rnd() * 160 - 80, y + rnd() * 160 - 80, x + rnd() * 200 - 100, y + rnd() * 200 - 100); g.stroke(); } });
  T.curtain = tex(256, 64, (g, w, h) => { for (let x = 0; x < w; x += 16) { const gr = g.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, '#2c3726'); gr.addColorStop(.5, '#4d5c40'); gr.addColorStop(1, '#2a3424'); g.fillStyle = gr; g.fillRect(x, 0, 16, h); } }, 6, 1);
  T.ribbed = tex(64, 64, (g, w, h) => { for (let x = 0; x < w; x += 8) { const gr = g.createLinearGradient(x, 0, x + 8, 0); gr.addColorStop(0, '#cfd6cf'); gr.addColorStop(.5, '#f4f6f1'); gr.addColorStop(1, '#bfc8c0'); g.fillStyle = gr; g.fillRect(x, 0, 8, h); } }, 20, 1);

  T.posterLeaf = textTex(256, 360, (g, w, h) => { g.fillStyle = '#3E4A35'; g.fillRect(0, 0, w, h); const leaf = (x, y, rw, rh, r, c) => { g.save(); g.translate(x, y); g.rotate(r); g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2); g.fill(); g.restore(); }; leaf(80, 110, 40, 70, -.4, '#C2412F'); leaf(160, 150, 34, 60, .5, '#D9A15B'); leaf(100, 220, 26, 44, -1, '#EDE4D3'); g.fillStyle = '#EDE4D3'; g.font = '700 46px Oswald'; g.fillText('ЛИСТОПАД', 20, 318); g.font = '500 15px Manrope'; g.fillStyle = '#F3D9A6'; g.fillText('ПОКРОВСКИЙ ПАРК · ОКТЯБРЬ', 20, 342); });
  T.posterB = textTex(256, 360, (g, w, h) => { g.fillStyle = '#A3302A'; g.fillRect(0, 0, w, h); g.fillStyle = '#EDE4D3'; g.font = '700 200px Oswald'; g.fillText('♭', 18, 190); g.font = '600 40px Oswald'; g.fillText('СТОРОНА Б', 20, 300); g.font = '500 14px Manrope'; g.fillStyle = '#F3D9A6'; g.fillText('ВИНИЛ-ВЕЧЕРА ПО ПЯТНИЦАМ', 20, 330); });
  T.artCabinet = textTex(256, 180, (g, w, h) => { g.fillStyle = '#EDE4D3'; g.fillRect(0, 0, w, h); g.globalAlpha = .9; g.fillStyle = '#8FB7A8'; g.beginPath(); g.arc(100, 90, 50, 0, 7); g.fill(); g.fillStyle = '#D9A15B'; g.beginPath(); g.arc(150, 98, 50, 0, 7); g.fill(); });
  T.lightbox = textTex(512, 128, (g, w, h) => { g.fillStyle = '#F4EBDA'; g.fillRect(0, 0, w, h); g.fillStyle = '#1E1612'; g.font = '500 54px Oswald'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('КОФЕ НА ПРОГУЛКУ', w / 2, h / 2 + 2); });
  T.letters = textTex(1024, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 40, 0, 220); gr.addColorStop(0, '#F3D08A'); gr.addColorStop(.5, '#B8893F'); gr.addColorStop(1, '#E8C27A'); g.fillStyle = gr; g.font = '700 210px Oswald'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('БЕМОЛЬ', w / 2, h / 2 + 10); });
  T.busy = textTex(256, 80, (g, w, h) => { g.fillStyle = '#43201A'; g.fillRect(0, 0, w, h); g.fillStyle = '#F3B85A'; g.beginPath(); g.arc(30, 40, 11, 0, 7); g.fill(); g.fillStyle = '#F3D9A6'; g.font = '600 34px Oswald'; g.textBaseline = 'middle'; g.fillText('ЗАНЯТО', 56, 42); });
  T.talkCard = textTex(256, 128, (g, w, h) => { g.fillStyle = '#EDE4D3'; g.fillRect(0, 0, w, h); g.fillStyle = '#7A1F1A'; g.font = 'italic 600 34px "Cormorant Garamond"'; g.textAlign = 'center'; g.fillText('здесь можно', w / 2, 54); g.fillText('подсесть', w / 2, 94); });
  T.friday = textTex(256, 256, (g, w, h) => { g.fillStyle = '#D9A15B'; g.fillRect(0, 0, w, h); g.fillStyle = '#1E1612'; g.font = '700 120px Oswald'; g.fillText('♭', 20, 130); g.font = '600 34px Oswald'; g.fillText('ПЯТНИЦА', 20, 190); g.fillText('19:00', 20, 232); });
  T.menuBoard = textTex(256, 360, (g, w, h) => { g.fillStyle = '#1E1612'; g.fillRect(0, 0, w, h); g.fillStyle = '#D9A15B'; g.font = '600 30px Oswald'; g.fillText('МЕНЮ ДНЯ', 24, 56); g.fillStyle = '#EDE4D3'; g.font = '500 20px Manrope'; ['Раф «Листопад»', 'Эспрессо-тоник', 'Лимонад с мятой', 'Сбавить тон ♭'].forEach((s, i) => g.fillText(s, 24, 110 + i * 44)); });
  return T;
}
