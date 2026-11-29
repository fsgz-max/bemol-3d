// Текстуры: фотореалистичные CC0 (Poly Haven, assets/tex) + процедурные для фирменных элементов
// (терраццо проекта, ковры с кольцами, мрамор verde, постеры и вывески).
// В Node (экспорт для запекания) canvas нет — возвращаем пустые текстуры с теми же параметрами.
import * as THREE from 'three';
import { rndT as rnd, pick as pickR } from './rng.js';
import texMeta from '../assets/tex/meta.json' with { type: 'json' };

const pick = (a) => pickR(a, rnd);
const HAS_DOM = typeof document !== 'undefined';
let maxAniso = 4;
export function setMaxAnisotropy(v) { maxAniso = v; }
export { texMeta };

function tex(w, h, draw, rx = 1, ry = 1) {
  let t;
  if (HAS_DOM) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); t = new THREE.CanvasTexture(c); }
  else t = new THREE.Texture();
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = maxAniso;
  return t;
}
function textTex(w, h, draw) { const t = tex(w, h, draw); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; }

/** @param images {id: HTMLImageElement|HTMLCanvasElement} — загруженные фото-текстуры (в Node — пусто) */
export function makeTextures(images = {}) {
  const T = {};
  const pbrCache = {};
  T.pbr = (id) => {
    if (!pbrCache[id]) {
      const t = images[id] ? new THREE.Texture(images[id]) : new THREE.Texture();
      t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso; t.needsUpdate = !!images[id];
      t.name = id; pbrCache[id] = t;
    }
    return pbrCache[id];
  };
  T.meta = (id) => texMeta[id];

  // терраццо проекта: кремовая база, крошка терракоты, оливы, сливок и бордо (1 тайл = 1,2 м)
  T.terrazzo = tex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#DCD1BC'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${150 + rnd() * 60 | 0},${140 + rnd() * 50 | 0},${120 + rnd() * 40 | 0},.18)`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
    const cols = ['#C47A2C', '#B8692A', '#3E4A35', '#55604A', '#F1E9DA', '#FFFFFF', '#8A6A48', '#A3302A', '#5c5048', '#2B2622'];
    for (let i = 0; i < 4200; i++) {
      g.fillStyle = pick(cols); const x = rnd() * w, y = rnd() * h, s = rnd() < .85 ? 1.5 + rnd() * 4 : 4 + rnd() * 9;
      g.beginPath(); const n = 4 + (rnd() * 3 | 0);
      for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2 + rnd() * .9, r = s * (.45 + rnd() * .7); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
      g.fill();
    }
  });
  // мрамор verde для столешниц
  T.verde = tex(1024, 1024, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#1d3a2b'); gr.addColorStop(.5, '#244633'); gr.addColorStop(1, '#1a3326'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      g.strokeStyle = `rgba(${200 + rnd() * 40 | 0},${220 + rnd() * 30 | 0},${205 + rnd() * 30 | 0},${.08 + rnd() * .35})`; g.lineWidth = .4 + rnd() * (rnd() < .2 ? 4 : 1.4);
      g.beginPath(); let x = rnd() * w, y = rnd() * h; g.moveTo(x, y);
      for (let k = 0; k < 5; k++) { const nx = x + rnd() * 260 - 130, ny = y + rnd() * 260 - 130; g.quadraticCurveTo(x + rnd() * 80 - 40, y + rnd() * 80 - 40, nx, ny); x = nx; y = ny; }
      g.stroke();
    }
  });
  // ковры с концентрическими кольцами (рисунок проекта) + ворс
  T.rugRings = (base, line) => tex(1024, 1024, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    g.strokeStyle = line; g.lineWidth = 11; for (let k = 1; k < 9; k++) { g.beginPath(); g.ellipse(512 + k * 6, 512 - k * 4, k * 60, k * 54, .2, 0, Math.PI * 2); g.stroke(); }
    for (let i = 0; i < 60000; i++) { g.fillStyle = rnd() < .5 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.05)'; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
  });
  T.pleat = tex(256, 64, (g, w, h) => { for (let x = 0; x < w; x += 8) { const gr = g.createLinearGradient(x, 0, x + 8, 0); gr.addColorStop(0, '#f6ead2'); gr.addColorStop(.5, '#e2cfae'); gr.addColorStop(1, '#fff4de'); g.fillStyle = gr; g.fillRect(x, 0, 8, h); } }, 3, 1);
  T.rattan = tex(256, 256, (g, w, h) => { g.fillStyle = '#C98B44'; g.fillRect(0, 0, w, h); g.lineWidth = 6; for (let i = -256; i < 512; i += 24) { for (const [s, c] of [[0, '#8A5424'], [3, '#E0A660']]) { g.strokeStyle = c; g.lineWidth = s ? 2 : 6; g.beginPath(); g.moveTo(i + s, 0); g.lineTo(i + 256 + s, 256); g.stroke(); g.beginPath(); g.moveTo(i + 256 + s, 0); g.lineTo(i + s, 256); g.stroke(); } } }, 3, 2);
  T.ribbed = tex(64, 64, (g, w, h) => { for (let x = 0; x < w; x += 8) { const gr = g.createLinearGradient(x, 0, x + 8, 0); gr.addColorStop(0, '#cfd6cf'); gr.addColorStop(.5, '#f4f6f1'); gr.addColorStop(1, '#bfc8c0'); g.fillStyle = gr; g.fillRect(x, 0, 8, h); } }, 20, 1);

  T.posterLeaf = textTex(256, 360, (g, w, h) => { g.fillStyle = '#3E4A35'; g.fillRect(0, 0, w, h); const leaf = (x, y, rw, rh, r, c) => { g.save(); g.translate(x, y); g.rotate(r); g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2); g.fill(); g.restore(); }; leaf(80, 110, 40, 70, -.4, '#C2412F'); leaf(160, 150, 34, 60, .5, '#D9A15B'); leaf(100, 220, 26, 44, -1, '#EDE4D3'); g.fillStyle = '#EDE4D3'; g.font = '700 46px Oswald'; g.fillText('ЛИСТОПАД', 20, 318); g.font = '500 15px Manrope'; g.fillStyle = '#F3D9A6'; g.fillText('ПОКРОВСКИЙ ПАРК · ОКТЯБРЬ', 20, 342); });
  T.posterB = textTex(256, 360, (g, w, h) => { g.fillStyle = '#A3302A'; g.fillRect(0, 0, w, h); g.fillStyle = '#EDE4D3'; g.font = '700 200px Oswald'; g.fillText('♭', 18, 190); g.font = '600 40px Oswald'; g.fillText('СТОРОНА Б', 20, 300); g.font = '500 14px Manrope'; g.fillStyle = '#F3D9A6'; g.fillText('ВИНИЛ-ВЕЧЕРА ПО ПЯТНИЦАМ', 20, 330); });
  T.artCabinet = textTex(256, 180, (g, w, h) => { g.fillStyle = '#EDE4D3'; g.fillRect(0, 0, w, h); g.globalAlpha = .9; g.fillStyle = '#8FB7A8'; g.beginPath(); g.arc(100, 90, 50, 0, 7); g.fill(); g.fillStyle = '#D9A15B'; g.beginPath(); g.arc(150, 98, 50, 0, 7); g.fill(); });
  T.lightbox = textTex(512, 128, (g, w, h) => { g.fillStyle = '#F4EBDA'; g.fillRect(0, 0, w, h); g.fillStyle = '#1E1612'; g.font = '500 54px Oswald'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('КОФЕ НА ПРОГУЛКУ', w / 2, h / 2 + 2); });
  T.letters = textTex(1024, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 40, 0, 220); gr.addColorStop(0, '#F3D08A'); gr.addColorStop(.5, '#B8893F'); gr.addColorStop(1, '#E8C27A'); g.fillStyle = gr; g.font = '700 210px Oswald'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('БЕМОЛЬ', w / 2, h / 2 + 10); });
  T.busy = textTex(256, 80, (g, w, h) => { g.fillStyle = '#43201A'; g.fillRect(0, 0, w, h); g.fillStyle = '#F3B85A'; g.beginPath(); g.arc(30, 40, 11, 0, 7); g.fill(); g.fillStyle = '#F3D9A6'; g.font = '600 34px Oswald'; g.textBaseline = 'middle'; g.fillText('ЗАНЯТО', 56, 42); });
  T.wcSign = textTex(128, 128, (g, w, h) => { g.fillStyle = '#EDE4D3'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.fillStyle = '#17130F'; g.font = '600 46px Oswald'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('WC', 64, 68); });
  T.staffSign = textTex(256, 64, (g, w, h) => { g.fillStyle = '#EDE4D3'; g.fillRect(0, 0, w, h); g.fillStyle = '#17130F'; g.font = '600 26px Oswald'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ДЛЯ ПЕРСОНАЛА', w / 2, h / 2 + 1); });
  T.talkCard = textTex(256, 128, (g, w, h) => { g.fillStyle = '#EDE4D3'; g.fillRect(0, 0, w, h); g.fillStyle = '#7A1F1A'; g.font = 'italic 600 34px "Cormorant Garamond"'; g.textAlign = 'center'; g.fillText('здесь можно', w / 2, 54); g.fillText('подсесть', w / 2, 94); });
  T.friday = textTex(256, 256, (g, w, h) => { g.fillStyle = '#D9A15B'; g.fillRect(0, 0, w, h); g.fillStyle = '#1E1612'; g.font = '700 120px Oswald'; g.fillText('♭', 20, 130); g.font = '600 34px Oswald'; g.fillText('ПЯТНИЦА', 20, 190); g.fillText('19:00', 20, 232); });
  T.menuBoard = textTex(256, 360, (g, w, h) => { g.fillStyle = '#1E1612'; g.fillRect(0, 0, w, h); g.fillStyle = '#D9A15B'; g.font = '600 30px Oswald'; g.fillText('МЕНЮ ДНЯ', 24, 56); g.fillStyle = '#EDE4D3'; g.font = '500 20px Manrope'; ['Раф «Листопад»', 'Эспрессо-тоник', 'Лимонад с мятой', 'Сбавить тон ♭'].forEach((s, i) => g.fillText(s, 24, 110 + i * 44)); });
  T.record = textTex(256, 256, (g, w, h) => { g.fillStyle = '#0d0c0b'; g.beginPath(); g.arc(128, 128, 127, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.06)'; for (let r = 40; r < 124; r += 3) { g.beginPath(); g.arc(128, 128, r, 0, 7); g.stroke(); } g.fillStyle = '#A3302A'; g.beginPath(); g.arc(128, 128, 36, 0, 7); g.fill(); g.fillStyle = '#EDE4D3'; g.beginPath(); g.arc(128, 128, 4, 0, 7); g.fill(); });
  return T;
}
