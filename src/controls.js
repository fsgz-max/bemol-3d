// Управление камерой: «Облёт» (орбита вокруг макета) и «Прогулка» (вид от лица человека).
//  Облёт: 1 палец/ЛКМ — вращать, 2 пальца/колесо — приблизить, 2 пальца/ПКМ — сдвинуть, двойной тап — приблизиться к точке.
//    Камера не уходит под землю, сдвиг ограничен участком, во внутренних видах камера не проходит сквозь стены.
//  Прогулка: тянуть — осмотреться, тап по полу — пройти туда, WASD/стрелки, колесо — шаг вперёд/назад.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { OX, OZ } from './builders.js';

const EYE = 1.6, BODY = .22;
const toPlan = (v) => ({ x: v.x + OX, z: v.z + OZ });
const floorY = (x, z) => { // высота пола в точке плана
  if (x > 13.6 && x < 15.1 && z > 9.5 && z < 11.95) return -.45 * Math.min(1, Math.max(0, (z - 9.5) / 2.4)); // пандус
  return (x >= -.2 && x <= 15.36 && z >= -.2 && z <= 9.58) ? 0 : -.45;
};

export function createControls({ camera, dom, colliders, invalidate, onInteract }) {
  const orbit = new OrbitControls(camera, dom);
  orbit.enableDamping = true; orbit.dampingFactor = .09;
  orbit.maxPolarAngle = Math.PI * .495; orbit.minDistance = .4; orbit.maxDistance = 60;
  orbit.zoomToCursor = true; orbit.autoRotateSpeed = .5;
  orbit.addEventListener('change', invalidate);
  orbit.addEventListener('start', () => { stopAutoRotate(); onInteract?.('orbit'); });

  const S = { mode: 'orbit', interior: false, yaw: 0, pitch: 0, walkTween: null, keys: new Set(), idleT: 0, autoRotateAllowed: false };
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), ray = new THREE.Ray();

  // ---------- столкновения ----------
  const boxes = colliders.map(c => new THREE.Box3(new THREE.Vector3(c.x1 - OX, c.y1, c.z1 - OZ), new THREE.Vector3(c.x2 - OX, c.y2, c.z2 - OZ)));
  const bodyBoxes = boxes.filter(b => b.max.y > .35); // мешают идти (выше колена)
  function blocked(x, z, y) { // x,z — мировые; y — уровень глаз
    for (const b of bodyBoxes) {
      if (b.max.y < y - EYE + .35 || b.min.y > y - .1) continue;
      if (x > b.min.x - BODY && x < b.max.x + BODY && z > b.min.z - BODY && z < b.max.z + BODY) return true;
    }
    return false;
  }
  function springArm(target, desired) { // «пружинная» камера: не проходит сквозь стены во внутренних видах
    tmp.subVectors(desired, target); const len = tmp.length(); if (len < 1e-3) return desired;
    ray.set(target, tmp.divideScalar(len)); let best = len;
    for (const b of boxes) {
      if (b.containsPoint(target)) continue;
      const hit = ray.intersectBox(b, tmp2); if (hit) { const d = hit.distanceTo(target); if (d < best) best = d; }
    }
    if (best >= len) return desired;
    return tmp2.copy(target).addScaledVector(ray.direction, Math.max(.25, best - .18));
  }
  // ограничение сдвига: цель остаётся над участком
  const limMin = new THREE.Vector3(-6 - OX, -.5, -5 - OZ), limMax = new THREE.Vector3(22 - OX, 4.5, 15 - OZ);

  // ---------- прогулка: свои жесты ----------
  const ptrs = new Map(); let drag = null, lastTap = 0, pinchD = 0;
  function onDown(e) {
    if (S.mode !== 'walk') return;
    dom.setPointerCapture?.(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now() });
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinchD = Math.hypot(a.x - b.x, a.y - b.y); }
    S.walkTween = null; onInteract?.('walk');
  }
  function onMove(e) {
    if (S.mode !== 'walk' || !ptrs.has(e.pointerId)) return;
    const p = ptrs.get(e.pointerId); const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 1) {
      const k = (camera.fov * Math.PI / 180) / dom.clientHeight; // «тяну картинку» как в панорамах
      S.yaw += dx * k; S.pitch = Math.max(-1.35, Math.min(1.35, S.pitch + dy * k)); applyLook(); invalidate();
    } else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
      step((d - pinchD) * .012, 0); pinchD = d;
    }
  }
  function onUp(e) {
    if (S.mode !== 'walk' || !ptrs.has(e.pointerId)) return;
    const p = ptrs.get(e.pointerId); ptrs.delete(e.pointerId);
    const moved = Math.hypot(e.clientX - p.x0, e.clientY - p.y0), dt = performance.now() - p.t0;
    if (moved < 8 && dt < 350 && ptrs.size === 0) walkToScreen(e.clientX, e.clientY);
  }
  dom.addEventListener('pointerdown', onDown); dom.addEventListener('pointermove', onMove);
  dom.addEventListener('pointerup', onUp); dom.addEventListener('pointercancel', (e) => ptrs.delete(e.pointerId));
  dom.addEventListener('wheel', (e) => { if (S.mode !== 'walk') return; e.preventDefault(); step(-Math.sign(e.deltaY) * .6, 0); }, { passive: false });

  function applyLook() {
    tmp.set(-Math.sin(S.yaw) * Math.cos(S.pitch), -Math.sin(S.pitch), -Math.cos(S.yaw) * Math.cos(S.pitch));
    camera.lookAt(tmp.add(camera.position));
  }
  function setLookAt(target) {
    tmp.subVectors(target, camera.position);
    S.yaw = Math.atan2(-tmp.x, -tmp.z); S.pitch = Math.max(-.45, Math.min(.45, -Math.atan2(tmp.y, Math.hypot(tmp.x, tmp.z)))); applyLook();
  }
  function eyeAt(x, z) { const p = toPlan({ x, z }); return floorY(p.x, p.z) + EYE; }
  function unstick(pos) { // если оказались внутри стены/мебели — выходим в ближайшее свободное место
    const y = eyeAt(pos.x, pos.z); if (!blocked(pos.x, pos.z, y)) return pos;
    for (let r = .1; r <= 2.5; r += .1) for (let k = 0; k < 24; k++) {
      const a = k / 24 * Math.PI * 2, x = pos.x + Math.cos(a) * r, z = pos.z + Math.sin(a) * r;
      if (!blocked(x, z, eyeAt(x, z))) { pos.x = x; pos.z = z; return pos; }
    }
    return pos;
  }
  function step(fwd, side) { // шаг с проверкой стен (скольжение вдоль них)
    const f = tmp.set(-Math.sin(S.yaw), 0, -Math.cos(S.yaw)), r = tmp2.set(Math.cos(S.yaw), 0, -Math.sin(S.yaw));
    const dx = f.x * fwd + r.x * side, dz = f.z * fwd + r.z * side, c = camera.position;
    const n = Math.ceil(Math.hypot(dx, dz) / .05) || 1;
    const stuck = blocked(c.x, c.z, c.y);
    for (let i = 0; i < n; i++) {
      if (stuck || !blocked(c.x + dx / n, c.z, c.y)) c.x += dx / n;
      if (stuck || !blocked(c.x, c.z + dz / n, c.y)) c.z += dz / n;
    }
    c.y = eyeAt(c.x, c.z); applyLook(); invalidate();
  }
  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function screenRay(cx, cy) { const r = dom.getBoundingClientRect(); ndc.set((cx - r.left) / r.width * 2 - 1, -(cy - r.top) / r.height * 2 + 1); raycaster.setFromCamera(ndc, camera); return raycaster.ray; }
  function walkToScreen(cx, cy) {
    const r = screenRay(cx, cy); if (r.direction.y > -.02) return; // смотрим выше горизонта — идём не туда
    const c = camera.position, fy = eyeAt(c.x, c.z) - EYE;
    const t = (fy - r.origin.y) / r.direction.y; const goal = r.origin.clone().addScaledVector(r.direction, t);
    walkTo(goal.x, goal.z);
  }
  function walkTo(x, z) { // идём по прямой до первой преграды
    const c = camera.position, dx = x - c.x, dz = z - c.z, L = Math.hypot(dx, dz); if (L < .1) return;
    let ex = c.x, ez = c.z; const n = Math.ceil(L / .05); let free = !blocked(c.x, c.z, c.y);
    for (let i = 1; i <= n; i++) { const nx = c.x + dx * i / n, nz = c.z + dz * i / n, b = blocked(nx, nz, c.y); if (b && free) break; if (!b) free = true; ex = nx; ez = nz; }
    if (Math.hypot(ex - c.x, ez - c.z) < .1) { pulse(); return; }
    S.walkTween = { t: 0, dur: Math.min(1.8, .45 + Math.hypot(ex - c.x, ez - c.z) * .22), from: c.clone(), to: new THREE.Vector3(ex, eyeAt(ex, ez), ez), y0: S.yaw, y1: S.yaw, p0: S.pitch, p1: S.pitch };
    invalidate();
  }
  function flyWalk(to, look) { // перелёт к точке обзора (кнопки видов, мини-план), с плавным поворотом взгляда
    const from = camera.position.clone(), p = unstick(new THREE.Vector3(to.x, 0, to.z)), dest = new THREE.Vector3(p.x, eyeAt(p.x, p.z), p.z);
    let y1 = S.yaw, p1 = S.pitch;
    if (look) { const d = look.clone().sub(dest); y1 = Math.atan2(-d.x, -d.z); p1 = Math.max(-.6, Math.min(.6, -Math.atan2(d.y, Math.hypot(d.x, d.z)))); }
    const dy = (((y1 - S.yaw + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    S.walkTween = { t: 0, dur: Math.min(1.8, .5 + from.distanceTo(dest) * .07), from, to: dest, y0: S.yaw, y1: S.yaw + dy, p0: S.pitch, p1 };
    invalidate();
  }
  let pulseT = 0; function pulse() { pulseT = .25; invalidate(); }

  // ---------- публичное ----------
  function setMode(mode, { pos, target } = {}) {
    if (mode === S.mode && !pos) return;
    S.mode = mode; ptrs.clear();
    if (mode === 'walk') {
      orbit.enabled = false; orbit.autoRotate = false;
      const p = pos || camera.position.clone();
      if (!pos) { // из облёта: встаём в точке, на которую смотрели
        const t = orbit.target; p.set(t.x, 0, t.z); tmp.subVectors(camera.position, t).setY(0).normalize();
        p.addScaledVector(tmp, 2.2);
      }
      unstick(p); camera.position.set(p.x, eyeAt(p.x, p.z), p.z);
      setLookAt(target || orbit.target.clone().setY(1.2));
      dom.style.cursor = 'crosshair';
    } else {
      orbit.enabled = true;
      tmp.set(-Math.sin(S.yaw), 0, -Math.cos(S.yaw));
      orbit.target.copy(camera.position).addScaledVector(tmp, 2.5).setY(1);
      camera.position.addScaledVector(tmp, -1.2).add(new THREE.Vector3(0, .9, 0));
      dom.style.cursor = '';
    }
    invalidate();
  }
  function teleport(planX, planZ) { // мини-карта в режиме прогулки
    const p = unstick(new THREE.Vector3(planX - OX, 0, planZ - OZ)); camera.position.set(p.x, eyeAt(p.x, p.z), p.z); applyLook(); invalidate();
  }
  function stopAutoRotate() { orbit.autoRotate = false; S.idleT = 0; }
  function keyStep(dt) {
    if (S.mode !== 'walk' || !S.keys.size) return false;
    const sp = (S.keys.has('ShiftLeft') || S.keys.has('ShiftRight') ? 3.2 : 1.6) * dt;
    let f = 0, s = 0, turn = 0;
    if (S.keys.has('KeyW') || S.keys.has('ArrowUp')) f += sp; if (S.keys.has('KeyS') || S.keys.has('ArrowDown')) f -= sp;
    if (S.keys.has('KeyD')) s += sp; if (S.keys.has('KeyA')) s -= sp;
    if (S.keys.has('ArrowLeft')) turn += dt * 1.6; if (S.keys.has('ArrowRight')) turn -= dt * 1.6;
    if (turn) S.yaw += turn; if (f || s) step(f, s); else { applyLook(); invalidate(); }
    return true;
  }
  addEventListener('keydown', (e) => { if (e.target.closest?.('input,textarea')) return; if (/^(Key[WASD]|Arrow|Shift)/.test(e.code) && S.mode === 'walk') { S.keys.add(e.code); e.preventDefault(); invalidate(); } });
  addEventListener('keyup', (e) => S.keys.delete(e.code));
  addEventListener('blur', () => S.keys.clear());

  /** вызывается каждый кадр; возвращает true, если камера двигалась */
  function update(dt) {
    let moving = false;
    if (S.mode === 'orbit') {
      S.idleT += dt;
      if (S.autoRotateAllowed && S.idleT > 9 && !orbit.autoRotate) orbit.autoRotate = true;
      moving = orbit.update() || orbit.autoRotate;
      orbit.target.clamp(limMin, limMax);
      if (camera.position.y < -.2) camera.position.y = -.2;
    } else {
      if (S.walkTween) {
        const w = S.walkTween; w.t = Math.min(1, w.t + dt / w.dur); const k = 1 - Math.pow(1 - w.t, 3);
        camera.position.lerpVectors(w.from, w.to, k); S.yaw = w.y0 + (w.y1 - w.y0) * k; S.pitch = w.p0 + (w.p1 - w.p0) * k; applyLook();
        if (w.t >= 1) S.walkTween = null; moving = true;
      }
      if (keyStep(dt)) moving = true;
      if (pulseT > 0) { pulseT -= dt; moving = true; }
    }
    return moving;
  }
  /** временно сдвигает камеру к цели, если между ними стена (только во внутренних видах) */
  function beforeRender() {
    if (S.mode !== 'orbit' || !S.interior) return null;
    const saved = camera.position.clone(); const p = springArm(orbit.target, saved);
    if (p !== saved && p.distanceToSquared(saved) > 1e-6) { camera.position.copy(p); camera.updateMatrixWorld(); return saved; }
    return null;
  }
  function afterRender(saved) { if (saved) { camera.position.copy(saved); camera.updateMatrixWorld(); } }

  return {
    orbit, S, setMode, teleport, walkTo, flyWalk, setLookAt, update, beforeRender, afterRender, screenRay, raycaster, eyeAt, floorY,
    get mode() { return S.mode; }, set interior(v) { S.interior = v; }, get interior() { return S.interior; },
    set autoRotateAllowed(v) { S.autoRotateAllowed = v; if (!v) orbit.autoRotate = false; S.idleT = 0; },
    stopAutoRotate, isWalkTweening: () => !!S.walkTween,
  };
}
