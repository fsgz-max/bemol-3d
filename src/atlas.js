// Развёртка для запечённого света (lightmap UV). Используется только при экспорте:
// у каждого примитива уже есть своя развёртка uv0 без самоналожений (грань куба, бок цилиндра,
// сфера…), поэтому каждую связную «карту» просто укладываем прямоугольником в общий атлас
// пропорционально её размеру в метрах. Готовые uv1 сохраняются в файл и встраиваются в страницу.

class UF { constructor(n) { this.p = new Int32Array(n); for (let i = 0; i < n; i++) this.p[i] = i; }
  f(a) { while (this.p[a] !== a) { this.p[a] = this.p[this.p[a]]; a = this.p[a]; } return a; }
  u(a, b) { a = this.f(a); b = this.f(b); if (a !== b) this.p[Math.max(a, b)] = Math.min(a, b); } }

function chartsOfPart(geo, r) {
  const P = geo.attributes.position.array, N = geo.attributes.normal.array, UV = (geo.attributes.uvc || geo.attributes.uv).array, I = geo.index.array;
  const uf = new UF(r.vc);
  for (let i = r.i0; i < r.i0 + r.ic; i += 3) { uf.u(I[i] - r.v0, I[i + 1] - r.v0); uf.u(I[i + 1] - r.v0, I[i + 2] - r.v0); }
  if (r.dups) for (const [d, src] of r.dups) uf.u(d, src);
  if (r.whole) for (let k = 1; k < r.vc; k++) uf.u(0, k); // вершины, раздвоенные проекцией текстуры, — одна карта
  if (r.nonIndexed) { // сварить совпадающие вершины (позиция + нормаль + uv0)
    const seen = new Map();
    for (let k = 0; k < r.vc; k++) {
      const a = (r.v0 + k);
      const key = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2], N[a * 3], N[a * 3 + 1], N[a * 3 + 2], UV[a * 2], UV[a * 2 + 1]].map(x => Math.round(x * 1e4)).join(',');
      if (seen.has(key)) uf.u(seen.get(key), k); else seen.set(key, k);
    }
  }
  const id = new Int32Array(r.vc), charts = [], map = new Map();
  for (let k = 0; k < r.vc; k++) { const root = uf.f(k); if (!map.has(root)) { map.set(root, charts.length); charts.push({ umin: 1e9, umax: -1e9, vmin: 1e9, vmax: -1e9, wu: 0, wv: 0, w: 0, area: 0, ny: 0, ymax: -1e9, ymin: 1e9 }); } id[k] = map.get(root); }
  for (let k = 0; k < r.vc; k++) {
    const c = charts[id[k]], a = r.v0 + k, u = UV[a * 2], v = UV[a * 2 + 1];
    c.umin = Math.min(c.umin, u); c.umax = Math.max(c.umax, u); c.vmin = Math.min(c.vmin, v); c.vmax = Math.max(c.vmax, v);
    c.ymax = Math.max(c.ymax, P[a * 3 + 1]); c.ymin = Math.min(c.ymin, P[a * 3 + 1]);
  }
  for (let i = r.i0; i < r.i0 + r.ic; i += 3) {
    const a = I[i], b = I[i + 1], cc = I[i + 2], c = charts[id[a - r.v0]];
    const e1 = [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]];
    const e2 = [P[cc * 3] - P[a * 3], P[cc * 3 + 1] - P[a * 3 + 1], P[cc * 3 + 2] - P[a * 3 + 2]];
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const area = Math.hypot(...cr) / 2; c.area += area; c.ny += area ? cr[1] / 2 : 0;
    const d1u = UV[b * 2] - UV[a * 2], d1v = UV[b * 2 + 1] - UV[a * 2 + 1], d2u = UV[cc * 2] - UV[a * 2], d2v = UV[cc * 2 + 1] - UV[a * 2 + 1];
    const det = d1u * d2v - d2u * d1v; if (Math.abs(det) < 1e-12) continue;
    const dPdu = e1.map((x, j) => (x * d2v - e2[j] * d1v) / det), dPdv = e2.map((x, j) => (x * d1u - e1[j] * d2u) / det);
    const w = Math.abs(det) / 2; c.wu += Math.hypot(...dPdu) * w; c.wv += Math.hypot(...dPdv) * w; c.w += w;
  }
  return { id, charts };
}

