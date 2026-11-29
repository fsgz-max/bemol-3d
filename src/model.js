// Геометрия павильона «Бемоль» и парка. Порядок построения важен:
// от него зависит последовательность случайных чисел, а значит и запечённый свет.
import * as THREE from 'three';
import { rnd, pick } from './rng.js';
import { ctx, W, H, OX, OZ, mesh, box, boxE, rbox, cyl, sph, capsule, lathe, torus, plane, floor, disc, wall, faces, addCollider, arcSlab, pleatedShade, place, bentTube, pillow, pillowGeo, slab, arcPts, smoothNormals } from './builders.js';

function dropBoxFace(geo, face) { // убрать грань BoxGeometry (0..5: +x,-x,+y,-y,+z,-z)
  const g = geo.groups[face], idx = Array.from(geo.index.array);
  idx.splice(g.start, g.count); geo.setIndex(idx); geo.clearGroups(); return geo;
}

export function buildModel({ M, G, pic, plain, T, assets }) {
  ctx.assets = assets;
  const B = new THREE.Group(); B.position.set(-OX, 0, -OZ); B.name = 'building';
  const P = new THREE.Group(); P.position.set(-OX, 0, -OZ); P.name = 'park';
  const groups = {}, doors = [];
  const mkGroup = (name, parent = B) => { const g = new THREE.Group(); g.name = name; parent.add(g); groups[name] = g; return g; };
  const lights = [];  // точечные источники: запекаются в Blender; в запасном режиме часть горит в реальном времени
  const pl = (x, y, z, color, eve, dist = 7, tag = '', dayK = .08) => lights.push({ pos: W(x, y, z), color, eve, day: eve * dayK, dist, tag });
  const joint = plain('#1a0f0b', .8);

  /* ---------- парк ---------- */
  ctx.B = P;
  { const g = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), M.grass); g.rotation.x = -Math.PI / 2; g.position.set(OX, -.45, OZ); g.receiveShadow = true; P.add(g); }
  floor(-30, 45, 11.8, 14.6, M.pave, -.44);
  // дерево: ствол с наклоном, ветви и крона из пучков листвы (карточки с альфа-текстурой, нормали — от центра кроны)
  function tree(x, z, s = 1, m = M.tree1) {
    const y0 = -.45, th = 2.3 * s, lx = (rnd() - .5) * .35 * s, lz = (rnd() - .5) * .35 * s;
    const tg = new THREE.CylinderGeometry(.1 * s, .19 * s, th, 10, 4), tp = tg.attributes.position;
    for (let i = 0; i < tp.count; i++) { const t = tp.getY(i) / th + .5; tp.setX(i, tp.getX(i) + lx * t * t); tp.setZ(i, tp.getZ(i) + lz * t * t); }
    tg.computeVertexNormals(); mesh(tg, M.trunk, x, y0 + th / 2, z);
    const top = new THREE.Vector3(x + lx, y0 + th, z + lz), C = top.clone().add(new THREE.Vector3(0, 1.25 * s, 0));
    const nb = 4 + Math.floor(rnd() * 3), up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < nb; i++) {
      const a = i / nb * Math.PI * 2 + rnd() * .8, len = (1.1 + rnd() * .6) * s, dir = new THREE.Vector3(Math.cos(a) * .75, .9 + rnd() * .5, Math.sin(a) * .75).normalize();
      const from = top.clone().add(new THREE.Vector3(0, -(.1 + rnd() * .5) * s, 0)), b = cyl(.03 * s, .075 * s, len, M.trunk, 0, 0, 0, 7);
      b.position.copy(from).addScaledVector(dir, len / 2); b.quaternion.setFromUnitVectors(up, dir);
    }
    const R = new THREE.Vector3(1.75, 1.35, 1.75).multiplyScalar(s * (.9 + rnd() * .25)), n = Math.round(70 * s);
    const P = [], N = [], UV = [], I = [], q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const u = rnd() * 2 - 1, ph = rnd() * Math.PI * 2, k = .55 + .45 * Math.pow(rnd(), .5), sq = Math.sqrt(1 - u * u);
      const c = new THREE.Vector3(Math.cos(ph) * sq * R.x * k, u * R.y * k, Math.sin(ph) * sq * R.z * k).add(C);
      const sz = (1.0 + rnd() * .6) * s; q.setFromEuler(e.set(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28)); const base = P.length / 3;
      for (const [a, b2] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        v.set(a * sz / 2, b2 * sz / 2, 0).applyQuaternion(q).add(c); P.push(v.x, v.y, v.z);
        const nn = v.clone().sub(C).divide(R).normalize(); N.push(nn.x, nn.y, nn.z); UV.push((a + 1) / 2, (b2 + 1) / 2);
      }
      I.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); fg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); fg.setIndex(I);
    mesh(fg, m, 0, 0, 0);
  }
  [[-5, -4, 1.3], [-7, 3, 1.1], [-9, -1, 1.4], [3, -5, 1.2], [9, -5.5, 1.4], [15, -4.5, 1.1], [21, -3, 1.3], [22, 4, 1.2], [21.5, 9.5, 1], [13, 18.5, 1.4], [24, 17, 1.1], [-14, 4, 1.5], [28, -8, 1.6], [-2, -12, 1.5], [14, -12, 1.6], [-20, 18, 1.4]]
    .forEach(([x, z, s], i) => tree(x, z, s, [M.tree1, M.tree2, M.tree3, M.tree1][i % 4]));
  const parkLamps = [[-6, 11.6], [2.5, 11.6], [12.5, 11.6], [22, 11.6]];
  // фонари: классический парковый фонарь (CC0), плафон светится
  parkLamps.forEach(([x, z]) => place('street_lamp_01', x, -.45, z, Math.PI / 2, .95, P, { street_lamp_01_glass: G.lamp, street_lamp_01_bulb: G.bulb }) || (cyl(.05, .07, 3.6, M.blackMetal, x, -.45 + 1.8, z, 10), sph(.18, G.lamp, x, 3.25, z)));
  // скамейки вдоль аллеи: гнутый стальной каркас, скруглённые деревянные рейки, лицом к павильону
  [[-2, 12.0], [7.6, 12.0], [17, 12.0]].forEach(([x, z]) => {
    const g = new THREE.Group(); g.position.set(x, -.45, z); P.add(g);
    for (const dx of [-.68, .68]) {
      bentTube([[dx, 0, -.24], [dx, .4, -.21], [dx, .41, .17], [dx, .86, .3]], .018, M.blackMetal, g, { bend: .07 });
      bentTube([[dx, 0, .23], [dx, .41, .15]], .018, M.blackMetal, g, { bend: .02 });
    }
    for (let k = 0; k < 4; k++) rbox(1.62, .035, .085, .012, M.darkWood, 0, .44, -.17 + k * .1, g);
    for (let k = 0; k < 3; k++) { const o = rbox(1.62, .085, .03, .012, M.darkWood, 0, .55 + k * .11, .2 + k * .036, g); o.rotation.x = -.32; }
  });

  /* ---------- цоколь и полы ---------- */
  ctx.B = B;
  { const o = boxE(-.2, 15.36, -.45, 0, -.2, 6.66, M.plinth); dropBoxFace(o.geometry, 2); }
  { const o = boxE(0, 15.16, -.45, -.02, 6.66, 9.58, M.plinth); dropBoxFace(o.geometry, 2); }
  floor(-.2, 0, 2.5, 6.66, M.plinth, 0);
  floor(0, 15.16, 6.5, 9.58, M.deck, 0);
  floor(0, 5, 2.5, 6.5, M.park);            // тихое крыло — ёлочка
  floor(0, 4.8, 0, 2.5, M.carpet);          // кабинет — шерстяное покрытие
  floor(5, 8.85, 2.55, 6.5, M.terr);        // зал (без наложения на кухню)
  floor(8.85, 10, 3.0, 6.5, M.terr);
  floor(10, 15.16, 3, 6.5, M.terr);         // вход
  floor(5, 8.85, 0, 2.55, M.darkTile);      // за баром
  floor(8.85, 12.93, 0, 3, M.darkTile);     // кухня
  floor(12.93, 15.16, 0, 3, M.terr);        // санузлы

  /* ---------- стены (с проёмами под двери) ---------- */
  wall(-.2, 5, -.2, 0, H, faces(M.larchOut, { pz: M.sage }));
  wall(5, 8.85, -.2, 0, H, faces(M.larchOut, { pz: M.sap }));
  wall(8.85, 12.93, -.2, 0, H, faces(M.larchOut, { pz: M.white }));
  wall(12.93, 15.36, -.2, 0, H, faces(M.larchOut, { pz: M.white }));
  wall(15.16, 15.36, 0, 3, H, faces(M.larchOut, { nx: M.white }));
  wall(15.16, 15.36, 3, 6.66, H, faces(M.larchOut, { nx: M.graphite }));
  wall(-.2, 0, 0, 2.5, H, faces(M.larchOut, { px: M.sage }));
  // перегородка кабинета: внизу сапели, выше рифлёное стекло, проём двери 3,95–4,75
  wall(0, 3.9, 2.45, 2.55, 1.0, faces(M.sap));
  wall(0, 3.9, 2.47, 2.53, 2.3, faces(M.ribGlass), 1.0);
  boxE(0, 3.9, 3.3, 3.5, 2.45, 2.55, M.sap);
  wall(3.9, 3.95, 2.45, 2.55, 2.2, faces(M.sap)); wall(4.75, 4.8, 2.45, 2.55, 2.2, faces(M.sap));
  wall(3.9, 4.8, 2.45, 2.55, H - 2.2, faces(M.sap), 2.2);
  plane(.42, .13, G.busy, 4.35, 2.4, 2.556);
  wall(4.8, 5, 0, 2.5, H, faces(M.sap, { nx: M.sage }));
  // кухня и санузлы: стена со скрытыми дверями в сетке панелей (кухня 11,25–12,05; гостевой санузел 13,1–13,85)
  wall(8.85, 8.97, 0, 2.94, H, faces(M.white, { nx: M.sap }));
  const kw = faces(M.white, { pz: M.sap });
  wall(8.85, 11.25, 2.94, 3.06, H, faces(M.white, { pz: M.sap, nx: M.sap })); wall(12.05, 13.1, 2.94, 3.06, H, kw); wall(13.85, 15.16, 2.94, 3.06, H, kw);
  wall(11.25, 12.05, 2.94, 3.06, H - 2.2, kw, 2.2); wall(13.1, 13.85, 2.94, 3.06, H - 2.2, kw, 2.2);
  // кухня ↔ служебный санузел: проём 0,3–1,08
  wall(12.87, 12.97, 0, .3, H, faces(M.white)); wall(12.87, 12.97, 1.08, 2.94, H, faces(M.white)); wall(12.87, 12.97, .3, 1.08, H - 2.2, faces(M.white), 2.2);
  wall(12.97, 15.16, 1.38, 1.48, H, faces(M.white));
  // швы панелей сапели (стена бара, стена кухни со стороны входа, торцы)
  { const jx = [9.45, 10.05, 10.65, 11.25, 12.05, 12.5, 13.1, 13.85, 14.5];
    jx.forEach(x => boxE(x - .003, x + .003, 0, H, 3.06, 3.064, joint)); boxE(8.85, 15.16, 2.197, 2.203, 3.06, 3.064, joint);
    [5.64, 6.28, 6.92, 7.56, 8.2].forEach(x => boxE(x - .003, x + .003, .94, H, 0, .004, joint)); boxE(5, 8.85, 2.397, 2.403, 0, .004, joint);
  }
  sph(.03, G.wc, 13.98, 1.7, 3.075, B, 8, 6);
  plane(.16, .16, pic(T.wcSign, '#d8cfc0'), 14.2, 1.62, 3.065);
  plane(.3, .075, pic(T.staffSign, '#d8cfc0'), 12.55, 1.62, 3.065);

  // двери на петлях (открываются сами, когда подходишь в «Прогулке»)
  function door(name, hx, hz, w, along, swing, mats, { h = 2.18, t = .04, glass = false } = {}) {
    const g = mkGroup('door_' + name); g.position.set(hx, 0, hz);
    if (along === 'x') {
      if (glass) { // рама из брусков и стекло (раньше рама была сплошной — дверь выглядела чёрной плитой)
        boxE(0, .06, 0, h, -.02, .02, M.frame, g); boxE(w - .06, w, 0, h, -.02, .02, M.frame, g);
        boxE(.06, w - .06, 0, .1, -.02, .02, M.frame, g); boxE(.06, w - .06, h - .07, h, -.02, .02, M.frame, g);
        boxE(.06, w - .06, .1, h - .07, -.006, .006, M.glass, g);
        [0, 1].forEach(s => { boxE(w - .12, w - .1, .7, 1.6, s ? .045 : -.065, s ? .065 : -.045, M.brass, g); [.78, 1.52].forEach(y => boxE(w - .12, w - .1, y - .01, y + .01, s ? .02 : -.045, s ? .045 : -.02, M.brass, g)); }); }
      else { boxE(.004, w - .004, .008, h, -t / 2, t / 2, mats, g); [-1, 1].forEach(s => { cyl(.01, .01, .12, M.brass, w - .07, 1.02, s * (t / 2 + .03), 8, g).rotation.x = Math.PI / 2; boxE(w - .2, w - .06, 1.01, 1.03, s * (t / 2 + .045) - .01, s * (t / 2 + .045) + .01, M.brass, g); }); }
    } else {
      boxE(-t / 2, t / 2, .008, h, .004, w - .004, mats, g);
      [-1, 1].forEach(s => { cyl(.01, .01, .12, M.brass, s * (t / 2 + .03), 1.02, w - .07, 8, g).rotation.z = Math.PI / 2; boxE(s * (t / 2 + .045) - .01, s * (t / 2 + .045) + .01, 1.01, 1.03, w - .2, w - .06, M.brass, g); });
    }
    const c = along === 'x' ? addCollider(hx, hx + w, hz - .06, hz + .06, 0, h) : addCollider(hx - .06, hx + .06, hz, hz + w, 0, h);
    const d = { name, group: g, swing, w, open: 0, target: 0, collider: c, center: along === 'x' ? { x: hx + w / 2, z: hz } : { x: hx, z: hz + w / 2 } };
    c.door = d; doors.push(d); return d;
  }
  door('cabinet', 3.96, 2.5, .78, 'x', 1, M.sap);
  door('kitchen', 11.26, 3.0, .78, 'x', 1, faces(M.white, { pz: M.sap }));
  door('wc', 13.11, 3.0, .73, 'x', 1, faces(M.white, { pz: M.sap }));
  door('staff', 12.92, .31, .76, 'z', 1, M.white);

  // остекление: юг (z=6,5) и запад (x=0, z 2,5..6,5)
  const glassGroup = mkGroup('glass');
  function glazing(x1, z1, x2, z2, step = 1.26) {
    const len = Math.hypot(x2 - x1, z2 - z1), ang = Math.atan2(z2 - z1, x2 - x1);
    const g = new THREE.Group(); g.position.set(x1, 0, z1); g.rotation.y = -ang; glassGroup.add(g);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(len, H - .1), M.glass); p.position.set(len / 2, (H - .1) / 2, 0); g.add(p);
    const n = Math.max(1, Math.round(len / step));
    for (let i = 0; i <= n; i++) box(.05, H - .1, .07, M.frame, len * i / n, (H - .1) / 2, 0, g);
    box(len, .07, .08, M.frame, len / 2, .035, 0, g); box(len, .06, .08, M.frame, len / 2, H - .13, 0, g); box(len, .03, .06, M.frame, len / 2, 2.5, 0, g);
    addCollider(x1 - .05, x2 + .05, z1 - .05, z2 + .05);
  }
  glazing(0, 6.5, 12.05, 6.5); glazing(12.95, 6.5, 15.16, 6.5); glazing(0, 2.5, 0, 6.5, 1.33);
  boxE(12.05, 12.95, 2.6, 3.4, 6.46, 6.54, M.frame);
  boxE(12.02, 12.06, 0, 2.6, 6.45, 6.55, M.frame); boxE(12.94, 12.98, 0, 2.6, 6.45, 6.55, M.frame);
  door('entrance', 12.07, 6.5, .86, 'x', -1, null, { h: 2.58, glass: true });
  [[0, 0], [5, 0], [10, 0], [15.16, 0], [0, 6.5], [5, 6.5], [10, 6.5], [15.16, 6.5], [0, 2.5]].forEach(([x, z]) => boxE(x - .08, x + .08, 0, H, z - .08, z + .08, M.frame));
  // летние льняные шторы у южного стекла (собраны)
  [0.6, 3.1, 5.6, 8.1, 10.6].forEach(x => { const r = capsule(.05, 1.0, M.milk, x + .55, 3.25, 6.4, B, 10); r.rotation.z = Math.PI / 2; boxE(x, x + 1.1, 3.34, 3.37, 6.37, 6.43, M.frame); });

  /* ---------- крыша, потолок и светильники ---------- */
  const roofGroup = mkGroup('roof');
  {
    const s = new THREE.Shape(); const x0 = -.35, x1 = 15.51, z0 = -.35, z1 = 7.85, rN = .35, rS = 1.8;
    const Pt = (x, z) => [x, -z];
    s.moveTo(...Pt(x0 + rN, z0)); s.lineTo(...Pt(x1 - rN, z0)); s.quadraticCurveTo(...Pt(x1, z0), ...Pt(x1, z0 + rN)); s.lineTo(...Pt(x1, z1 - rS)); s.quadraticCurveTo(...Pt(x1, z1), ...Pt(x1 - rS, z1)); s.lineTo(...Pt(x0 + rS, z1)); s.quadraticCurveTo(...Pt(x0, z1), ...Pt(x0, z1 - rS)); s.lineTo(...Pt(x0, z0 + rN)); s.quadraticCurveTo(...Pt(x0, z0), ...Pt(x0 + rN, z0));
    const geo = new THREE.ExtrudeGeometry(s, { depth: .38, bevelEnabled: false, curveSegments: 12 });
    const r = new THREE.Mesh(geo, [M.roofTop, M.fascia]); r.rotation.x = -Math.PI / 2; r.position.y = H; r.castShadow = r.receiveShadow = true; roofGroup.add(r);
    for (let x = 1; x < 15; x += 1.6) cyl(.05, .05, .02, G.bulb, x, H - .01, 7.3, 12, roofGroup);
    const d = new THREE.Mesh(new THREE.CircleGeometry(.3, 40), M.black); d.position.set(12.5, H + .19, 7.86); roofGroup.add(d);
    const d2 = new THREE.Mesh(new THREE.CircleGeometry(.11, 30), M.red); d2.position.set(12.5, H + .19, 7.862); roofGroup.add(d2);
  }
  plane(15.16, 6.5, M.ceiling, 7.58, H - .06, 3.25, 0, Math.PI / 2, roofGroup);
  // точечные светильники в потолке (вход, зал) и панели (кухня, санузлы — без окон, горят и днём)
  const downlight = (x, z) => { cyl(.07, .07, .02, M.black, x, H - .075, z, 20, roofGroup); cyl(.05, .05, .012, G.downlight, x, H - .088, z, 20, roofGroup); };
  [[12.5, 4.6], [10.8, 4.8], [13.9, 5.6], [10.6, 3.9], [5.9, 5.1], [5.9, 4.3], [8.9, 6.05], [10.2, 6.05]].forEach(([x, z]) => downlight(x, z));
  const panel = (x, z, w = .6, d = .6) => { boxE(x - w / 2 - .02, x + w / 2 + .02, H - .085, H - .065, z - d / 2 - .02, z + d / 2 + .02, M.white, roofGroup); boxE(x - w / 2, x + w / 2, H - .09, H - .085, z - d / 2, z + d / 2, G.panel, roofGroup); };
  panel(10, 1.45, 1.2, .3); panel(12.1, 1.45, 1.2, .3); panel(14.05, 2.2, .45, .45); panel(14.05, .69, .45, .45);
  plane(2.6, .65, M.letters, 15.375, 2.3, 3.4, Math.PI / 2);

  /* ---------- общие предметы ---------- */
  // стул: лицом к (cx, cz). Дерево: точёные ножки, задние ножки плавно переходят в стойки спинки, гнутая спинка,
  // мягкое сиденье (soft — ещё и мягкая накладка на спинке). metal — терраса: графитовая гнутая трубка и коньячные подушки.
  function chair(x, z, cx, cz, { seat = M.cognac, frame = M.darkWood, h = .46, p = B, soft = false, metal = false } = {}) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(-(cx - x), -(cz - z)); p.add(g);
    if (metal) {
      for (const sx of [-1, 1]) {
        bentTube([[sx * .2, 0, -.22], [sx * .2, h - .025, -.2], [sx * .2, h - .025, .16], [sx * .205, h + .43, .25]], .011, frame, g, { bend: .06 });
        bentTube([[sx * .2, 0, .25], [sx * .2, h - .025, .16]], .011, frame, g, { bend: .02 });
      }
      bentTube([[-.205, h + .43, .25], [0, h + .45, .31], [.205, h + .43, .25]], .011, frame, g, { bend: .2 });
      bentTube([[-.2, h + .2, .205], [0, h + .21, .25], [.2, h + .2, .205]], .009, frame, g, { bend: .2 });
      bentTube([[-.2, h - .05, -.2], [.2, h - .05, -.2]], .008, frame, g);
      rbox(.41, .014, .37, .006, frame, 0, h - .012, -.02, g);
      pillow(.43, .06, .41, seat, 0, h + .025, -.02, g, { r: .026, puff: .3, seg: 2 });
      const bk = mesh(pillowGeo(.39, .19, .045, { axis: 'z', r: .02, puff: .3, bend: .5, seg: 2 }), seat, 0, h + .31, .235, g); bk.rotation.x = -.2;
      return g;
    }
    for (const sx of [-1, 1]) {
      const l = cyl(.017, .012, h - .03, frame, sx * .19, (h - .03) / 2, -.18, 8, g); l.rotation.z = sx * .025; l.rotation.x = .02;
      bentTube([[sx * .18, 0, .22], [sx * .185, h - .04, .17], [sx * .175, h + .43, .235]], .014, frame, g, { bend: .12, radial: 8 });
      const st = cyl(.008, .008, .36, frame, sx * .186, .17, -.005, 8, g); st.rotation.x = Math.PI / 2 + .1;
    }
    { const st = cyl(.008, .008, .37, frame, 0, .15, -.18, 8, g); st.rotation.z = Math.PI / 2; }
    rbox(.39, .05, .37, .012, frame, 0, h - .055, -.005, g);
    pillow(.44, .065, .42, seat, 0, h + .002, -.01, g, { r: .026, puff: .28, seg: 2 });
    const shell = mesh(pillowGeo(.42, .15, .018, { axis: 'z', r: .008, puff: 0, bend: .45, seg: 2 }), frame, 0, h + .33, .232, g); shell.rotation.x = -.13;
    if (soft) { const pad = mesh(pillowGeo(.38, .17, .04, { axis: 'z', r: .018, puff: .35, bend: .43, seg: 2 }), seat, 0, h + .3, .2, g); pad.rotation.x = -.13; }
    return g;
  }
  function roundTable(x, z, r, h, top, p = B, base = M.blackMetal) {
    lathe([[0, h], [r - .012, h], [r, h - .008], [r, h - .028], [r - .012, h - .036], [0, h - .036]], top, x, 0, z, 44, p);
    cyl(.032, .032, h - .06, base, x, (h - .06) / 2 + .02, z, 14, p);
    lathe([[0, .0], [.23, 0], [.23, .012], [.16, .03], [.06, .07], [.035, .09], [0, .09]], base, x, 0, z, 28, p);
  }
  function floorLamp(x, z, p = B) {
    lathe([[0, 0], [.15, 0], [.15, .012], [.12, .03], [0, .032]], M.blackMetal, x, 0, z, 24, p);
    cyl(.011, .011, 1.42, M.brass, x, .74, z, 10, p);
    pleatedShade(.15, .24, .3, G.pleat, x, 1.55, z, p, 26);
    sph(.045, G.bulb, x, 1.5, z, p, 10, 8);
  }
  // растения: модели CC0 (Poly Haven) вместо шаров
  function plant(x, z, s = 1, p = B, y = 0) {
    const r = rnd(); // вращение — от общего генератора, детерминированно
    if (s >= 1.05) place('potted_plant_01', x, y, z, r * 6.28, .85 + (s - 1) * .7, p);
    else if (s >= .78) place('potted_plant_02', x, y, z, r * 6.28, s * 1.05, p);
    else place('potted_plant_04', x, y, z, r * 6.28, s * 2.1, p);
  }
  // диванная подушка (модель CC0, ткань — материал проекта); ry — куда смотрит лицевая сторона
  function cushion(x, y, z, ry, m, s = .78) { if (!place('throw_pillows_01', x, y, z, ry, s, B, { throw_pillows_01: m })) { const c = rbox(.4, .4, .13, .07, m, x, y + .2, z); c.rotation.y = ry; } }
  // пучок растений: три скрещённые карточки, нормали вверх-наружу (мягкая светотень)
  function tuft(x, y, z, w, h, m, p = B) {
    const P = [], N = [], UV = [], I = [], a0 = rnd() * Math.PI;
    for (let k = 0; k < 3; k++) {
      const a = a0 + k * Math.PI / 3, cx = Math.cos(a) * w / 2, cz = Math.sin(a) * w / 2, b = P.length / 3;
      for (const [sx, sy] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { const px = x + sx * cx, py = y + sy * h, pz = z + sx * cz; P.push(px, py, pz); const v = new THREE.Vector3(px - x, py - (y - h * .4), pz - z).normalize(); N.push(v.x, v.y, v.z); UV.push((sx + 1) / 2, sy); }
      I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I);
    const o = mesh(g, m, 0, 0, 0, p); o.castShadow = false; return o;
  }
  function stool(x, z, p = B) { place('bar_chair_round_01', x, 0, z, Math.PI + rnd() * .3, 1.0, p); }
  // кресла — модели CC0: у чтения — деревянный каркас и подушки в карамельном велюре, в кабинете — кожаное кресло «середины века»
  function armchair(x, z, cx, cz, kind = 'reading') {
    const ry = Math.atan2(cx - x, cz - z);
    const o = kind === 'cabinet' ? place('mid_century_lounge_chair', x, 0, z, ry, .84) : place('modern_arm_chair_01', x, 0, z, ry, .9, B, { modern_arm_chair_01_pillow: M.caramel });
    if (o) return o;
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(-(cx - x), -(cz - z)); B.add(g);
    rbox(.74, .2, .7, .07, M.caramel, 0, .2, .02, g, 2);
    rbox(.6, .12, .56, .05, M.caramel, 0, .36, -.02, g, 2);
    arcSlab(.7, .14, .5, 1.05, M.caramel, 0, .3, .28, g, 14);
    [-.33, .33].forEach(a => rbox(.12, .28, .66, .06, M.caramel, a, .42, .02, g, 2));
    for (const [a, b] of [[-.3, -.27], [.3, -.27], [-.3, .29], [.3, .29]]) cyl(.018, .012, .1, M.brass, a, .05, b, 8, g);
  }
  // чашка с ручкой; ry — куда смотрит ручка
  function cup(x, y, z, p = B, m = M.ceramic, ry = rnd() * 6.28) {
    lathe([[0, 0], [.028, 0], [.034, .012], [.04, .06], [.037, .062], [.034, .016], [0, .014]], m, x, y, z, 16, p);
    const hd = new THREE.Mesh(new THREE.TorusGeometry(.016, .0045, 6, 10, Math.PI), m); hd.position.set(x + Math.cos(ry) * .041, y + .034, z + Math.sin(ry) * .041); hd.rotation.set(0, -ry, -Math.PI / 2); hd.castShadow = hd.receiveShadow = true; p.add(hd);
  }
  // книга: цветная обложка и корешок, сверху светлый срез страниц
  const pages = plain('#e6dcc6', .9, undefined, { lm: .4 });
  const bookMat = (c) => faces(plain(c, .8, undefined, { lm: .4 }), { py: pages });
  function books(x0, x1, y, z, depth, palette, p = B) {
    let x = x0;
    while (x < x1) { const t = .025 + rnd() * .035, hh = .2 + rnd() * .1; if (x + t > x1) break; box(t, hh, depth * (.8 + rnd() * .2), bookMat(pick(palette)), x + t / 2, y + hh / 2, z, p); x += t + .003; if (rnd() < .05) x += .06; }
  }
  // стопка книг плашмя
  function bookStack(x, y, z, n, palette, p = B) {
    for (let i = 0; i < n; i++) { const w = .15 + rnd() * .06, d = .21 + rnd() * .05, t = .022 + rnd() * .018; const b = box(w, t, d, faces(plain(pick(palette), .8, undefined, { lm: .4 }), { px: pages, nz: pages, pz: pages }), x, y + t / 2, z, p); b.rotation.y = (rnd() - .5) * .5; y += t; }
  }

  /* ---------- бар (П2) ---------- */
  // задний бар: тумбы с дверцами, кварц, кофемашина, кофемолка, полка с чашками
  boxE(5, 8.85, .08, .9, 0, .6, M.sap); boxE(5.02, 8.83, 0, .08, .02, .55, M.black); boxE(5, 8.85, .9, .94, 0, .62, M.quartz);
  addCollider(5, 8.85, 0, .62, 0, 1);
  [5.6, 6.2, 6.8, 7.4, 8.0].forEach(x => boxE(x - .003, x + .003, .1, .88, .6, .603, joint));
  [5.3, 5.9, 6.5, 7.1, 7.7, 8.3].forEach(x => boxE(x - .05, x + .05, .72, .73, .6, .615, M.brass));
  { // кофемашина: стальной корпус с деревянными боковинами, две группы с холдерами, манометр, паровые трубки, поддон, подогрев чашек сверху
    const g = new THREE.Group(); g.position.set(6.6, .94, .3); B.add(g);
    [[-.34, -.18], [.34, -.18], [-.34, .14], [.34, .14]].forEach(([a, b]) => cyl(.018, .022, .04, M.black, a, .02, b, 10, g));
    rbox(.76, .44, .42, .03, M.steel, 0, .28, -.02, g, 3);
    for (const sx of [-1, 1]) rbox(.026, .42, .43, .01, M.darkWood, sx * .392, .28, -.02, g, 2);
    rbox(.72, .012, .38, .005, M.chrome, 0, .505, -.03, g);
    bentTube([[-.35, .555, -.2], [.35, .555, -.2], [.35, .555, .15], [-.35, .555, .15], [-.35, .555, -.2]], .006, M.chrome, g, { bend: .03, radial: 6 });
    [[-.35, -.2], [.35, -.2], [.35, .15], [-.35, .15]].forEach(([a, b]) => cyl(.005, .005, .05, M.chrome, a, .53, b, 6, g));
    rbox(.6, .1, .012, .004, M.black, 0, .43, .196, g);
    { const gg = cyl(.034, .034, .016, M.chrome, 0, .43, .205, 20, g); gg.rotation.x = Math.PI / 2; const f = cyl(.028, .028, .004, M.ceramic, 0, .43, .214, 20, g); f.rotation.x = Math.PI / 2; const nd = box(.003, .022, .002, M.red, .006, .436, .217, g); nd.rotation.z = -.6; }
    for (const gx of [-.19, .19]) {
      for (let k = 0; k < 3; k++) { const b = cyl(.008, .008, .01, M.chrome, gx - .03 + k * .03, .43, .205, 10, g); b.rotation.x = Math.PI / 2; }
      rbox(.09, .07, .06, .014, M.chrome, gx, .32, .22, g);
      cyl(.05, .05, .045, M.chrome, gx, .265, .245, 20, g); cyl(.044, .04, .035, M.chrome, gx, .225, .245, 18, g);
      for (const d of [-.012, .012]) cyl(.006, .006, .03, M.chrome, gx + d, .195, .245, 6, g);
      const hd = cyl(.012, .017, .13, M.black, gx, .21, .345, 10, g); hd.rotation.x = Math.PI / 2 - .22;
    }
    rbox(.7, .03, .16, .008, M.chrome, 0, .075, .265, g); rbox(.66, .004, .13, .002, M.black, 0, .0915, .265, g);
    cup(-.19, .093, .265, g, M.ceramic, Math.PI / 2);
    for (const sx of [-1, 1]) {
      bentTube([[sx * .34, .37, .19], [sx * .36, .37, .27], [sx * .36, .15, .3]], .006, M.chrome, g, { bend: .04, radial: 6 });
      const kn = cyl(.022, .022, .03, M.black, sx * .3, .37, .2, 14, g); kn.rotation.x = Math.PI / 2;
    }
    for (let i = 0; i < 6; i++) cup(-.27 + i * .11, .511, -.1 + (i % 2) * .1, g, M.ceramic, Math.PI * (i % 2));
  }
  { // кофемолки: корпус, бункер для зёрен, носик и питчер
    [7.3, 7.6].forEach(x => {
      const g = new THREE.Group(); g.position.set(x, .94, .3); B.add(g);
      rbox(.17, .025, .27, .008, M.black, 0, .0125, -.02, g);
      rbox(.15, .3, .21, .03, M.black, 0, .17, -.04, g, 3);
      cyl(.06, .06, .03, M.chrome, 0, .335, -.04, 20, g);
      lathe([[0, 0], [.05, 0], [.095, .18], [0, .18]], M.amberGlass, 0, .35, -.04, 22, g);
      lathe([[0, .18], [.1, .18], [.1, .195], [.075, .21], [0, .215]], M.black, 0, .35, -.04, 22, g);
      rbox(.04, .03, .06, .01, M.chrome, 0, .17, .09, g);
      lathe([[0, 0], [.035, 0], [.04, .07], [.042, .075], [0, .075]], M.steel, 0, .03, .09, 16, g);
    });
  }
  boxE(5.1, 6.4, 1.3, 1.33, 0, .28, M.sap);
  for (let i = 0; i < 9; i++) { const m = i % 3 == 2 ? M.amber : M.cream; pillow(.115, .19, .07, m, 5.4 + i * .14, 1.43, .12, B, { axis: 'z', r: .02, puff: .45 }); rbox(.115, .02, .025, .006, m, 5.4 + i * .14, 1.53, .12); }
  for (let i = 0; i < 8; i++) cup(5.2 + i * .15, 1.33, .2);
  plane(3.85, .12, G.opal, 6.925, 2.2, .012);
  plane(1.7, .42, G.lightbox, 6.9, 2.75, .012);
  boxE(6.03, 7.77, 2.52, 2.98, 0, .02, M.brass);
  [5.55, 5.95, 7.85, 8.25].forEach(x => { sph(.09, G.opal, x, 2.55, .1, B, 14, 10); cyl(.02, .02, .06, M.brass, x, 2.55, .03, 8).rotation.x = Math.PI / 2; });
  plane(.5, .7, pic(T.posterLeaf, '#5a4a36'), 5.55, 1.75, .012); plane(.48, .68, pic(T.posterB, '#9a3a30'), 8.3, 1.75, .012);
  // стойка: оливковая плитка, кварцевая столешница, латунная подножка
  boxE(5.36, 8.85, .08, 1.06, 2.0, 2.55, [M.olive, M.olive, M.quartz, M.olive, M.olive, M.sap]);
  boxE(5.4, 8.85, 0, .08, 2.05, 2.5, M.black);
  cyl(.275, .275, .98, M.olive, 5.36, .57, 2.275, 40); cyl(.24, .24, .08, M.black, 5.36, .04, 2.275, 32);
  slab([[8.9, 1.95], ...arcPts(5.36, 2.285, .335, -Math.PI / 2, -Math.PI * 1.5, 20), [8.9, 2.62]], 1.06, 1.1, M.quartz, B, { bevel: .008, segs: 2 });
  addCollider(5.03, 8.9, 1.95, 2.62, 0, 1.45);
  { const r = cyl(.018, .018, 3.1, M.brass, 7.15, .2, 2.67, 12); r.rotation.z = Math.PI / 2; [5.8, 7.15, 8.5].forEach(x => boxE(x - .01, x + .01, .18, .22, 2.55, 2.67, M.brass)); }
  // витрина с круассанами и тортом
  boxE(7.0, 8.1, 1.1, 1.45, 2.05, 2.5, M.glass); boxE(7.0, 8.1, 1.1, 1.12, 2.05, 2.5, M.sap); boxE(7.0, 8.1, 1.44, 1.46, 2.05, 2.5, M.frame);
  for (let i = 0; i < 6; i++) place('croissant', 7.17 + (i % 3) * .2, 1.12, 2.18 + Math.floor(i / 3) * .14, (rnd() - .5) * .6, .9);
  place('carrot_cake', 7.88, 1.12, 2.28, 0, .85);
  boxE(8.42, 8.68, 1.1, 1.12, 2.15, 2.35, M.black); { const t = boxE(8.44, 8.66, 1.12, 1.28, 2.24, 2.25, M.black); t.rotation.x = -.25; }
  [[5.5, 2.2], [5.75, 2.32], [6.0, 2.2]].forEach(([x, z]) => cup(x, 1.1, z));
  // люстра-круассан над баром
  function croissantChandelier(x, z, y) {
    const g = new THREE.Group(); g.position.set(x, y, z); B.add(g);
    const n = 13, R = .62, span = 3.3;
    const Pc = t => { const a = t * span; return [Math.sin(a) * R * (1 - .12 * Math.abs(t)), -.22 * Math.pow(Math.abs(t) * 2, 2.2), Math.cos(a) * R - R * .35]; };
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1) - .5; const r = .27 * Math.pow(1 - Math.abs(t) * 1.75, .75) + .035;
      const [px, py, pz] = Pc(t), [qx, , qz] = Pc(t + .01); const ang = Math.atan2(qz - pz, qx - px);
      const o = sph(r, M.rattan, px, py, pz, g, 18, 12); o.scale.set(1.25, .78, 1); o.rotation.y = -ang;
      if (i > 0 && i < n - 1) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, .013, 6, 24), M.darkWood); ring.position.set(px, py, pz); ring.rotation.y = -ang + Math.PI / 2; ring.scale.set(1, .78, 1); g.add(ring); }
    }
    [-.22, 0, .22].forEach(t => { const [px, py, pz] = Pc(t); cyl(.005, .005, H - y - py, M.black, px, py + (H - y - py) / 2, pz, 6, g); });
    [-.2, 0, .2].forEach(t => { const [px, py, pz] = Pc(t); sph(.075, G.bulb, px, py - .2, pz, g, 12, 8); pl(x + px, y + py - .3, z + pz, '#ffc98a', 9, 6, 'bar'); });
  }
  croissantChandelier(7.05, 2.25, 2.25);

  /* ---------- стеллаж-перегородка и занавес (ось 5) ---------- */
  {
    const x1 = 4.85, x2 = 5.25, z1 = 3.9, z2 = 6.35, h = 2.2;
    boxE(x1, x2, 0, .06, z1, z2, M.sap); boxE(x1, x2, h - .04, h, z1, z2, M.sap);
    [z1, z1 + .82, z1 + 1.64, z2 - .03].forEach(z => boxE(x1, x2, 0, h, z, z + .03, M.sap));
    const shelvesY = [.06, .5, .94, 1.38, 1.82]; shelvesY.forEach(y => boxE(x1, x2, y, y + .025, z1, z2, M.sap));
    const sleeve = ['#A3302A', '#EDE4D3', '#0E0C0A', '#C47A2C', '#3E4A35', '#D9A15B', '#2B4C5E', '#7A1F1A'];
    for (let s = 0; s < 4; s++) for (let c = 0; c < 3; c++) {
      const zc = z1 + .03 + c * .82; let z = zc + .02; const y0 = shelvesY[s] + .025; const bk = (s + c) % 2;
      while (z < zc + .76) { const t = bk ? .03 + rnd() * .03 : .012; const hh = bk ? .24 + rnd() * .12 : .31; box(bk ? .22 : .31, hh, t, bk ? bookMat(pick(sleeve)) : plain(pick(sleeve), .7, undefined, { lm: .4 }), (x1 + x2) / 2, y0 + hh / 2, z + t / 2); z += t + .004; if (rnd() < .06) z += .08; }
    }
    plant(5.05, 4.3, .5, B, 2.2); plant(5.05, 5.9, .45, B, 2.2);
    place('ceramic_vase_01', 5.05, 1.845, 5.1, 0, .7);
    plane(.3, .42, pic(T.posterLeaf, '#5a4a36'), 5.26, 1.15, 4.31, Math.PI / 2);
    addCollider(x1, x2, z1, z2, 0, h);
  }
  boxE(4.68, 4.72, 3.38, 3.42, 2.5, 6.45, M.brass);
  const curtainOpen = mkGroup('curtainOpen'), curtainClosed = mkGroup('curtainClosed');
  { // бархатный занавес: волны складок
    const wave = (z0, z1, k, grp) => { const n = Math.round((z1 - z0) / .09); for (let i = 0; i < n; i++) { const o = capsule(.06 * k, 3.15, M.velvetOlive, 4.7 + (i % 2 ? .035 : -.035), 1.72, z0 + (i + .5) * (z1 - z0) / n, grp, 8); o.scale.set(1, 1, .9); } };
    wave(2.6, 3.05, 1, curtainOpen); wave(6.1, 6.45, 1, curtainOpen);
    const c = new THREE.Mesh(new THREE.PlaneGeometry(3.95, 3.32, 60, 1), M.velvetOlive);
    { const pos = c.geometry.attributes.position; for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 34) * .035); c.geometry.computeVertexNormals(); }
    c.rotation.y = Math.PI / 2; c.position.set(4.7, 1.7, 4.48); c.castShadow = true; curtainClosed.add(c);
  }
  curtainClosed.visible = false;

  /* ---------- разговорная зона ---------- */
  { // диван-волна: стёганая спинка из валиков, три подушки, подлокотники
    boxE(5.4, 6.1, 0, .2, 4.05, 6.2, M.black);
    for (let i = 0; i < 3; i++) rbox(.74, .18, .72, .07, M.cognac, 5.76, .29, 4.4 + i * .73, B, 2);
    boxE(5.32, 5.4, .2, .95, 3.95, 6.3, M.cognac);
    for (let i = 0; i < 19; i++) { const o = capsule(.062, .42, M.cognac, 5.47, .7, 4.0 + i * .121, B, 10); o.rotation.z = -.14; }
    rbox(.8, .4, .26, .1, M.cognac, 5.75, .4, 6.28, B, 2); rbox(.8, .4, .26, .1, M.cognac, 5.75, .4, 3.96, B, 2);
    [[4.6, M.linen], [5.25, M.linenOlive], [5.85, M.linen]].forEach(([z, m]) => cushion(5.6, .38, z, Math.PI / 2 + (rnd() - .5) * .4, m));
    addCollider(5.3, 6.15, 3.83, 6.41, 0, .95);
  }
  disc(.85, M.rugLounge, 6.85, 5.05, .008);
  cyl(.3, .26, .4, M.amberGlass, 6.7, .2, 5.07, 32); cyl(.16, .14, .5, M.amberGlass, 7.15, .25, 4.55, 24);
  cyl(.035, .035, .08, G.candle, 6.7, .44, 5.07, 12);
  lathe([[0, 0], [.22, 0], [.27, .06], [.28, .2], [.25, .34], [.2, .38], [0, .39]], M.black, 7.44, 0, 5.48, 28);
  floorLamp(5.5, 3.82);
  [[7.9, 4.3], [9.3, 4.3]].forEach(([x, z]) => { roundTable(x, z, .3, .75, M.verde); chair(x, z - .5, x, z); chair(x, z + .5, x, z); });
  plane(.18, .09, pic(T.talkCard, '#d8c8b4'), 9.3, .82, 4.3, 0, 0).rotation.set(-.3, 0, 0);
  { const t = plane(.18, .09, pic(T.talkCard, '#d8c8b4'), 9.3, .82, 4.3); t.rotation.set(0, Math.PI, 0); }
  // стойка у окна и барные табуреты
  boxE(7.9, 10.9, 1.0, 1.05, 6.0, 6.42, M.sap); boxE(7.95, 10.85, 0, 1.0, 6.32, 6.4, M.sap); addCollider(7.9, 10.9, 6.0, 6.42, 0, 1.05);
  [8.3, 8.9, 9.5, 10.1, 10.7].forEach(x => stool(x, 5.7));
  plant(7.6, 6.2, .9); plant(11.4, 6.15, 1);

  /* ---------- вход (П1) ---------- */
  { // винил-пульт: открытые полки с пластинками, два проигрывателя
    boxE(10.1, 11.2, .86, .9, 3.16, 3.6, M.sap); boxE(10.1, 11.2, 0, .04, 3.16, 3.6, M.sap); boxE(10.1, 11.2, .43, .46, 3.18, 3.6, M.sap);
    [10.1, 10.64, 11.17].forEach(x => boxE(x, x + .03, 0, .86, 3.16, 3.6, M.sap)); boxE(10.1, 11.2, 0, .9, 3.13, 3.16, M.sap);
    addCollider(10.1, 11.2, 3.13, 3.6, 0, 1);
    const sl = ['#A3302A', '#EDE4D3', '#0E0C0A', '#C47A2C', '#3E4A35', '#D9A15B'];
    for (let r = 0; r < 2; r++) for (let i = 0; i < 26; i++) { const x = 10.15 + i * .039 + (i > 12 ? .05 : 0), y = r ? .46 : .04; box(.012, .31, .31, plain(pick(sl), .7, undefined, { lm: .4 }), x, y + .155, 3.38 + (rnd() - .5) * .02); }
    [10.38, 10.92].forEach(x => { boxE(x - .2, x + .2, .9, .98, 3.21, 3.55, M.black); cyl(.15, .15, .012, M.blackMetal, x - .03, .986, 3.38, 32); const rec = cyl(.15, .15, .003, M.record, x - .03, .994, 3.38, 32); rec.rotation.y = rnd() * 6; const arm = cyl(.005, .005, .22, M.chrome, x + .14, 1.0, 3.33, 6); arm.rotation.x = Math.PI / 2; arm.rotation.z = .4; cyl(.02, .02, .03, M.chrome, x + .15, .995, 3.45, 10); });
  }
  plane(.5, .5, pic(T.friday, '#c99a5a'), 10.65, 1.7, 3.066);
  // стойка ожидания
  lathe([[0, 0], [.3, 0], [.33, .05], [.35, .96], [.37, .98], [0, .98]], M.sap, 13.6, 0, 4.2, 36); cyl(.38, .38, .04, M.quartz, 13.6, 1.0, 4.2, 36); addCollider(13.25, 13.95, 3.85, 4.55, 0, 1.1);
  cyl(.06, .06, .22, M.glass, 13.5, 1.13, 4.1, 14); box(.18, .08, .12, M.brass, 13.72, 1.06, 4.3);
  // умывальники в оливковой нише
  boxE(15.06, 15.16, 0, 2.2, 3.15, 4.65, M.olive);
  boxE(14.62, 15.06, .8, .88, 3.2, 4.6, M.terr);
  [3.6, 4.2].forEach(z => {
    lathe([[0, .01], [.15, .01], [.17, .05], [.18, .12], [.165, .125], [.15, .06], [0, .05]], M.ceramic, 14.85, .88, z, 44);
    const sp = cyl(.012, .012, .16, M.chrome, 15.0, 1.12, z, 8); sp.rotation.z = Math.PI / 2; cyl(.012, .012, .2, M.chrome, 15.06, 1.0, z, 8);
    const mr = new THREE.Mesh(new THREE.CircleGeometry(.24, 32), M.mirror); mr.rotation.y = -Math.PI / 2; mr.position.set(15.055, 1.58, z); B.add(mr);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.25, .015, 8, 32), M.brass); rim.rotation.y = Math.PI / 2; rim.position.set(15.05, 1.58, z); B.add(rim);
  });
  // гардероб
  boxE(14.95, 15.16, 0, 2.2, 4.8, 6.4, M.sap); cyl(.015, .015, 1.5, M.brass, 14.8, 1.8, 5.6, 8).rotation.x = Math.PI / 2;
  [5.0, 5.3, 5.6, 5.9, 6.2].forEach(z => boxE(14.93, 14.95, 1.78, 1.82, z - .01, z + .01, M.brass));
  addCollider(14.6, 15.16, 3.15, 6.4, 0, 2.2);
  [5.1, 5.4, 5.9].forEach((z, i) => { const m = plain(['#2c2a2b', '#7A4A2A', '#3E4A35'][i], .9); capsule(.11, .55, m, 14.8, 1.33, z, B, 10).scale.set(.9, 1, 1.15); sph(.1, m, 14.8, 1.7, z, B, 10, 6).scale.set(1.4, .5, 1.3); });
  disc(.42, pic(T.record, '#1c1715'), 12.5, 6.05, .006, B, 48);
  plant(14.6, 6.15, 1.1); plant(9.95, 3.85, .8);

  /* ---------- тихое крыло (П3) ---------- */
  const QC = { x: 1.25, z: 5.35 };
  { const rugO = new THREE.Mesh(new THREE.CircleGeometry(1, 48), M.rugQuiet); rugO.rotation.x = -Math.PI / 2; rugO.scale.set(1.35, 1.0, 1); rugO.position.set(2.95, .008, 4.1); rugO.receiveShadow = true; B.add(rugO); }
  { // банкетка-волна вдоль стекла: цельное мягкое сиденье по дуге, основание и обивка спинки одной линией, стёганая спинка из валиков
    const C = QC, band = (r1, r2, zs, xe, n = 28) => [[C.x - r2, zs], ...arcPts(C.x, C.z, r2, Math.PI, Math.PI / 2, n), [xe, C.z + r2], [xe, C.z + r1], ...arcPts(C.x, C.z, r1, Math.PI / 2, Math.PI, n), [C.x - r1, zs]];
    slab(band(.3815, .8685, 2.95, 2.7), .15, .45, M.cognac, B, { bevel: .05, segs: 3 });
    slab(band(.43, .83, 2.97, 2.66), 0, .15, M.black);
    slab(band(1.045, 1.095, 2.95, 2.8), .15, .82, M.cognac, B, { bevel: .012, segs: 2 });
    for (let i = 0; i < 20; i++) { const o = capsule(.058, .44, M.cognac, C.x - .99, .6, 2.98 + i * .12, B, 10); o.rotation.z = .12; }
    const N = 12;
    for (let i = 0; i < N; i++) { const a = Math.PI - Math.PI / 2 * (i + .5) / N; const o = capsule(.058, .44, M.cognac, C.x + Math.cos(a) * .99, .6, C.z + Math.sin(a) * .99, B, 10); o.rotation.set(0, -a, -.12); }
    for (let i = 0; i < 13; i++) { const o = capsule(.058, .44, M.cognac, 1.3 + i * .115, .6, C.z + .99, B, 10); o.rotation.x = .12; }
    rbox(.2, .55, .6, .08, M.cognac, 2.78, .42, 6.07, B, 2);
    cushion(.42, .45, 3.35, Math.PI / 2 + .15, M.linen); cushion(.42, .45, 4.45, Math.PI / 2 - .1, M.linenOlive); cushion(2.3, .45, 6.22, Math.PI + .1, M.linen);
  }
  const quietCafe = mkGroup('quietCafe'), quietTrain = mkGroup('quietTrain');
  [[1.32, 3.35], [1.32, 4.5], [1.28, 5.42], [2.3, 5.45]].forEach(([x, z]) => roundTable(x, z, .3, .74, M.sap));
  chair(1.92, 3.35, 1.32, 3.35, { seat: M.cognac, p: quietCafe, soft: true });
  chair(1.92, 4.5, 1.32, 4.5, { seat: M.cognac, p: quietCafe, soft: true });
  chair(2.8, 5.05, 2.3, 5.45, { seat: M.cognac, p: quietCafe, soft: true });
  [[2.95, 3.9], [3.45, 4.4]].forEach(([x, z]) => lathe([[0, 0], [.22, 0], [.27, .06], [.28, .2], [.25, .34], [.2, .38], [0, .39]], M.caramel, x, 0, z, 28, quietCafe));
  armchair(3.5, 5.95, 4.3, 5.3); armchair(4.2, 5.3, 3.5, 5.95);
  lathe([[0, .5], [.2, .5], [.2, .53], [0, .53]], M.brass, 4.05, 0, 5.98, 24); cyl(.015, .015, .5, M.brass, 4.05, .25, 5.98, 8); cyl(.12, .12, .01, M.brass, 4.05, .005, 5.98, 20);
  bookStack(4.05, .53, 5.98, 3, ['#EDE4D3', '#A3302A', '#2B4C5E', '#3E4A35']);
  floorLamp(4.5, 6.2); plant(.35, 6.25, .9); plant(4.45, 4.3, .85);
  boxE(.35, 3.75, 0, .95, 2.58, 2.93, M.sap);
  for (let i = 0; i < 34; i++) { const x = .42 + i * .098; box(.035 + rnd() * .03, .26 + rnd() * .08, .24, bookMat(pick(['#EDE4D3', '#6E7A68', '#A0683F', '#2B4C5E', '#7A1F1A', '#C47A2C'])), x, .18 + .15, 2.76); box(.035 + rnd() * .03, .24 + rnd() * .08, .24, bookMat(pick(['#EDE4D3', '#3E4A35', '#A3302A', '#D9A15B'])), x + .02, .62, 2.76); }
  boxE(.35, 3.75, .46, .49, 2.58, 2.93, M.sap);
  [.7, 1.9, 3.2].forEach((x, i) => plant(x, 2.76, .55 + i % 2 * .1, B, .95));
  [[1.32, 3.35], [1.32, 4.5], [1.75, 5.45]].forEach(([x, z]) => { pleatedShade(.13, .18, .22, G.pleat, x, 2.3, z, B, 22); sph(.04, G.bulb, x, 2.27, z, B, 8, 6); cyl(.005, .005, 1.1, M.black, x, 2.95, z, 6); cyl(.04, .04, .02, M.black, x, H - .07, z, 12); pl(x, 2.15, z, '#ffd8a0', 3.5, 4, 'quiet'); });
  {
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; chair(3.05 + Math.cos(a) * 1.05, 4.05 + Math.sin(a) * 1.05, 3.05, 4.05, { seat: M.caramel, p: quietTrain, soft: true }); }
    plane(2.0, 1.2, M.screen, 2.95, 2.0, 2.64, 0, 0, quietTrain);
    boxE(1.9, 4.0, 2.62, 2.68, 2.6, 2.68, M.black, quietTrain);
    boxE(4.05, 4.6, 1.0, 1.85, 3.3, 3.33, M.white, quietTrain);
    [4.1, 4.55].forEach(x => { const l = cyl(.012, .012, 1.85, M.blackMetal, x, .92, 3.35, 6, quietTrain); l.rotation.x = .08; });
  }
  quietTrain.visible = false;

  /* ---------- кабинет психолога (П4) ---------- */
  disc(1.0, M.rugCab, 1.55, 1.45, .008);
  boxE(.08, 2.88, 0, .65, 0, .36, M.sap);
  books(.25, 1.7, .65, .18, .2, ['#EDE4D3', '#6E7A68', '#A0683F', '#2B4C5E']);
  place('ceramic_vase_01', 2.1, .65, .18, 0, .9); plant(2.6, .18, .5, B, .65);
  plane(1.0, .7, pic(T.artCabinet, '#c9b79a'), 1.5, 1.75, .012); boxE(.97, 2.03, 1.36, 2.14, 0, .01, M.darkWood);
  for (let i = 0; i < 12; i++) boxE(0, .04, .1, 3.1, .4 + i * .1, .45 + i * .1, M.sap);
  armchair(.91, 1.31, 1.75, 1.85, 'cabinet'); armchair(2.25, 1.55, .9, 1.05, 'cabinet');
  lathe([[0, .54], [.22, .54], [.22, .57], [0, .57]], M.caramel, 1.55, 0, 1.2, 28); cyl(.02, .02, .54, M.brass, 1.55, .27, 1.2, 8); cyl(.12, .12, .01, M.brass, 1.55, .005, 1.2, 20);
  cyl(.04, .035, .14, M.glass, 1.48, .64, 1.16, 14); boxE(1.58, 1.7, .57, .63, 1.15, 1.25, M.white);
  floorLamp(.35, 2.0);
  boxE(3.0, 4.2, .72, .76, .9, 1.5, M.sap); boxE(3.05, 3.1, 0, .72, .95, 1.45, M.sap); boxE(4.1, 4.15, 0, .72, .95, 1.45, M.sap);
  books(3.1, 3.4, .76, 1.0, .16, ['#EDE4D3', '#3E4A35']);
  chair(3.6, 1.85, 3.6, 1.2, { seat: M.caramel, soft: true });
  plant(4.5, .45, 1.2);
  place('wall_clock', 4.77, 1.85, 1.2, -Math.PI / 2, 1);
  // генератор белого шума у двери кабинета: разговор за дверью не разобрать
  lathe([[0, 0], [.075, 0], [.082, .012], [.082, .05], [.07, .072], [0, .078]], M.ceramic, 4.48, 0, 2.75, 28); cyl(.0835, .0835, .012, M.graphMetal, 4.48, .03, 2.75, 28);
  place('desk_lamp_arm_01', 4.05, .72, 1.05, -Math.PI * .25, .85, B, { desk_lamp_arm_01_light: G.lamp });
  pl(3.95, 1.35, 1.12, '#ffd9a8', 1.6, 3, 'cabinet', .2);
  pl(.4, 1.5, 2.0, '#ffc98a', 3, 4, 'cabinet', .35); pl(1.6, 2.6, 1.3, '#ffd9aa', 2.2, 5, 'cabinet', .35);

  /* ---------- кухня (П5) ---------- */
  // северная стена: мойка, плита с вытяжкой, рабочая поверхность; западная — холодильник; южная — тумба и шкаф-колонна
  boxE(9, 11.55, 0, .86, .02, .64, M.steel); boxE(8.98, 11.57, .86, .9, 0, .66, M.steel);
  boxE(9.3, 9.8, .8, .902, .12, .5, M.black); cyl(.012, .012, .3, M.chrome, 9.55, 1.05, .08, 8); { const sp = cyl(.01, .01, .16, M.chrome, 9.55, 1.2, .15, 8); sp.rotation.x = Math.PI / 2; }
  boxE(10.3, 10.95, .9, .91, .1, .6, M.black); [[10.45, .22], [10.8, .22], [10.45, .48], [10.8, .48]].forEach(([x, z]) => cyl(.08, .08, .003, M.graphMetal, x, .912, z, 20));
  boxE(10.25, 11.0, 2.0, 2.3, 0, .55, M.steel); boxE(10.4, 10.85, 2.3, H - .06, .05, .3, M.steel);
  boxE(9.0, 10.15, 1.55, 2.25, 0, .35, M.white); boxE(11.1, 11.55, 1.55, 2.25, 0, .35, M.white);
  for (let i = 0; i < 6; i++) lathe([[0, 0], [.1, 0], [.12, .015], [0, .016]], M.ceramic, 11.3, .9 + i * .017, .35, 20);
  addCollider(8.97, 11.57, 0, .66, 0, 1);
  boxE(9.0, 9.7, 0, 1.95, 1.55, 2.25, M.steel); boxE(9.66, 9.68, .9, 1.7, 1.6, 1.62, M.chrome); addCollider(8.97, 9.72, 1.55, 2.25, 0, 2);
  boxE(9.75, 10.2, 0, .86, 2.25, 2.92, M.steel); boxE(9.73, 10.22, .86, .9, 2.23, 2.94, M.steel);
  boxE(10.3, 11.15, 0, 2.1, 2.3, 2.92, M.white); boxE(10.45, 11.0, 1.0, 1.5, 2.29, 2.3, M.black);
  boxE(12.15, 12.85, 0, 2.2, 2.4, 2.92, plain('#cfcfcb', .4, { metalness: .3 })); addCollider(9.73, 11.15, 2.23, 2.94, 0, 2.1); addCollider(12.15, 12.85, 2.4, 2.92, 0, 2.2);
  pl(10, 3.05, 1.45, '#fff1dc', 4.5, 6, 'kitchen', 1); pl(12.1, 3.05, 1.45, '#fff1dc', 4.5, 6, 'kitchen', 1);

  /* ---------- санузлы (П6): гостевой (дверь из зоны входа) и служебный (дверь из кухни) ---------- */
  { // гостевой
    boxE(14.95, 15.16, 0, 1.1, 1.5, 2.92, M.white); boxE(14.93, 15.16, 1.1, 1.12, 1.5, 2.92, M.terr);
    const bowl = lathe([[0, 0], [.17, 0], [.19, .1], [.18, .3], [.15, .34], [0, .33]], M.ceramic, 14.72, .12, 2.55, 40); bowl.scale.set(1.25, 1, 1);
    rbox(.06, .14, .22, .02, M.chrome, 14.94, .92, 2.55);
    boxE(13.0, 13.62, .82, .86, 1.5, 2.08, M.sap); lathe([[0, .0], [.14, 0], [.16, .04], [.17, .11], [.155, .115], [.14, .05], [0, .04]], M.ceramic, 13.3, .86, 1.8, 40);
    cyl(.01, .01, .2, M.chrome, 13.3, .96, 1.57, 8);
    const mr = new THREE.Mesh(new THREE.CircleGeometry(.26, 32), M.mirrorWC); mr.position.set(13.3, 1.52, 1.486); B.add(mr); torus(.27, .015, M.brass, 13.3, 1.52, 1.484);
    boxE(13.7, 13.72, 1.0, 1.3, 1.48, 1.52, M.brass); boxE(13.67, 13.75, .85, 1.25, 1.49, 1.51, M.linen);
    addCollider(14.5, 15.16, 2.25, 2.85, 0, .45); addCollider(13.0, 13.62, 1.48, 2.08, 0, .9);
    pl(14.05, 3.05, 2.2, '#fff1dc', 3.2, 5, 'wc', 1); pl(13.3, 1.9, 1.75, '#ffe3bd', .8, 3, 'wc', 1);
  }
  { // служебный: дверь в западной стене, унитаз и раковина у северной
    const bowl = lathe([[0, 0], [.16, 0], [.18, .1], [.17, .3], [.14, .34], [0, .33]], M.ceramic, 14.75, .1, .32, 40); bowl.scale.set(1, 1, 1.25);
    boxE(14.55, 14.95, .1, 1.1, 0, .14, M.white);
    lathe([[0, .0], [.13, 0], [.15, .04], [.16, .1], [.145, .105], [.13, .05], [0, .04]], M.ceramic, 14.05, .8, .2, 40); boxE(13.9, 14.2, .55, .8, .02, .1, M.ceramic);
    const mr = new THREE.Mesh(new THREE.PlaneGeometry(.4, .55), M.mirrorWC); mr.position.set(14.05, 1.45, .004); B.add(mr);
    addCollider(14.55, 14.95, 0, .6, 0, .45);
    pl(14.05, 3.05, .7, '#fff1dc', 2.6, 4, 'wc', 1);
  }

  /* ---------- терраса (П7) ---------- */
  [1.4, 3.9, 6.4, 8.9, 11.2].forEach(x => { const z = 8.0; roundTable(x, z, .4, .75, M.terr); for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2; chair(x + Math.cos(a) * .66, z + Math.sin(a) * .66, x, z, { seat: M.cognac, frame: M.graphMetal, metal: true }); } });
  [[.4, 1.2], [3.2, 1.2], [6.0, 1.2], [8.8, 1.2], [11.4, 1.0]].forEach(([x, w]) => {
    boxE(x, x + w, 0, .6, 9.15, 9.55, M.pot); boxE(x + .03, x + w - .03, .55, .58, 9.18, 9.52, plain('#2a1f17', 1)); addCollider(x, x + w, 9.15, 9.55, 0, .9);
    const n = Math.round(w / .2);
    for (let k = 0; k < n; k++) { const mint = k % 3 === 1; tuft(x + (k + .5) * w / n + (rnd() - .5) * .04, .575, 9.35 + (rnd() - .5) * .1, mint ? .3 : .34, mint ? .3 : .62, mint ? M.mintCard : M.lavenderCard); }
  });
  const poleXs = [.15, 5, 10, 13.0]; poleXs.forEach(x => cyl(.035, .04, 2.6, M.blackMetal, x, 1.3, 9.5, 8));
  for (let i = 0; i < poleXs.length - 1; i++) {
    const a = poleXs[i], b = poleXs[i + 1]; const n = Math.round((b - a) / .45);
    const pts = []; for (let k = 0; k <= 24; k++) { const t = k / 24; pts.push(new THREE.Vector3(a + (b - a) * t, 2.58 - Math.sin(Math.PI * t) * .45, 9.5)); }
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, .004, 4), M.black, 0, 0, 0);
    for (let k = 1; k < n; k++) { const t = k / n; sph(.04, G.garland, a + (b - a) * t, 2.52 - Math.sin(Math.PI * t) * .45, 9.5, B, 8, 6); }
    pl((a + b) / 2, 2.2, 9.5, '#ffc070', 4, 6, 'garland');
  }
  [[2.6, 9.0], [10.1, 9.0]].forEach(([x, z]) => { cyl(.15, .18, .05, M.graphMetal, x, .025, z, 20); cyl(.03, .03, 2.1, M.graphMetal, x, 1.05, z, 8); cyl(.35, .08, .25, M.graphMetal, x, 2.2, z, 24); });
  place('wicker_basket_01', 11.55, 0, 6.92, .4, 1.3);
  pillow(.36, .1, .26, M.velvetOlive, 11.55, .19, 6.92, B, { r: .04, puff: .4 }); pillow(.34, .08, .24, M.linen, 11.55, .26, 6.94, B, { r: .035, puff: .4 });
  { const g = place('standing_chalkboard_01', 13.4, 0, 8.9, -.5, .8);
    if (g) { const a = plane(.64, .9, pic(T.menuBoard, '#4a3a30'), 0, .9, .196, 0, 0, g); a.rotation.x = -.245; }
    else { const g2 = new THREE.Group(); g2.position.set(13.4, 0, 8.9); g2.rotation.y = -.5; B.add(g2); const a = plane(.5, .75, pic(T.menuBoard, '#4a3a30'), 0, .42, .08, 0, 0, g2); a.rotation.x = -.18; boxE(-.27, .27, 0, .8, -.02, .0, M.darkWood, g2).rotation.x = .18; } }
  {
    const r = new THREE.Mesh(new THREE.BoxGeometry(1.4, .06, 2.4), M.deck); r.position.set(14.35, -.24, 10.7); r.rotation.x = Math.atan2(.45, 2.4); r.receiveShadow = true; B.add(r);
    [13.62, 15.08].forEach(x => { boxE(x - .02, x + .02, .0, .9, 9.6, 9.64, M.blackMetal); const h = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, 2.45, 8), M.blackMetal); h.rotation.x = Math.PI / 2 - Math.atan2(.45, 2.4); h.position.set(x, .6, 10.7); B.add(h); });
  }
  plant(14.78, 7.08, 1.45); plant(14.85, 8.85, 1.3);

  /* ---------- источники света (координаты для запекания и запасного режима) ---------- */
  pl(2.95, 2.6, 4.1, '#ffd8a0', 2.5, 6, 'quiet');
  pl(5.5, 1.5, 3.82, '#ffc98a', 3, 4, 'lounge');
  pl(6.9, 2.3, .6, '#ffe0b5', 5, 5, 'bar');
  pl(12.5, 3.1, 4.6, '#ffe2bd', 4, 6, 'entry', .3); pl(10.8, 3.1, 4.8, '#ffe2bd', 3, 6, 'entry', .3);
  pl(13.9, 3.1, 5.6, '#ffe2bd', 2.5, 5, 'entry', .3); pl(10.6, 3.1, 3.9, '#ffe2bd', 2.5, 5, 'entry', .3);
  pl(5.9, 3.1, 4.7, '#ffe2bd', 2.5, 5, 'lounge', .2); pl(9.55, 3.1, 6.05, '#ffe2bd', 2.5, 5, 'lounge', .2);
  pl(4.5, 1.5, 6.2, '#ffc98a', 3, 4, 'quiet');
  const parkLights = parkLamps.map(([x, z]) => ({ pos: W(x, 3.1, z), color: '#ffcf8f', eve: 7, day: 7 * .08, dist: 9, tag: 'park' }));

  const scaleGroup = mkGroup('scale'); scaleGroup.visible = false;
  return { B, P, groups, doors, lights, parkLights, scaleGroup, roofGroup, quietCafe, quietTrain, curtainOpen, curtainClosed, glassGroup };
}
