// Точка входа: загрузка с прогрессом, сцена, свет, управление, интерфейс.
import * as THREE from 'three';
import { assemble } from './assemble.js';
import { optimize } from './optimize.js';
import { createLighting } from './lighting.js';
import { createControls } from './controls.js';
import { createLabels } from './labels.js';
import { createMinimap } from './minimap.js';
import { zones, views, objects } from './data.js';
import { W, OX, OZ } from './builders.js';
import { setMaxAnisotropy } from './textures.js';
import { loadAssets, assetUrl, retry } from './assets.js';

const $ = (id) => document.getElementById(id);
const nextFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const isTouch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
const isMobile = isTouch && (Math.min(screen.width, screen.height) < 820 || /Mobi|Android|iPhone|iPod/i.test(navigator.userAgent));
const compactMQ = matchMedia('(max-width:720px), (max-width:950px) and (max-height:500px) and (orientation:landscape)');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- загрузка и ошибки ---------- */
let booted = false;
function progress(p, step) { $('ldBar').style.width = p + '%'; $('ldStep').textContent = step; }
function showError(msg) {
  const L = $('loading'); L.classList.remove('done'); L.hidden = false;
  L.querySelector('.ld-title').textContent = 'Не получилось показать модель';
  L.querySelector('.ld-bar').hidden = true; $('ldStep').hidden = true;
  const e = $('ldErr'); e.hidden = false; e.innerHTML = msg + '<br><button type="button" onclick="location.reload()">Обновить страницу</button>';
}
addEventListener('error', (e) => { if (!booted) showError('Ошибка при запуске: ' + (e.message || 'неизвестная') + '. Попробуйте обновить страницу или открыть её в Safari.'); });
addEventListener('unhandledrejection', (e) => { if (!booted) showError('Ошибка при запуске: ' + (e.reason?.message || e.reason || 'неизвестная') + '.'); });

async function loadBake(batches) {
  const BK = window.__BAKE__; if (!BK) return null;
  try {
    const baked = batches.filter(b => b.baked), meta = BK.meta.batches;
    if (baked.length !== meta.length) throw new Error(`пакетов ${baked.length} ≠ ${meta.length}`);
    baked.forEach((b, i) => { const n = b.mesh.geometry.attributes.position.count; if (b.name !== meta[i].name || n !== meta[i].vertices) throw new Error(`пакет ${i}: ${b.name}/${n} ≠ ${meta[i].name}/${meta[i].vertices}`); });
    const buf = await retry(async () => { const r = await fetch(assetUrl(BK.files.uv1)); if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); });
    const u16 = new Uint16Array(buf); let o = 0;
    baked.forEach(b => { const n = b.mesh.geometry.attributes.position.count * 2; b.mesh.geometry.setAttribute('uv1', new THREE.BufferAttribute(u16.subarray(o, o + n), 2, true)); o += n; });
    const tex = (src) => new Promise((res, rej) => { const img = new Image(); img.onload = () => { const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.channel = 1; t.needsUpdate = true; res(t); }; img.onerror = () => rej(new Error('карта света не загрузилась')); img.src = src; });
    const f = BK.files, small = isMobile && f.dayM && f.eveM;
    const [dayTex, eveTex] = await Promise.all([retry(() => tex(assetUrl(small ? f.dayM : f.day))), retry(() => tex(assetUrl(small ? f.eveM : f.eve)))]);
    return { ok: true, dayTex, eveTex, dayScale: BK.scales.day, eveScale: BK.scales.eve };
  } catch (e) { console.warn('Запечённый свет не подошёл, включаю обычный:', e); return null; }
}