/**
 * @param batches  [{mesh, partRanges}] — только запекаемые пакеты
 * @returns {{uv1: Float32Array[], rects: number[][], density:number, size:number}}
 */
export function buildAtlas(batches, { size = 2048, pad = 2, minTex = 2 } = {}) {
  const all = []; const perBatch = [];
  for (const b of batches) {
    const geo = b.mesh.geometry; const list = [];
    const k = b.lm ?? 1; // вес плотности: экстерьер и крыша получают меньше места
    for (const r of b.partRanges) {
      const { id, charts } = chartsOfPart(geo, r);
      charts.forEach(c => { c.idx = all.length; c.k = k * (r.lm ?? 1); if (c.area > 0 && c.ny / c.area > .9 && c.ymin > 3.3) c.k *= .15; all.push(c); }); // верхние торцы стен под крышей
      list.push({ r, id, charts });
    }
    perBatch.push(list);
  }
  for (const c of all) {
    c.du = Math.max(c.umax - c.umin, 0); c.dv = Math.max(c.vmax - c.vmin, 0);
    c.Lu = c.w ? c.wu / c.w : 0; c.Lv = c.w ? c.wv / c.w : 0;
  }
  const dims = (d) => all.map(c => {
    let w = Math.max(minTex, Math.ceil(c.du * c.Lu * d * c.k)), h = Math.max(minTex, Math.ceil(c.dv * c.Lv * d * c.k));
    w = Math.min(w, size - 2 * pad); h = Math.min(h, size - 2 * pad);
    const rot = h > w; if (rot) [w, h] = [h, w];
    return { c, w: w + 2 * pad, h: h + 2 * pad, iw: w, ih: h, rot };
  });
  const pack = (rs) => {
    const order = rs.map((r, i) => i).sort((a, b) => rs[b].h - rs[a].h || rs[b].w - rs[a].w || a - b);
    let x = 0, y = 0, shelfH = 0;
    for (const i of order) { const r = rs[i]; if (x + r.w > size) { y += shelfH; x = 0; shelfH = 0; } r.x = x; r.y = y; x += r.w; shelfH = Math.max(shelfH, r.h); }
    return y + shelfH <= size;
  };
  let lo = 2, hi = 2000, best = null, bestD = 0;
  for (let it = 0; it < 26; it++) { const d = (lo + hi) / 2; const rs = dims(d); if (pack(rs)) { best = rs; bestD = d; lo = d; } else hi = d; }
  if (!best) throw new Error('атлас не уложился');
  // uv1 для каждой вершины (GL-соглашение: v=0 внизу, пиксель-строка 0 — низ картинки Blender)
  const uv1 = perBatch.map((list, bi) => {
    const geo = batches[bi].mesh.geometry, UV = (geo.attributes.uvc || geo.attributes.uv).array, out = new Float32Array(geo.attributes.position.count * 2);
    for (const { r, id, charts } of list) for (let k = 0; k < r.vc; k++) {
      const a = r.v0 + k, c = charts[id[k]], R = best[c.idx];
      const s = c.du > 1e-9 ? (UV[a * 2] - c.umin) / c.du : .5, t = c.dv > 1e-9 ? (UV[a * 2 + 1] - c.vmin) / c.dv : .5;
      const [ls, lt] = R.rot ? [t, s] : [s, t];
      out[a * 2] = (R.x + pad + ls * R.iw) / size; out[a * 2 + 1] = (R.y + pad + lt * R.ih) / size;
    }
    return out;
  });
  const rects = best.map(r => [r.x, r.y, r.w, r.h]);
  const used = best.reduce((s, r) => s + r.w * r.h, 0) / (size * size);
  return { uv1, rects, density: bestD, size, pad, fill: used, charts: all.length };
}
