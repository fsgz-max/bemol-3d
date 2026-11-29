// HTML-подписи над сценой (зоны, шкала тишины, мебель) + раздвигание: подписи не налезают друг на друга.
import * as THREE from 'three';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { plane } from './builders.js';

export function createLabels({ container, B, scaleGroup, zones, objects }) {
  const renderer = new CSS2DRenderer(); container.appendChild(renderer.domElement);
  const zoneG = new THREE.Group(), objG = new THREE.Group(); B.add(zoneG, objG);
  const all = [];
  function lbl(html, cls, x, y, z, parent, prio, data) {
    const d = document.createElement('div'); d.className = 'lbl ' + (cls || ''); d.innerHTML = html;
    const o = new CSS2DObject(d); o.position.set(x, y, z); parent.add(o); all.push({ o, el: d, prio, data }); return o;
  }
  for (const z of zones) {
    const [x1, x2, z1, z2] = z.rect;
    if (z.id !== 'terrace' && !z.noView) {
      const m = new THREE.MeshBasicMaterial({ color: z.color, transparent: true, opacity: .5, depthWrite: false });
      const p = plane(x2 - x1 - .06, z2 - z1 - .06, m, (x1 + x2) / 2, .03, (z1 + z2) / 2, 0, -Math.PI / 2, scaleGroup); p.receiveShadow = false;
      const o = lbl(`${z.db}<small>${z.mood}</small>`, 'db', (x1 + x2) / 2, 2.9, (z1 + z2) / 2, scaleGroup, 3, { zone: z });
      o.element.style.color = z.chip || z.color;
    }
    lbl(`${z.code} · ${z.name}<small>${z.area} · ${z.db}</small>`, 'zone', (x1 + x2) / 2, z.id === 'terrace' ? 1.9 : 3.75, (z1 + z2) / 2, zoneG, 2, { zone: z });
  }
  for (const [text, cls, x, y, z, desc] of objects) lbl(text, cls, x, y, z, objG, 1, { object: { name: text, text: desc, pos: [x, y, z] } });

  const setVis = (g, on) => g.traverse(o => { if (o.isCSS2DObject) o.visible = on; });
  setVis(objG, false); setVis(scaleGroup, false);

  function declutter() {
    const shown = all.filter(l => l.o.visible && l.el.style.display !== 'none' && l.el.parentNode);
    const rects = shown.map(l => ({ l, r: l.el.getBoundingClientRect() })).sort((a, b) => b.l.prio - a.l.prio);
    const placed = [];
    for (const { l, r } of rects) {
      const hit = placed.some(p => !(r.right < p.left - 2 || r.left > p.right + 2 || r.bottom < p.top - 2 || r.top > p.bottom + 2));
      l.el.classList.toggle('hidden-overlap', hit); if (!hit) placed.push(r);
    }
  }
  return {
    renderer, zoneG, objG, all,
    setZones: (on) => setVis(zoneG, on),
    setObjects: (on) => setVis(objG, on),
    setScale: (on) => setVis(scaleGroup, on),
    setSize: (w, h) => renderer.setSize(w, h),
    render(scene, camera) { renderer.render(scene, camera); declutter(); },
  };
}
