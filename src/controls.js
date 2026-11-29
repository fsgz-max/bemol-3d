// Управление камерой.
//  «Облёт»: 1 палец/ЛКМ — вращать, 2 пальца/колесо — приблизить, 2 пальца/ПКМ — сдвинуть.
//    Камера не уходит под землю, сдвиг ограничен участком, во внутренних видах не проходит сквозь стены.
//  «Прогулка» — от первого лица, как в играх:
//    ПК: клик — захватить мышь, мышь — обзор, WASD/стрелки — идти, Shift — бег, пробел — прыжок, C — присесть,
//        E — открыть/закрыть дверь, Esc — отпустить мышь. Без захвата мыши — тянуть для обзора.
//    Телефон: левый большой палец — джойстик (сильно наклонить — бег), правый — обзор, тап — пройти в точку.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { OX, OZ } from './builders.js';

const EYE = 1.6, CROUCH = 1.08, BODY = .22, WALK = 1.7, RUN = 3.6;
const toPlan = (v) => ({ x: v.x + OX, z: v.z + OZ });
export const floorY = (x, z) => { // высота пола в точке плана
  if (x > 13.6 && x < 15.1 && z > 9.5 && z < 11.95) return -.45 * Math.min(1, Math.max(0, (z - 9.5) / 2.4)); // пандус
  return (x >= -.2 && x <= 15.36 && z >= -.2 && z <= 9.58) ? 0 : -.45;
};

