// Свет. Две сцены:
//  • parkScene — парк (трава, деревья, фонари): обычный свет солнца и неба, тень считается один раз;
//  • buildingScene — павильон: при наличии запечённых карт света — БЕЗ источников вообще
//    (свет, тени и отражённый свет уже в текстуре, день и вечер плавно смешиваются в шейдере);
//    без карт — запасной режим с солнцем, небом и 6 лампами.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { W } from './builders.js';

const C = (h) => new THREE.Color(h);
const lerpC = (a, b, t, out = new THREE.Color()) => out.copy(a).lerp(b, t);
const DAY = { bg: C('#cfdbe3'), hemiSky: C('#dfe9f2'), hemi: 1.1, sun: 2.6, sunC: C('#fff1dc'), exp: 1.0 };
const EVE = { bg: C('#121826'), hemiSky: C('#6f7fa8'), hemi: .12, sun: .12, sunC: C('#8ea0d0'), exp: 1.25 };

export function createLighting({ renderer, buildingScene, parkScene, model, batches, glowMats, bake, quality }) {
  const U = { lmMix: { value: 0 }, lmScale: { value: new THREE.Vector2(1, 1) }, lightMap2: { value: null } };
  const fog = new THREE.Fog(DAY.bg.clone(), 45, 130);
  parkScene.fog = fog; buildingScene.fog = fog; parkScene.background = DAY.bg.clone();

  // ---- парк: небо + солнце + 4 фонаря ----
  const mkSun = (scene, shadowSize, box) => {
    const s = new THREE.DirectionalLight(DAY.sunC, DAY.sun); s.position.set(-14, 22, 16); s.castShadow = true;
    s.shadow.mapSize.set(shadowSize, shadowSize); Object.assign(s.shadow.camera, box); s.shadow.camera.updateProjectionMatrix();
    s.shadow.bias = -.0004; s.shadow.normalBias = .03; scene.add(s, s.target); return s;
  };
  const parkHemi = new THREE.HemisphereLight(DAY.hemiSky, '#5b5040', DAY.hemi); parkScene.add(parkHemi);
  const parkSun = mkSun(parkScene, quality.mobile ? 1024 : 2048, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 90 });
  const parkLamps = model.parkLights.map(l => { const p = new THREE.PointLight(l.color, 0, l.dist, 2); p.position.copy(l.pos); parkScene.add(p); return { p, l }; });
  { // невидимый «силуэт» павильона: отбрасывает тень на траву
    const m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(15.86, 3.88, 8.2), m); proxy.position.copy(W(7.58, 1.94, 3.75)); proxy.castShadow = true; parkScene.add(proxy);
  }

  // ---- здание ----
  const hasBake = !!(bake && bake.ok);
  let bldHemi = null, bldSun = null, bldLamps = []; const bakedMats = [];
  if (hasBake) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    buildingScene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture; pmrem.dispose();
    U.lmScale.value.set(bake.dayScale, bake.eveScale);
    U.lightMap2.value = bake.eveTex;
    const clones = new Map();
    const patch = (src) => {
      if (clones.has(src)) return clones.get(src);
      const m = src.clone(); m.name = src.name + '+lm';
      m.lightMap = bake.dayTex; m.lightMapIntensity = 1; m.envMapIntensity = .35;
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, U);
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <lightmap_pars_fragment>', '#include <lightmap_pars_fragment>\nuniform sampler2D lightMap2; uniform float lmMix; uniform vec2 lmScale;')
          .replace('#include <lights_fragment_maps>', LIGHTS_FRAGMENT_MAPS);
      };
      m.customProgramCacheKey = () => 'bemol-lm2';
      clones.set(src, m); return m;
    };
    batches.forEach(b => { if (b.baked) { b.mesh.material = patch(b.mesh.material); b.mesh.castShadow = false; b.mesh.receiveShadow = false; } });
    // незапекаемые предметы здания (стекло, лампы) освещаются окружением
    batches.forEach(b => { if (!b.baked && b.root !== model.P) { b.mesh.castShadow = false; b.mesh.receiveShadow = false; } });
    bakedMats.push(...clones.values());
  } else {
    bldHemi = new THREE.HemisphereLight(DAY.hemiSky, '#5b5040', DAY.hemi); buildingScene.add(bldHemi);
    bldSun = mkSun(buildingScene, quality.mobile ? 1024 : 2048, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 80 });
    // по одной лампе на зону вместо 21
    const pick = ['bar', 'quiet', 'lounge', 'cabinet', 'entry', 'garland', 'kitchen', 'wc'];
    pick.forEach(tag => {
      const ls = model.lights.filter(l => l.tag === tag); if (!ls.length) return;
      const pos = ls.reduce((a, l) => a.add(l.pos), new THREE.Vector3()).multiplyScalar(1 / ls.length);
      const eve = ls.reduce((a, l) => a + l.eve, 0) * .55, dist = Math.max(...ls.map(l => l.dist)) + 2;
      const p = new THREE.PointLight(ls[0].color, 0, dist, 2); p.position.copy(pos); buildingScene.add(p); bldLamps.push({ p, eve, day: ls.reduce((a, l) => a + l.day, 0) * .55 });
    });
  }

  // тени статичны — считаем один раз и по запросу
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;

  // ---- настоящие отражения: панорама зала (окружение для металла и стекла) и отдельные — для зеркал ----
  const pmremGen = new THREE.PMREMGenerator(renderer);
  const cubeRT = new THREE.WebGLCubeRenderTarget(quality.mobile ? 96 : 160);
  const cubeCam = new THREE.CubeCamera(.05, 60, cubeRT);
  let envRT = null, outRT = null; const mirrorRT = {};
  const glassMats = new Set();
  function capture(pos, hide = [], withPark = false) {
    hide.forEach(o => o.visible = false);
    cubeCam.position.copy(pos);
    const bg = buildingScene.background;
    if (withPark) { // парк + здание поверх (как в основном кадре): для стекла, на которое смотрят снаружи
      cubeCam.update(renderer, parkScene);
      const ac = renderer.autoClear; renderer.autoClear = false; buildingScene.background = null;
      cubeCam.update(renderer, buildingScene); renderer.autoClear = ac;
    } else { buildingScene.background = parkScene.background; cubeCam.update(renderer, buildingScene); }
    buildingScene.background = bg; hide.forEach(o => o.visible = true);
    return pmremGen.fromCubemap(cubeRT.texture);
  }
  function captureReflections() {
    if (!hasBake) return;
    const mirrors = []; buildingScene.traverse(o => { if (o.isMesh && /^mirror/.test(o.material.name)) mirrors.push(o); });
    const old = envRT; envRT = capture(W(7.6, 1.5, 4.6), mirrors); buildingScene.environment = envRT.texture; old?.dispose();
    const glassObjs = []; glassMats.clear();
    buildingScene.traverse(o => { if (o.isMesh && o.material.userData.glass) { glassObjs.push(o); glassMats.add(o.material); } });
    const oldOut = outRT; outRT = capture(W(7.6, 1.6, 11.5), [...mirrors, ...glassObjs], true); oldOut?.dispose();
    glassSide = null;
    for (const [name, at] of [['mirror', W(14.6, 1.55, 3.9)], ['mirrorWC', W(13.9, 1.5, 2.2)]]) {
      const ms = mirrors.filter(o => o.material.name === name); if (!ms.length) continue;
      const o2 = mirrorRT[name]; mirrorRT[name] = capture(at, mirrors);
      ms.forEach(o => { o.material.envMap = mirrorRT[name].texture; o.material.envMapIntensity = 1; o.material.needsUpdate = true; }); o2?.dispose();
    }
  }

  // стекло отражает то, что за спиной у зрителя: снаружи — парк и небо, внутри — зал
  let glassSide = null;
  function glassFor(cam) {
    if (!hasBake || !outRT) return;
    const x = cam.position.x + 7.58, z = cam.position.z + 3.25;
    const inside = x > -.05 && x < 15.2 && z > -.05 && z < 6.5 && cam.position.y < 3.6;
    if (inside === glassSide) return; glassSide = inside;
    glassMats.forEach(m => { m.envMap = inside ? null : outRT.texture; m.envMapIntensity = inside ? 2.4 : 1.4; });
  }

  let t = 0;
  function setTime(v) {
    t = Math.min(1, Math.max(0, v));
    const bg = lerpC(DAY.bg, EVE.bg, t);
    parkScene.background.copy(bg); fog.color.copy(bg);
    const k = (a, b) => a + (b - a) * t;
    for (const h of [parkHemi, bldHemi]) if (h) { h.intensity = k(DAY.hemi, EVE.hemi); lerpC(DAY.hemiSky, EVE.hemiSky, t, h.color); }
    for (const s of [parkSun, bldSun]) if (s) { s.intensity = k(DAY.sun, EVE.sun); lerpC(DAY.sunC, EVE.sunC, t, s.color); }
    parkLamps.forEach(({ p, l }) => p.intensity = k(l.day, l.eve));
    bldLamps.forEach(({ p, eve, day }) => p.intensity = k(day, eve));
    glowMats.forEach(m => m.emissiveIntensity = k(m.userData.glow.day, m.userData.glow.eve));
    U.lmMix.value = t;
    bakedMats.forEach(m => { const e = m.metalness > .5 ? 1 : .35; m.envMapIntensity = k(e, e * .25); });
    renderer.toneMappingExposure = k(DAY.exp, EVE.exp);
  }
  setTime(0);
  return { setTime, get time() { return t; }, hasBake, uniforms: U, captureReflections, glassFor };
}

// lights_fragment_maps из three r160, лайтмапа = смесь дневной и вечерней
const LIGHTS_FRAGMENT_MAPS = /* glsl */`
#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		vec3 lmA = texture2D( lightMap, vLightMapUv ).rgb * lmScale.x;
		vec3 lmB = texture2D( lightMap2, vLightMapUv ).rgb * lmScale.y;
		lmB = mix( vec3( dot( lmB, vec3( .2126, .7152, .0722 ) ) ), lmB, .78 ); // вечером чуть спокойнее по цвету
		irradiance += mix( lmA, lmB, lmMix ) * lightMapIntensity;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV )
		iblIrradiance += getIBLIrradiance( geometryNormal );
	#endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		radiance += getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif
`;
