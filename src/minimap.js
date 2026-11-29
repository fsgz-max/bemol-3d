// Мини-план павильона (по листу 04): где камера и куда смотрит; тап по плану — перейти туда.
import { OX, OZ } from './builders.js';

const X0 = -.9, X1 = 16.1, Z0 = -.9, Z1 = 12.3; // границы плана, м

export function createMinimap({ el, zones, colliders, onPick }) {
  const cv = document.createElement('canvas'); el.appendChild(cv);
  const g = cv.getContext('2d');
  let W = 0, Hh = 0, dpr = 1, sc = 1, cam = null, active = null;
  const walls = colliders.filter(c => c.y2 - c.y1 > 2);
  function resize() {
    const r = el.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1);
    W = r.width; Hh = r.height; cv.width = W * dpr; cv.height = Hh * dpr; cv.style.width = W + 'px'; cv.style.height = Hh + 'px';
    sc = Math.min((W - 12) / (X1 - X0), (Hh - 12) / (Z1 - Z0)); draw();
  }
  const px = (x) => (W - (X1 - X0) * sc) / 2 + (x - X0) * sc, pz = (z) => (Hh - (Z1 - Z0) * sc) / 2 + (z - Z0) * sc;
  function draw() {
    if (!W) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, Hh);
    // терраса и пандус
    g.fillStyle = 'rgba(160,120,85,.35)'; g.fillRect(px(0), pz(6.5), 15.16 * sc, 3.08 * sc); g.fillRect(px(13.62), pz(9.58), 1.46 * sc, 2.4 * sc);
    // зоны
    for (const z of zones) {
      if (z.id === 'terrace') continue; const [x1, x2, z1, z2] = z.rect;
      g.fillStyle = z.color + (active === z.id ? 'cc' : '55'); g.fillRect(px(x1), pz(z1), (x2 - x1) * sc, (z2 - z1) * sc);
    }
    g.fillStyle = 'rgba(80,80,80,.5)'; g.fillRect(px(8.85), pz(0), 6.31 * sc, 3 * sc); // кухня и санузлы
    // стены и стекло
    for (const c of walls) {
      const glassLine = (c.z2 - c.z1 < .2 && Math.abs(c.z1 - 6.45) < .1) || (c.x2 - c.x1 < .2 && Math.abs(c.x1 + .05) < .1 && c.z1 > 2.3);
      g.fillStyle = glassLine ? 'rgba(170,205,215,.9)' : '#EDE4D3';
      g.fillRect(px(c.x1), pz(c.z1), Math.max(1.5, (c.x2 - c.x1) * sc), Math.max(1.5, (c.z2 - c.z1) * sc));
    }
    // подписи кодов зон
    g.font = `600 ${Math.max(9, sc * .62)}px Oswald, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const z of zones) { const [x1, x2, z1, z2] = z.rect; g.fillStyle = 'rgba(237,228,211,.85)'; g.fillText(z.code, px((x1 + x2) / 2), pz((z1 + z2) / 2)); }
    // камера
    if (cam) {
      const x = Math.min(W - 6, Math.max(6, px(cam.x))), y = Math.min(Hh - 6, Math.max(6, pz(cam.z))), a = cam.yaw, fov = .5, R = 22; // за краем плана — прижимаем к краю
      const grd = g.createRadialGradient(x, y, 0, x, y, R); grd.addColorStop(0, 'rgba(217,161,91,.75)'); grd.addColorStop(1, 'rgba(217,161,91,0)');
      g.fillStyle = grd; g.beginPath(); g.moveTo(x, y); g.arc(x, y, R, a - fov - Math.PI / 2, a + fov - Math.PI / 2); g.closePath(); g.fill();
      g.fillStyle = '#D9A15B'; g.strokeStyle = '#17130F'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill(); g.stroke();
    }
  }
  cv.addEventListener('click', (e) => {
    const r = cv.getBoundingClientRect(); const x = X0 + (e.clientX - r.left - (W - (X1 - X0) * sc) / 2) / sc, z = Z0 + (e.clientY - r.top - (Hh - (Z1 - Z0) * sc) / 2) / sc;
    onPick?.(x, z);
  });
  new ResizeObserver(resize).observe(el);
  return {
    // камера в мировых координатах → план
    update(camera, target) {
      const x = camera.position.x + OX, z = camera.position.z + OZ;
      const dx = target.x - camera.position.x, dz = target.z - camera.position.z;
      // угол на плане: 0 — смотрим на север (−z)
      const yaw = Math.atan2(dx, -dz);
      if (cam && Math.abs(cam.x - x) < .02 && Math.abs(cam.z - z) < .02 && Math.abs(cam.yaw - yaw) < .01) return;
      cam = { x, z, yaw }; draw();
    },
    setActive(id) { if (active !== id) { active = id; draw(); } },
    resize,
  };
}