export function createControls({ camera, dom, colliders, invalidate, onInteract, onTap, onLock, isTouch }) {
  const orbit = new OrbitControls(camera, dom);
  orbit.enableDamping = true; orbit.dampingFactor = .09;
  orbit.maxPolarAngle = Math.PI * .495; orbit.minDistance = .4; orbit.maxDistance = 60;
  orbit.zoomToCursor = true; orbit.autoRotateSpeed = .5;
  orbit.addEventListener('change', invalidate);
  orbit.addEventListener('start', () => { stopAutoRotate(); onInteract?.('orbit'); });

  const S = { mode: 'orbit', interior: false, yaw: 0, pitch: 0, walkTween: null, keys: new Set(), idleT: 0, autoRotateAllowed: false,
    vel: new THREE.Vector2(), joy: null, look: null, locked: false, crouch: false, jumpY: 0, jumpV: 0, bobT: 0, bob: 0, eyeH: EYE, swipeDownUp: true };
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), ray = new THREE.Ray();

  // ---------- столкновения ----------
  const boxes = colliders.map(c => ({ c, b: new THREE.Box3(new THREE.Vector3(c.x1 - OX, c.y1, c.z1 - OZ), new THREE.Vector3(c.x2 - OX, c.y2, c.z2 - OZ)) }));
  const active = (c) => !(c.door && c.door.open > .55);
  function blocked(x, z, y) { // x,z — мировые; y — уровень глаз
    const feet = y - S.eyeH;
    for (const { c, b } of boxes) {
      if (b.max.y < feet + .35 || b.min.y > y - .1 || !active(c)) continue;
      if (x > b.min.x - BODY && x < b.max.x + BODY && z > b.min.z - BODY && z < b.max.z + BODY) return true;
    }
    return false;
  }
  function springArm(target, desired) {
    tmp.subVectors(desired, target); const len = tmp.length(); if (len < 1e-3) return desired;
    ray.set(target, tmp.divideScalar(len)); let best = len;
    for (const { c, b } of boxes) {
      if (!active(c) || b.containsPoint(target)) continue;
      const hit = ray.intersectBox(b, tmp2); if (hit) { const d = hit.distanceTo(target); if (d < best) best = d; }
    }
    if (best >= len) return desired;
    return tmp2.copy(target).addScaledVector(ray.direction, Math.max(.25, best - .18));
  }
  const limMin = new THREE.Vector3(-6 - OX, -.5, -5 - OZ), limMax = new THREE.Vector3(22 - OX, 4.5, 15 - OZ);

  // ---------- джойстик (телефон) ----------
  const joyEl = document.createElement('div'); joyEl.className = 'joy'; joyEl.innerHTML = '<i></i>'; joyEl.hidden = true; document.body.appendChild(joyEl);
  const knob = joyEl.firstChild, JR = 52;
  function joyShow(x, y) { joyEl.hidden = false; joyEl.style.left = x + 'px'; joyEl.style.top = y + 'px'; knob.style.transform = 'translate(-50%,-50%)'; }
  function joyMove(dx, dy) {
    const L = Math.hypot(dx, dy), k = L > JR ? JR / L : 1; dx *= k; dy *= k;
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    S.joy.x = dx / JR; S.joy.y = dy / JR;
  }

  // ---------- прогулка: указатель ----------
  function onDown(e) {
    if (S.mode !== 'walk') return;
    S.walkTween = null; onInteract?.('walk');
    const r = dom.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (e.pointerType === 'touch' && !S.joy && x < r.width * .45 && y > r.height * .3) {
      S.joy = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 }; joyShow(e.clientX, e.clientY);
    } else if (!S.look) {
      S.look = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now(), mouse: e.pointerType === 'mouse' };
    }
    try { dom.setPointerCapture(e.pointerId); } catch (err) { /* синтетические события */ }
  }
  function onMove(e) {
    if (S.mode !== 'walk') return;
    if (S.joy && e.pointerId === S.joy.id) { joyMove(e.clientX - S.joy.x0, e.clientY - S.joy.y0); invalidate(); return; }
    if (S.look && e.pointerId === S.look.id && !S.locked) {
      const dx = e.clientX - S.look.x, dy = e.clientY - S.look.y; S.look.x = e.clientX; S.look.y = e.clientY;
      const touch = e.pointerType === 'touch', k = (camera.fov * Math.PI / 180) / dom.clientHeight * (touch ? 1.15 : 1);
      // ведём палец влево — смотрим влево; по вертикали: свайп вниз — смотреть вверх (переключается в меню)
      S.yaw -= dx * k;
      S.pitch = clampPitch(S.pitch + (touch && S.swipeDownUp ? -dy : dy) * k); applyLook(); invalidate();
    }
  }
  function onUp(e) {
    if (S.mode !== 'walk') return;
    if (S.joy && e.pointerId === S.joy.id) { S.joy = null; joyEl.hidden = true; return; }
    if (S.look && e.pointerId === S.look.id) {
      const L = S.look; S.look = null;
      const moved = Math.hypot(e.clientX - L.x0, e.clientY - L.y0), dt = performance.now() - L.t0;
      if (moved < 8 && dt < 350) {
        if (onTap?.(e.clientX, e.clientY)) return;             // тап по двери и т. п.
        if (L.mouse && !isTouch && dom.requestPointerLock && !S.locked) { lockPointer(); return; }
        walkToScreen(e.clientX, e.clientY);
      }
    }
  }
  dom.addEventListener('pointerdown', onDown); dom.addEventListener('pointermove', onMove);
  dom.addEventListener('pointerup', onUp);
  dom.addEventListener('pointercancel', (e) => { if (S.joy && e.pointerId === S.joy.id) { S.joy = null; joyEl.hidden = true; } if (S.look && e.pointerId === S.look.id) S.look = null; });
  dom.addEventListener('wheel', (e) => { if (S.mode !== 'walk') return; e.preventDefault(); step(-Math.sign(e.deltaY) * .5, 0); }, { passive: false });

  // захват мыши (ПК)
  function lockPointer() { try { const p = dom.requestPointerLock({ unadjustedMovement: true }); if (p && p.catch) p.catch(() => { try { dom.requestPointerLock(); } catch (e) {} }); } catch (e) { try { dom.requestPointerLock(); } catch (e2) {} } }
  document.addEventListener('pointerlockchange', () => { S.locked = document.pointerLockElement === dom; if (!S.locked) S.keys.clear(); onLock?.(S.locked); });
  document.addEventListener('mousemove', (e) => {
    if (!S.locked || S.mode !== 'walk') return;
    S.yaw -= e.movementX * .0022; S.pitch = clampPitch(S.pitch + e.movementY * .0022); applyLook(); invalidate();
  });

  const clampPitch = (p) => Math.max(-1.35, Math.min(1.35, p));
  function applyLook() {
    tmp.set(-Math.sin(S.yaw) * Math.cos(S.pitch), -Math.sin(S.pitch), -Math.cos(S.yaw) * Math.cos(S.pitch));
    camera.lookAt(tmp.add(camera.position));
  }
  function setLookAt(target) {
    tmp.subVectors(target, camera.position);
    S.yaw = Math.atan2(-tmp.x, -tmp.z); S.pitch = Math.max(-.45, Math.min(.45, -Math.atan2(tmp.y, Math.hypot(tmp.x, tmp.z)))); applyLook();
  }
  function groundAt(x, z) { const p = toPlan({ x, z }); return floorY(p.x, p.z); }
  function eyeAt(x, z) { return groundAt(x, z) + S.eyeH; }
  function unstick(pos) {
    const y = eyeAt(pos.x, pos.z); if (!blocked(pos.x, pos.z, y)) return pos;
    for (let r = .1; r <= 2.5; r += .1) for (let k = 0; k < 24; k++) {
      const a = k / 24 * Math.PI * 2, x = pos.x + Math.cos(a) * r, z = pos.z + Math.sin(a) * r;
      if (!blocked(x, z, eyeAt(x, z))) { pos.x = x; pos.z = z; return pos; }
    }
    return pos;
  }
  function moveBy(dx, dz) { // перемещение со скольжением вдоль стен
    const c = camera.position, n = Math.ceil(Math.hypot(dx, dz) / .04) || 1, stuck = blocked(c.x, c.z, c.y);
    let mx = 0, mz = 0;
    for (let i = 0; i < n; i++) {
      if (stuck || !blocked(c.x + dx / n, c.z, c.y)) { c.x += dx / n; mx += dx / n; }
      if (stuck || !blocked(c.x, c.z + dz / n, c.y)) { c.z += dz / n; mz += dz / n; }
    }
    return Math.hypot(mx, mz);
  }
  function step(fwd, side) {
    const fx = -Math.sin(S.yaw), fz = -Math.cos(S.yaw), rx = Math.cos(S.yaw), rz = -Math.sin(S.yaw);
    moveBy(fx * fwd + rx * side, fz * fwd + rz * side); camera.position.y = eyeAt(camera.position.x, camera.position.z); applyLook(); invalidate();
  }
  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function screenRay(cx, cy) { const r = dom.getBoundingClientRect(); ndc.set((cx - r.left) / r.width * 2 - 1, -(cy - r.top) / r.height * 2 + 1); raycaster.setFromCamera(ndc, camera); return raycaster.ray; }
  function walkToScreen(cx, cy) {
    const r = screenRay(cx, cy); if (r.direction.y > -.02) return;
    const fy = groundAt(camera.position.x, camera.position.z);
    const t = (fy - r.origin.y) / r.direction.y; const goal = r.origin.clone().addScaledVector(r.direction, t);
    walkTo(goal.x, goal.z);
  }
  function walkTo(x, z) {
    const c = camera.position, dx = x - c.x, dz = z - c.z, L = Math.hypot(dx, dz); if (L < .1) return;
    let ex = c.x, ez = c.z; const n = Math.ceil(L / .05); let free = !blocked(c.x, c.z, c.y);
    for (let i = 1; i <= n; i++) { const nx = c.x + dx * i / n, nz = c.z + dz * i / n, b = blocked(nx, nz, c.y); if (b && free) break; if (!b) free = true; ex = nx; ez = nz; }
    if (Math.hypot(ex - c.x, ez - c.z) < .1) return;
    S.walkTween = { t: 0, dur: Math.min(1.8, .45 + Math.hypot(ex - c.x, ez - c.z) * .22), from: c.clone(), to: new THREE.Vector3(ex, eyeAt(ex, ez), ez), y0: S.yaw, y1: S.yaw, p0: S.pitch, p1: S.pitch };
    invalidate();
  }
  function flyWalk(to, look) {
    const from = camera.position.clone(), p = unstick(new THREE.Vector3(to.x, 0, to.z)), dest = new THREE.Vector3(p.x, eyeAt(p.x, p.z), p.z);
    let y1 = S.yaw, p1 = S.pitch;
    if (look) { const d = look.clone().sub(dest); y1 = Math.atan2(-d.x, -d.z); p1 = Math.max(-.6, Math.min(.6, -Math.atan2(d.y, Math.hypot(d.x, d.z)))); }
    const dy = (((y1 - S.yaw + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    S.walkTween = { t: 0, dur: Math.min(1.8, .5 + from.distanceTo(dest) * .07), from, to: dest, y0: S.yaw, y1: S.yaw + dy, p0: S.pitch, p1 };
    invalidate();
  }

  // ---------- публичное ----------
  function setMode(mode, { pos, target } = {}) {
    if (mode === S.mode && !pos) return;
    S.mode = mode; S.joy = null; S.look = null; joyEl.hidden = true; S.vel.set(0, 0); S.crouch = false; S.eyeH = EYE;
    if (mode === 'walk') {
      orbit.enabled = false; orbit.autoRotate = false;
      const p = pos || camera.position.clone();
      if (!pos) { const t = orbit.target; p.set(t.x, 0, t.z); tmp.subVectors(camera.position, t).setY(0).normalize(); p.addScaledVector(tmp, 2.2); }
      unstick(p); camera.position.set(p.x, eyeAt(p.x, p.z), p.z);
      setLookAt(target || orbit.target.clone().setY(1.2));
      dom.style.cursor = isTouch ? '' : 'pointer';
    } else {
      if (document.pointerLockElement === dom) document.exitPointerLock();
      orbit.enabled = true;
      tmp.set(-Math.sin(S.yaw), 0, -Math.cos(S.yaw));
      orbit.target.copy(camera.position).addScaledVector(tmp, 2.5).setY(1);
      camera.position.addScaledVector(tmp, -1.2).add(new THREE.Vector3(0, .9, 0));
      dom.style.cursor = '';
    }
    invalidate();
  }
  function stopAutoRotate() { orbit.autoRotate = false; S.idleT = 0; }
  const keyHandlers = { Space: () => { if (S.jumpY <= 0 && !S.crouch) S.jumpV = 3.1; }, KeyC: () => { S.crouch = !S.crouch; } };
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input,textarea') || S.mode !== 'walk') return;
    if (/^(Key[WASD]|Arrow|Shift)/.test(e.code)) { S.keys.add(e.code); e.preventDefault(); invalidate(); }
    else if (keyHandlers[e.code] && !e.repeat) { keyHandlers[e.code](); e.preventDefault(); invalidate(); }
  });
  addEventListener('keyup', (e) => S.keys.delete(e.code));
  addEventListener('blur', () => S.keys.clear());

  /** каждый кадр; true — камера двигалась */
  function update(dt) {
    let moving = false;
    if (S.mode === 'orbit') {
      S.idleT += dt;
      if (S.autoRotateAllowed && S.idleT > 9 && !orbit.autoRotate) orbit.autoRotate = true;
      moving = orbit.update() || orbit.autoRotate;
      orbit.target.clamp(limMin, limMax);
      if (camera.position.y < -.2) camera.position.y = -.2;
      return moving;
    }
    if (S.walkTween) {
      const w = S.walkTween; w.t = Math.min(1, w.t + dt / w.dur); const k = 1 - Math.pow(1 - w.t, 3);
      camera.position.lerpVectors(w.from, w.to, k); S.yaw = w.y0 + (w.y1 - w.y0) * k; S.pitch = w.p0 + (w.p1 - w.p0) * k; applyLook();
      if (w.t >= 1) S.walkTween = null; return true;
    }
    // ввод: клавиши + джойстик
    let f = 0, s = 0, turn = 0;
    if (S.keys.has('KeyW') || S.keys.has('ArrowUp')) f += 1; if (S.keys.has('KeyS') || S.keys.has('ArrowDown')) f -= 1;
    if (S.keys.has('KeyD')) s += 1; if (S.keys.has('KeyA')) s -= 1;
    if (S.keys.has('ArrowLeft')) turn += 1; if (S.keys.has('ArrowRight')) turn -= 1;
    let run = S.keys.has('ShiftLeft') || S.keys.has('ShiftRight');
    if (S.joy) { f -= S.joy.y; s += S.joy.x; if (Math.hypot(S.joy.x, S.joy.y) > .9) run = true; }
    const L = Math.hypot(f, s); if (L > 1) { f /= L; s /= L; }
    if (turn) { S.yaw += turn * dt * 1.8; moving = true; }
    const speed = (run ? RUN : WALK) * (S.crouch ? .5 : 1);
    const fx = -Math.sin(S.yaw), fz = -Math.cos(S.yaw), rx = Math.cos(S.yaw), rz = -Math.sin(S.yaw);
    const tx = (fx * f + rx * s) * speed, tz = (fz * f + rz * s) * speed;
    const a = Math.min(1, dt * (L ? 9 : 12)); S.vel.x += (tx - S.vel.x) * a; S.vel.y += (tz - S.vel.y) * a;
    const v = Math.hypot(S.vel.x, S.vel.y);
    if (v > .01) { const moved = moveBy(S.vel.x * dt, S.vel.y * dt); if (moved < v * dt * .2) S.vel.multiplyScalar(.5); moving = true; } else S.vel.set(0, 0);
    // прыжок, присед, покачивание головы
    if (S.jumpV || S.jumpY > 0) { S.jumpY += S.jumpV * dt; S.jumpV -= 9.8 * dt; if (S.jumpY <= 0) { S.jumpY = 0; S.jumpV = 0; } moving = true; }
    const eyeTarget = S.crouch ? CROUCH : EYE; if (Math.abs(S.eyeH - eyeTarget) > .002) { S.eyeH += (eyeTarget - S.eyeH) * Math.min(1, dt * 10); moving = true; }
    if (v > .2 && S.jumpY === 0) { S.bobT += dt * v * 5.2; S.bob = Math.sin(S.bobT) * .022 * Math.min(1, v / WALK); } else if (Math.abs(S.bob) > .001) { S.bob *= .85; moving = true; } else S.bob = 0;
    const gy = groundAt(camera.position.x, camera.position.z) + S.eyeH + S.jumpY + S.bob;
    if (Math.abs(camera.position.y - gy) > .0005) { camera.position.y += (gy - camera.position.y) * Math.min(1, dt * 14); moving = true; }
    if (moving) applyLook();
    return moving;
  }
  function beforeRender() {
    if (S.mode !== 'orbit' || !S.interior) return null;
    const saved = camera.position.clone(); const p = springArm(orbit.target, saved);
    if (p !== saved && p.distanceToSquared(saved) > 1e-6) { camera.position.copy(p); camera.updateMatrixWorld(); return saved; }
    return null;
  }
  function afterRender(saved) { if (saved) { camera.position.copy(saved); camera.updateMatrixWorld(); } }

  return {
    orbit, S, setMode, walkTo, flyWalk, setLookAt, update, beforeRender, afterRender, screenRay, raycaster, eyeAt, floorY, lockPointer,
    get mode() { return S.mode; }, set interior(v) { S.interior = v; }, get interior() { return S.interior; },
    set autoRotateAllowed(v) { S.autoRotateAllowed = v; if (!v) orbit.autoRotate = false; S.idleT = 0; },
    get locked() { return S.locked; }, get yaw() { return S.yaw; },
    set swipeDownUp(v) { S.swipeDownUp = !!v; }, get swipeDownUp() { return S.swipeDownUp; },
    stopAutoRotate, isWalkTweening: () => !!S.walkTween,
  };
}