async function main() {
  progress(4, 'шрифты');
  try { await Promise.race([Promise.all(['600 64px Oswald', '700 64px Oswald', '500 40px Oswald', 'italic 600 40px "Cormorant Garamond"', '500 20px Manrope', '600 20px Manrope'].map(f => document.fonts.load(f))), sleep(2500)]); } catch (e) { /* без шрифтов тоже работаем */ }

  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) {
    showError('Этому браузеру недоступна 3D-графика (WebGL). На iPhone откройте ссылку в Safari и проверьте, что iOS обновлена; в Telegram — «Открыть в Safari».'); return;
  }
  progress(10, 'графика');
  const stage = $('stage');
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  const maxPR = isMobile ? Math.min(devicePixelRatio, 1.5) : Math.min(devicePixelRatio, 2);
  let pr = maxPR; renderer.setPixelRatio(pr); renderer.setSize(stage.clientWidth, stage.clientHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  stage.appendChild(renderer.domElement);
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); const n = +(sessionStorage.getItem('bemolLost') || 0);
    if (n < 2) { sessionStorage.setItem('bemolLost', n + 1); showError('Телефон освободил память видеокарты — перезапускаю сцену…'); setTimeout(() => location.reload(), 900); }
    else showError('Телефону не хватает памяти для 3D. Закройте другие вкладки и приложения и обновите страницу.');
  });
  setMaxAnisotropy(Math.min(isMobile ? 4 : 8, renderer.capabilities.getMaxAnisotropy()));
  await nextFrame();

  progress(14, 'текстуры и модели');
  const assets = await loadAssets({ mobile: isMobile, onProgress: (k, what) => progress(14 + k * 40, 'текстуры и модели · ' + Math.round(k * 100) + '%') });
  progress(56, 'модель павильона');
  await nextFrame();
  const S = assemble(assets);
  await nextFrame();
  progress(66, 'оптимизация');
  const batches = optimize(S.roots, S.isBaked);
  await nextFrame();
  progress(74, 'запечённый свет');
  const bake = await loadBake(batches);

  const parkScene = new THREE.Scene(), buildingScene = new THREE.Scene();
  parkScene.add(S.model.P); buildingScene.add(S.model.B);
  const camera = new THREE.PerspectiveCamera(45, stage.clientWidth / stage.clientHeight, .05, 300);
  const glowMats = Object.values(S.G);
  const lighting = createLighting({ renderer, buildingScene, parkScene, model: S.model, batches, glowMats, bake, quality: { mobile: isMobile } });
  const labels = createLabels({ container: $('labels'), B: S.model.B, scaleGroup: S.model.scaleGroup, zones, objects });
  labels.setSize(stage.clientWidth, stage.clientHeight);

  let needs = true, shadowsDirty = true;
  const invalidate = () => { needs = true; };
  const controls = createControls({ camera, dom: renderer.domElement, colliders: S.colliders, invalidate, isTouch,
    onInteract: () => { stopTour(); hideCardSoon(); },
    onTap: (x, y) => { const d = doorAt(x, y); if (d) { toggleDoor(d); return true; } return false; },
    onLock: (locked) => { document.body.classList.toggle('locked', locked); $('lockHint').hidden = locked || st.mode !== 'walk' || isTouch; invalidate(); } });

  /* ---------- двери: открываются, когда подходишь (прогулка), по E или тапу ---------- */
  const doors = S.model.doors;
  function toggleDoor(d) { d.manual = true; d.target = d.target > .5 ? 0 : 1; invalidate(); }
  function nearestDoor(maxD = 2.2) { const cx = camera.position.x + OX, cz = camera.position.z + OZ; let best = null, bd = maxD; for (const d of doors) { const dd = Math.hypot(d.center.x - cx, d.center.z - cz); if (dd < bd) { bd = dd; best = d; } } return best; }
  function doorAt(cx, cy) { const h = hitAt(cx, cy); if (!h || h.distance > 25) return null; let o = h.object; while (o && !doors.find(d => d.group === o)) o = o.parent; return o ? doors.find(d => d.group === o) : null; }
  function updateDoors(dt) {
    let moving = false; const cx = camera.position.x + OX, cz = camera.position.z + OZ;
    for (const d of doors) {
      const dist = Math.hypot(d.center.x - cx, d.center.z - cz);
      if (st.mode === 'walk' && !d.manual) d.target = dist < 1.45 ? 1 : dist > 2.4 ? 0 : d.target;
      if (d.manual && dist > 3.5 && st.mode === 'walk') { d.manual = false; }
      if (Math.abs(d.open - d.target) > .001) { d.open += (d.target - d.open) * Math.min(1, dt * 5); if (Math.abs(d.open - d.target) < .002) d.open = d.target; const e = d.open * d.open * (3 - 2 * d.open); d.group.rotation.y = d.swing * e * 1.62; moving = true; }
    }
    return moving;
  }

  /* ---------- состояние ---------- */
  const st = { view: 'overview', roof: false, train: false, mode: 'orbit', zone: null };
  const tRoof = $('tRoof'), tScale = $('tScale'), tLabels = $('tLabels'), tObj = $('tObj'), tRange = $('tRange');
  function setRoof(on) { st.roof = on; S.model.roofGroup.visible = on; tRoof.checked = on; labels.setZones(!on && tLabels.checked); shadowsDirty = true; invalidate(); saveHash(); }
  tRoof.onchange = () => { setRoof(tRoof.checked); if (!tRoof.checked) controls.interior = false; };
  tScale.onchange = () => { S.model.scaleGroup.visible = tScale.checked; labels.setScale(tScale.checked); invalidate(); saveHash(); };
  tLabels.onchange = () => { labels.setZones(tLabels.checked && !st.roof); invalidate(); };
  tObj.onchange = () => { labels.setObjects(tObj.checked); invalidate(); saveHash(); };
  function setTraining(t) {
    st.train = t; $('cafe').setAttribute('aria-pressed', !t); $('train').setAttribute('aria-pressed', t);
    S.model.quietCafe.visible = !t; S.model.quietTrain.visible = t; S.model.curtainOpen.visible = !t; S.model.curtainClosed.visible = t;
    shadowsDirty = true; invalidate(); saveHash();
  }
  $('cafe').onclick = () => setTraining(false);
  $('train').onclick = () => { setTraining(true); flyTo(views.find(v => v.id === 'quiet')); };

  // время суток: ползунок + плавный переход по кнопкам
  let timeTween = null;
  function setTime(t) { lighting.setTime(t); tRange.value = Math.round(t * 100); $('tDay').setAttribute('aria-pressed', t < .5); $('tEve').setAttribute('aria-pressed', t >= .5); invalidate(); }
  function animateTime(to) { if (reduceMotion) { setTime(to); saveHash(); return; } timeTween = { from: lighting.time, to, t: 0 }; invalidate(); }
  tRange.oninput = () => { timeTween = null; setTime(tRange.value / 100); };
  let recapT = 0; function recapture() { clearTimeout(recapT); recapT = setTimeout(() => { try { lighting.captureReflections(); invalidate(); } catch (e) {} }, 250); }
  tRange.onchange = () => { saveHash(); recapture(); };
  $('tDay').onclick = () => animateTime(0); $('tEve').onclick = () => animateTime(1);

  /* ---------- виды ---------- */
  const vEl = $('views');
  views.forEach((v, i) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `${v.name}<span class="k">${i + 1}</span>`; b.dataset.id = v.id; b.setAttribute('aria-pressed', 'false'); b.title = `${v.name} (${i + 1})`; b.onclick = () => { stopTour(); flyTo(v); }; vEl.appendChild(b); });
  const info = $('info');
  function infoHTML(v) {
    if (v.zone) { const z = v.zone; return `<div class="top"><h3>${z.code} · ${z.name}</h3><span class="chip" style="background:${z.chip || z.color}">${z.db}</span></div><div class="mood">${z.mood}</div><p>${z.text}</p><p class="psy">${z.psy}</p>`; }
    return `<div class="top"><h3>${v.title}</h3></div><div class="mood">${v.mood}</div><p>${v.text}</p>`;
  }
  let camTween = null;
  function fitOffset(cam, tgt) { // на узком экране общий вид отодвигаем, чтобы павильон помещался
    const a = camera.aspect; if (a >= 1.2) return cam;
    const k = Math.min(2.4, Math.pow(1.2 / a, .85)); return tgt.clone().add(cam.clone().sub(tgt).multiplyScalar(k));
  }
  function flyTo(v, { instant = false } = {}) {
    st.view = v.id;
    vEl.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === v.id));
    vEl.querySelector(`[data-id="${v.id}"]`)?.scrollIntoView?.({ inline: 'center', block: 'nearest', behavior: instant || reduceMotion ? 'auto' : 'smooth' });
    info.innerHTML = infoHTML(v);
    if (compactMQ.matches && !$('panel').classList.contains('open') && !tour) toast(v.zone ? `<b>${v.zone.code} · ${v.zone.name}</b> ${v.zone.mood}` : `<b>${v.title || v.name}</b> ${v.mood || ''}`);
    hideCard();
    if (st.mode === 'walk') {
      if (!st.roof) setRoof(true);
      const p = v.walk || [v.cam[0], v.cam[2]];
      const to = W(p[0], 0, p[1]), look = W(...(v.walkLook || v.tgt));
      if (instant) { camera.position.set(to.x, controls.eyeAt(to.x, to.z), to.z); controls.setLookAt(look); } else controls.flyWalk(to, look);
    } else {
      setRoof(v.roof);
      controls.interior = false; controls.autoRotateAllowed = v.id === 'overview';
      const tt = W(...v.tgt), tp = v.id === 'overview' ? fitOffset(W(...v.cam), tt) : W(...v.cam);
      if (instant || reduceMotion) { camTween = null; camera.position.copy(tp); controls.orbit.target.copy(tt); controls.interior = !!v.interior; }
      else camTween = { t: 0, p0: camera.position.clone(), t0: controls.orbit.target.clone(), p1: tp, t1: tt, interior: !!v.interior, dur: 1.4 };
    }
    invalidate(); saveHash();
  }

  /* ---------- режимы ---------- */
  function updateFov() {
    const fov = st.mode === 'walk' ? Math.max(55, Math.min(78, 2 * Math.atan(Math.tan(41 * Math.PI / 180) / camera.aspect) * 180 / Math.PI)) : 45;
    if (Math.abs(camera.fov - fov) > .01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }
  function setMode(m, { silent } = {}) {
    if (m === st.mode) return; st.mode = m;
    $('mOrbit').setAttribute('aria-pressed', m === 'orbit'); $('mWalk').setAttribute('aria-pressed', m === 'walk');
    camTween = null;
    if (m === 'walk') {
      if (!st.roof) setRoof(true);
      // старт: точка обзора текущего вида; если камеру уже увели далеко — там, куда смотрели
      const v = views.find(x => x.id === st.view) || views[0], p = v.walk || [v.cam[0], v.cam[2]];
      const nearView = st.view === 'overview' || camera.position.distanceTo(W(...v.cam)) < 1.5;
      if (nearView) controls.setMode('walk', { pos: W(p[0], 0, p[1]), target: W(...(v.walkLook || v.tgt)) }); else controls.setMode('walk');
      if (!silent) toast(isTouch ? '<b>Прогулка</b> левый палец — идти, правый — смотреть' : '<b>Прогулка</b> кликните по сцене, чтобы управлять мышью · WASD — идти', 3200);
    } else {
      controls.setMode('orbit'); controls.interior = st.roof && st.view !== 'overview' && st.view !== 'facade' && st.view !== 'terrace';
    }
    updateFov(); $('lockHint').hidden = m !== 'walk' || isTouch || controls.locked; document.body.classList.toggle('walk', m === 'walk'); walkUI();
    if (m === 'walk' && isTouch && innerHeight > innerWidth && !silent) setTimeout(() => toast('Удобнее держать телефон <b>горизонтально</b>', 2600), 2800);
    updateHint(); saveHash(); invalidate();
  }
  $('mOrbit').onclick = () => setMode('orbit'); $('mWalk').onclick = () => setMode('walk');
  { // направление обзора пальцем по вертикали — запоминается на этом устройстве
    const tSwipe = $('tSwipe'); $('secLook').hidden = !isTouch;
    let v = false; try { const sv = localStorage.getItem('bemol.swipeInvY'); if (sv !== null) v = sv === '1'; } catch (e) {}
    tSwipe.checked = v; controls.swipeDownUp = v;
    tSwipe.onchange = () => { controls.swipeDownUp = tSwipe.checked; try { localStorage.setItem('bemol.swipeInvY', tSwipe.checked ? '1' : '0'); } catch (e) {} };
  }
  // телефон в прогулке: панель прячется (освобождает место под джойстик), сверху — «Облёт · Меню · день/вечер»
  function walkUI() {
    const on = st.mode === 'walk' && isTouch; document.body.classList.toggle('walk-touch', on); $('walkBar').hidden = !on;
    if (!on) { document.body.classList.remove('menu'); $('wbMenu').setAttribute('aria-expanded', 'false'); }
    $('wbTime').textContent = lighting.time < .5 ? '☾' : '☀';
  }
  $('wbExit').onclick = () => setMode('orbit');
  $('wbMenu').onclick = () => { const on = document.body.classList.toggle('menu'); $('wbMenu').setAttribute('aria-expanded', on); if (on && compactMQ.matches) setSheet(true); };
  $('wbTime').onclick = () => { animateTime(lighting.time < .5 ? 1 : 0); setTimeout(walkUI, 1300); };
  function updateHint() {
    const dims = ' Размеры по планировке 006-П-АР: 15,16 × 6,66 м, терраса 3,08 м. Текстуры и модели — Poly Haven (CC0).';
    const h = st.mode === 'walk'
      ? (isTouch ? '<b>Левый палец</b> — джойстик (наклонить сильнее — бег) · <b>правый</b> — смотреть: влево — налево, вниз — вверх (можно поменять ниже) · <b>тап</b> по полу — пройти туда, по двери — открыть · двери открываются сами, когда подходишь.'
                 : '<b>Клик</b> — захватить мышь · <b>мышь</b> — смотреть · <b>WASD</b> — идти · <b>Shift</b> — бег · <b>пробел</b> — прыжок · <b>C</b> — присесть · <b>E</b> — дверь · <b>Esc</b> — отпустить мышь.')
      : (isTouch ? '<b>1 палец</b> — вращать · <b>2 пальца</b> — приблизить и сдвинуть · <b>двойной тап</b> — приблизиться к точке · <b>тап</b> по предмету — описание.'
                 : '<b>Мышь</b> — вращать · <b>колесо</b> — приблизить · <b>правая кнопка</b> — сдвинуть · <b>двойной клик</b> — к точке · <b>клик</b> по предмету — описание, по двери — открыть · <b>1–7</b> — виды, <b>N</b> — вечер, <b>T</b> — экскурсия, <b>P</b> — прогулка.');
    $('hint').innerHTML = h + dims;
  }

  /* ---------- карточка, подсказки ---------- */
  const card = $('card'), cardBody = $('cardBody');
  let toastTimer = 0;
  function toast(html, ms = 2600) { const t = $('toast'); t.innerHTML = html; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), ms); }
  function showCard(html) { cardBody.innerHTML = html; card.hidden = false; }
  function hideCard() { card.hidden = true; }
  function hideCardSoon() { if (!card.hidden && !tour) hideCard(); }
  $('cardX').onclick = hideCard;
  function zoneCard(z) {
    showCard(`<div class="top"><h3>${z.code} · ${z.name}</h3><span class="chip" style="background:${z.chip || z.color}">${z.db}</span></div><div class="mood">${z.mood}</div><p>${z.text}</p><button type="button" class="go" id="cardGo">Перейти в зону</button>`);
    $('cardGo').onclick = () => { hideCard(); flyTo(views.find(v => v.id === z.id)); };
  }
  function objectCard(o) { showCard(`<div class="top"><h3>${o.name}</h3></div><p>${o.text}</p>`); }

  /* ---------- выбор предметов тапом, двойной тап — приблизиться ---------- */
  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2(), v3 = new THREE.Vector3();
  function visibleMeshes() { const out = []; buildingScene.traverseVisible(o => { if (o.isMesh && o.material.visible !== false && !o.material.userData?.glass) out.push(o); }); return out; }
  function rayAt(cx, cy) { const r = renderer.domElement.getBoundingClientRect(); ndc.set((cx - r.left) / r.width * 2 - 1, -(cy - r.top) / r.height * 2 + 1); raycaster.setFromCamera(ndc, camera); }
  function hitAt(cx, cy) { rayAt(cx, cy); return raycaster.intersectObjects(visibleMeshes(), false)[0] || null; }
  function pickAt(cx, cy) {
    const r = renderer.domElement.getBoundingClientRect(); const hit = hitAt(cx, cy);
    { const d = doorAt(cx, cy); if (d) { toggleDoor(d); return; } }
    // ближайший предмет к точке касания (на экране), не закрытый стеной
    const cands = [];
    for (const [name, , x, y, z, text] of objects) {
      v3.copy(W(x, y, z)).project(camera); if (v3.z > 1) continue;
      const sx = (v3.x + 1) / 2 * r.width + r.left, sy = (1 - v3.y) / 2 * r.height + r.top, d = Math.hypot(sx - cx, sy - cy);
      if (d < (isTouch ? 52 : 40)) cands.push({ d, o: { name, text }, p: W(x, y, z) });
    }
    cands.sort((a, b) => a.d - b.d);
    for (const c of cands) { const dist = camera.position.distanceTo(c.p); if (!hit || hit.distance > dist - .9) { objectCard(c.o); return; } }
    if (hit && hit.point.y < 3.3) {
      const x = hit.point.x + OX, z = hit.point.z + OZ, zn = zones.find(q => x >= q.rect[0] && x <= q.rect[1] && z >= q.rect[2] - (q.id === 'terrace' ? 0 : .05) && z <= q.rect[3]);
      if (zn) { zoneCard(zn); return; }
    }
    hideCard();
  }
  function zoomAt(cx, cy) {
    const hit = hitAt(cx, cy); if (!hit) return;
    const off = camera.position.clone().sub(controls.orbit.target); const d = Math.max(1.4, off.length() * .45);
    camTween = { t: 0, p0: camera.position.clone(), t0: controls.orbit.target.clone(), p1: hit.point.clone().add(off.setLength(d)), t1: hit.point.clone(), interior: controls.interior, dur: .9 };
    controls.autoRotateAllowed = false; invalidate();
  }
  { // распознавание тапа/двойного тапа поверх OrbitControls
    const cv = renderer.domElement; let down = null, lastTap = null, single = 0, multi = false;
    cv.addEventListener('pointerdown', (e) => { if (!e.isPrimary) { multi = true; return; } multi = false; down = { x: e.clientX, y: e.clientY, t: performance.now() }; stopTour(); });
    cv.addEventListener('pointerup', (e) => {
      if (!e.isPrimary || !down || multi || st.mode !== 'orbit') return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t; down = null;
      if (moved > 8 || dt > 350) return;
      const now = performance.now();
      if (lastTap && now - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) { clearTimeout(single); lastTap = null; zoomAt(e.clientX, e.clientY); return; }
      lastTap = { x: e.clientX, y: e.clientY, t: now };
      const x = e.clientX, y = e.clientY; clearTimeout(single); single = setTimeout(() => pickAt(x, y), 260);
    });
    cv.addEventListener('dblclick', (e) => e.preventDefault());
  }

  /* ---------- мини-план ---------- */
  const mmEl = $('minimap');
  const minimap = createMinimap({ el: mmEl, zones, colliders: S.colliders, onPick: (x, z) => {
    if (compactMQ.matches && !mmEl.classList.contains('big')) { mmEl.classList.add('big'); return; }
    mmEl.classList.remove('big'); stopTour();
    if (x < -.9 || x > 16.1 || z < -.9 || z > 12.3) return;
    const zn = zones.find(q => x >= q.rect[0] && x <= q.rect[1] && z >= q.rect[2] && z <= q.rect[3]);
    if (st.mode === 'walk') controls.flyWalk(W(x, 0, z));
    else {
      const off = camera.position.clone().sub(controls.orbit.target); if (off.length() > 16) off.setLength(16);
      const t1 = W(x, .8, z); camTween = { t: 0, p0: camera.position.clone(), t0: controls.orbit.target.clone(), p1: t1.clone().add(off), t1, interior: false, dur: 1 };
      controls.autoRotateAllowed = false;
    }
    if (zn) toast(`<b>${zn.code} · ${zn.name}</b>`);
    invalidate();
  } });
  document.addEventListener('pointerdown', (e) => { if (!mmEl.contains(e.target)) mmEl.classList.remove('big'); }, true);

  /* ---------- экскурсия ---------- */
  const tourIds = ['overview', 'entry', 'hall', 'quiet', 'cabinet', 'terrace', 'facade'];
  let tour = null; const STEP = 8;
  function tourGo(i) {
    if (i < 0) i = 0; if (i >= tourIds.length) { stopTour(); toast('<b>Экскурсия окончена</b>'); return; }
    const v = views.find(x => x.id === tourIds[i]); tour = { i, t: 0 };
    if (st.mode === 'walk' && v.id === 'overview') setMode('orbit', { silent: true });
    flyTo(v); if (v.id === 'facade') animateTime(1); else if (i === 0 && lighting.time > .5) animateTime(0);
    $('tourTitle').textContent = `${i + 1}/${tourIds.length} · ${v.zone ? v.zone.name : (v.title || v.name)}`;
    if (compactMQ.matches) showCard(infoHTML(v));
  }
  function startTour() { $('tourbar').hidden = false; $('bTour').setAttribute('aria-pressed', 'true'); tourGo(0); }
  function stopTour() { if (!tour) return; tour = null; $('tourbar').hidden = true; $('bTour').setAttribute('aria-pressed', 'false'); }
  $('bTour').onclick = () => tour ? stopTour() : startTour();
  $('tourPrev').onclick = () => tour && tourGo(tour.i - 1); $('tourNext').onclick = () => tour && tourGo(tour.i + 1); $('tourStop').onclick = stopTour;

  /* ---------- кнопки справа ---------- */
  $('bReset').onclick = () => { stopTour(); flyTo(views.find(v => v.id === st.view) || views[0]); };
  $('bShare').onclick = async () => {
    saveHash(true); const url = location.href;
    try { if (navigator.share && isTouch) { await navigator.share({ title: 'Бемоль 3D', text: 'Павильон «Бемоль» в 3D', url }); return; } } catch (e) { if (e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); toast('<b>Ссылка скопирована</b> — откроется этот же вид'); } catch (e) { prompt('Скопируйте ссылку:', url); }
  };

  /* ---------- шторка на телефоне ---------- */
  const panel = $('panel'), grab = $('grab');
  function setSheet(open) { panel.classList.toggle('open', open); grab.setAttribute('aria-expanded', open); grab.setAttribute('aria-label', open ? 'Свернуть панель' : 'Развернуть панель'); if (!open) panel.scrollTop = 0; }
  grab.addEventListener('click', () => setSheet(!panel.classList.contains('open')));
  { let y0 = null; grab.addEventListener('pointerdown', (e) => { y0 = e.clientY; grab.setPointerCapture(e.pointerId); });
    grab.addEventListener('pointermove', (e) => { if (y0 == null) return; const dy = e.clientY - y0; if (dy < -28) { setSheet(true); y0 = null; } else if (dy > 28) { setSheet(false); y0 = null; } });
    grab.addEventListener('pointerup', () => { y0 = null; }); }
  new ResizeObserver(() => { if (!panel.classList.contains('open')) document.documentElement.style.setProperty('--sheet', panel.offsetHeight + 'px'); }).observe(panel);

  /* ---------- ссылка на вид: #v=quiet&t=1&m=walk&q=1 ---------- */
  let hashTimer = 0, applying = true;
  function saveHash(now) {
    if (applying) return; clearTimeout(hashTimer);
    const write = () => { const p = new URLSearchParams(); p.set('v', st.view); if (lighting.time > .02) p.set('t', lighting.time.toFixed(2)); if (st.mode === 'walk') p.set('m', 'walk'); if (st.train) p.set('q', '1'); if (tScale.checked) p.set('s', '1'); if (tObj.checked) p.set('o', '1'); history.replaceState(null, '', '#' + p.toString()); };
    if (now === true) write(); else hashTimer = setTimeout(write, 300);
  }
  function applyHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    if (p.get('q') === '1') setTraining(true);
    if (p.has('t')) setTime(Math.min(1, Math.max(0, +p.get('t') || 0)));
    if (p.get('s') === '1') { tScale.checked = true; tScale.onchange(); }
    tObj.checked = p.get('o') === '1'; labels.setObjects(tObj.checked);
    const v = views.find(x => x.id === p.get('v')) || views[0];
    if (p.get('m') === 'walk') { st.mode = 'walk'; $('mOrbit').setAttribute('aria-pressed', false); $('mWalk').setAttribute('aria-pressed', true); controls.setMode('walk', { pos: W(...(v.walk ? [v.walk[0], 0, v.walk[1]] : [v.cam[0], 0, v.cam[2]])), target: W(...(v.walkLook || v.tgt)) }); }
    flyTo(v, { instant: true });
  }
  addEventListener('hashchange', () => { applying = true; applyHash(); applying = false; });

  /* ---------- клавиши ---------- */
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input[type=text],textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^Digit[1-7]$/.test(e.code)) { stopTour(); flyTo(views[+e.code.slice(5) - 1]); }
    else if (e.code === 'Escape') { if (!card.hidden) hideCard(); else if (tour) stopTour(); else if (st.mode === 'orbit') flyTo(views[0]); }
    else if (e.code === 'KeyN') animateTime(lighting.time < .5 ? 1 : 0);
    else if (e.code === 'KeyT' && st.mode === 'orbit') tour ? stopTour() : startTour();
    else if (e.code === 'KeyR' && st.mode === 'orbit') $('bReset').click();
    else if (e.code === 'KeyE') { const d = nearestDoor(); if (d) toggleDoor(d); }
    else if (e.code === 'KeyO') setMode('orbit');
    else if (e.code === 'KeyP') setMode('walk');
  });

  /* ---------- размер окна ---------- */
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
    camera.aspect = w / h; camera.updateProjectionMatrix(); updateFov(); renderer.setSize(w, h); labels.setSize(w, h); invalidate();
  }
  addEventListener('resize', resize); visualViewport?.addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 300));

  /* ---------- старт ---------- */
  progress(70, 'шейдеры');
  setTraining(false); setTime(0); updateHint();
  applyHash(); applying = false; walkUI(); updateFov(); document.body.classList.toggle('walk', st.mode === 'walk'); $('lockHint').hidden = st.mode !== 'walk' || isTouch;
  if (compactMQ.matches) setSheet(false);
  try { if (renderer.compileAsync) { await renderer.compileAsync(parkScene, camera); await renderer.compileAsync(buildingScene, camera); } } catch (e) { /* не страшно */ }
  progress(88, 'отражения');
  try { lighting.captureReflections(); } catch (e) { console.warn('отражения', e); }
  progress(92, 'первый кадр');

  /* ---------- цикл: рисуем только когда что-то движется ---------- */
  const L = { frames: 0, slow: 0 }; let last = performance.now(); const mmTarget = new THREE.Vector3();
  function render() {
    const saved = controls.beforeRender();
    if (shadowsDirty) renderer.shadowMap.needsUpdate = true;
    renderer.autoClear = true; renderer.render(parkScene, camera);
    if (shadowsDirty) renderer.shadowMap.needsUpdate = true;
    renderer.autoClear = false; lighting.glassFor(camera); renderer.render(buildingScene, camera);
    shadowsDirty = false;
    labels.render(buildingScene, camera);
    controls.afterRender(saved);
  }
  function zoneAt(x, z) { return zones.find(q => x >= q.rect[0] && x <= q.rect[1] && z >= q.rect[2] && z <= q.rect[3]); }
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    let active = false;
    if (camTween) {
      const w = camTween; w.t = Math.min(1, w.t + dt / w.dur); const k = w.t < .5 ? 2 * w.t * w.t : 1 - Math.pow(-2 * w.t + 2, 2) / 2;
      camera.position.lerpVectors(w.p0, w.p1, k); controls.orbit.target.lerpVectors(w.t0, w.t1, k);
      if (w.t >= 1) { camTween = null; controls.interior = w.interior; } active = true;
    }
    if (timeTween) { const w = timeTween; w.t = Math.min(1, w.t + dt / 1.2); setTime(w.from + (w.to - w.from) * (w.t * w.t * (3 - 2 * w.t))); if (w.t >= 1) { timeTween = null; saveHash(); recapture(); } active = true; }
    if (controls.update(dt)) active = true;
    if (updateDoors(dt)) active = true;
    if (tour) { tour.t += dt; $('tourProg').style.width = Math.min(100, tour.t / STEP * 100) + '%'; if (tour.t >= STEP) tourGo(tour.i + 1); }
    if (!active && !needs) return;
    needs = false;
    render();
    // мини-план и текущая зона
    if (st.mode === 'walk') { camera.getWorldDirection(mmTarget).add(camera.position); minimap.update(camera, mmTarget); }
    else minimap.update(camera, controls.orbit.target);
    const fp = st.mode === 'walk' ? camera.position : controls.orbit.target, zn = zoneAt(fp.x + OX, fp.z + OZ);
    if ((zn?.id || null) !== st.zone) { st.zone = zn?.id || null; minimap.setActive(st.zone); if (st.mode === 'walk' && zn && !controls.isWalkTweening()) toast(`<b>${zn.code} · ${zn.name}</b> ${zn.mood}`, 1800); }
    // автокачество: если кадры долгие, уменьшаем разрешение
    if (active && dt > 0) { L.frames++; if (dt > 1 / 26) L.slow++; if (L.frames >= 45) { if (L.slow > 30 && pr > 1) { pr = Math.max(1, pr - .25); renderer.setPixelRatio(pr); resize(); console.info('Снижаю разрешение до', pr); } L.frames = L.slow = 0; } }
  }
  requestAnimationFrame(frame);
  await nextFrame(); await nextFrame();
  progress(100, 'готово');
  booted = true; sessionStorage.removeItem('bemolLost');
  const ld = $('loading'); ld.classList.add('done'); setTimeout(() => { ld.hidden = true; }, 450);
  window.__bemol = { renderer, camera, controls, lighting, parkScene, buildingScene, batches, bake: !!bake, flyTo, setMode, setTime, views, W, S, doors, toggleDoor, render: () => { needs = true; } };
}

main().catch(e => showError('Ошибка при запуске: ' + (e?.message || e) + '. Обновите страницу.'));
