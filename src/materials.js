// Материалы сцены.
// userData.worldUV = [ширина, высота] тайла в метрах: оптимизатор проецирует текстуру по мировым координатам,
//   поэтому шпон, плитка и ткани везде одного масштаба (а не растянуты на каждую грань).
// userData.albedoLin — средний цвет (линейный) для запекания света в Blender.
// userData.glow — светящиеся материалы (день/вечер), userData.noBake — без запечённого света (стекло, лампы).
import * as THREE from 'three';

// Стекло: лёгкий зеленовато-серый оттенок, отражения окружения и эффект Френеля —
// при взгляде прямо стекло прозрачное, под углом почти зеркальное (так его и видно в жизни).
function glassMat() {
  const m = new THREE.MeshPhysicalMaterial({ color: '#9aaeab', roughness: .03, metalness: 0, transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 2.4, specularIntensity: 1 });
  Object.assign(m.userData, { noBake: true, glass: true });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      float glassFres = pow( 1.0 - saturate( abs( dot( geometryNormal, geometryViewDir ) ) ), 3.0 );
      diffuseColor.a = mix( diffuseColor.a, 0.66, glassFres );
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'bemol-glass';
  return m;
}

// листва из карточек с альфа-текстурой: без затемнения обратной стороны, в запекании не отбрасывает тень
function foliage(map, tint, ud = {}, albedo = '#4a6236') {
  const m = new THREE.MeshStandardMaterial({ map, color: tint, alphaTest: .42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .85 });
  const c = new THREE.Color(albedo), t = new THREE.Color(tint);
  Object.assign(m.userData, { noOcclude: true, albedoLin: [c.r * t.r, c.g * t.g, c.b * t.b], ...ud });
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replaceAll('normal *= faceDirection;', '')); };
  m.customProgramCacheKey = () => 'bemol-foliage';
  return m;
}

export function makeMaterials(T) {
  const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
  const std = (o, ud) => { const m = new THREE.MeshStandardMaterial(o); if (ud) Object.assign(m.userData, ud); return m; };
  const phys = (o, ud) => { const m = new THREE.MeshPhysicalMaterial(o); if (ud) Object.assign(m.userData, ud); return m; };
  const TILE = { sapele_veneer: [1, 1], beige_wall_001: [2.4, 2.4], poly_wool_herringbone: [.45, .45], rough_linen: [.4, .4], velour_velvet: [.42, .42], leafy_grass: [3, 3], long_white_tiles: [1.27, 1.27], herringbone_parquet: [2.6, 2.6] };
  // фото-материал: текстура × оттенок; средний цвет для запекания = средний цвет текстуры × оттенок
  const photo = (id, tint, o = {}, ud = {}, make = std) => {
    const meta = T.meta(id), c = lin(tint), mean = meta ? meta.mean : [.5, .5, .5];
    return make({ map: T.pbr(id), color: tint, ...o }, { worldUV: TILE[id] || (meta ? meta.size : [1, 1]), albedoLin: mean.map((v, i) => v * c[i]), ...ud });
  };
  const proc = (t, tint, tile, albedo, o = {}, ud = {}) => std({ map: t, color: tint, ...o }, { worldUV: tile, albedoLin: lin(albedo).map((v, i) => v * lin(tint)[i] / Math.max(1e-3, lin('#ffffff')[i])), ...ud });

  const sap = photo('sapele_veneer', '#93604c', { roughness: .4 });
  const M = {
    terr: proc(T.terrazzo, '#ffffff', [1.2, 1.2], '#d2c4ab', { roughness: .38 }),
    park: photo('herringbone_parquet', '#a07c62', { roughness: .5 }),
    carpet: photo('poly_wool_herringbone', '#5a4d44', { roughness: 1 }),
    darkTile: photo('large_grey_tiles', '#5c5a55', { roughness: .55 }),
    graphite: photo('beige_wall_001', '#4f4b47', { roughness: .85 }),
    sap, sapPanel: sap, sapPanelV: sap,
    sapDark: photo('sapele_veneer', '#7a5a4a', { roughness: .45 }),
    sage: photo('beige_wall_001', '#859481', { roughness: .9 }),
    milk: photo('rough_linen', '#f3ecdf', { roughness: .95 }),
    white: photo('beige_wall_001', '#f2efe9', { roughness: .85 }),
    larchOut: photo('japanese_cedar_planks', '#f0d8bc', { roughness: .75 }, { lm: .5 }),
    ceiling: photo('dark_wooden_planks', '#a08876', { roughness: .8, side: THREE.DoubleSide }, { lm: .6 }),
    roofTop: photo('beige_wall_001', '#615c56', { roughness: .95 }, { lm: .3 }),
    fascia: photo('japanese_cedar_planks', '#f0d8bc', { roughness: .7 }, { lm: .5 }),
    olive: photo('long_white_tiles', '#5f7051', { roughness: .18 }, { uvRot: 1 }),
    quartz: proc(T.quartz, '#ffffff', [.9, .9], '#e6dfd3', { roughness: .22 }),
    cognac: photo('velour_velvet', '#93582f', { roughness: .85, sheen: 1, sheenColor: new THREE.Color('#d69a68'), sheenRoughness: .45 }, {}, phys),
    caramel: photo('velour_velvet', '#b47a47', { roughness: .85, sheen: 1, sheenColor: new THREE.Color('#ebb985'), sheenRoughness: .45 }, {}, phys),
    velvetOlive: photo('velour_velvet', '#58684a', { roughness: .85, sheen: 1, sheenColor: new THREE.Color('#9fb184'), side: THREE.DoubleSide }, {}, phys),
    linen: photo('rough_linen', '#e9dfcd', { roughness: .95 }),
    linenOlive: photo('rough_linen', '#6f7c5f', { roughness: .95 }),
    black: std({ color: '#141110', roughness: .5 }),
    blackMetal: std({ color: '#1c1a18', roughness: .4, metalness: .6 }),
    graphMetal: std({ color: '#3b3c3d', roughness: .5, metalness: .5 }),
    brass: std({ color: '#c39a52', roughness: .28, metalness: 1 }),
    steel: std({ color: '#c3c5c7', roughness: .32, metalness: .9 }),
    chrome: std({ color: '#e6e8ea', roughness: .08, metalness: 1 }),
    mirror: std({ color: '#ffffff', roughness: .02, metalness: 1 }, { noBake: true }),
    mirrorWC: std({ color: '#ffffff', roughness: .02, metalness: 1 }, { noBake: true, room: 'wc' }),
    ceramic: std({ color: '#f5f4f0', roughness: .12 }),
    darkWood: photo('sapele_veneer', '#4e3328', { roughness: .5 }),
    amberGlass: phys({ color: '#C47A2C', roughness: .1, transparent: true, opacity: .75, emissive: '#5a2a00', emissiveIntensity: .2 }),
    glass: glassMat(),
    ribGlass: std({ map: T.ribbed, transparent: true, opacity: .82, roughness: .4 }, { albedoLin: lin('#dde3dd') }),
    frame: std({ color: '#2a2420', roughness: .5, metalness: .3 }),
    verde: proc(T.verde, '#ffffff', [.9, .9], '#2b4336', { roughness: .15 }),
    rugLounge: std({ map: T.rugRings('#EDE4D3', '#17130F'), roughness: 1 }, { albedoLin: lin('#b5ab9b') }),
    rugQuiet: std({ map: T.rugRings('#6f7a61', '#4e5944'), roughness: 1 }, { albedoLin: lin('#66705a') }),
    rugCab: photo('poly_wool_herringbone', '#4a5841', { roughness: 1 }),
    leaf: std({ color: '#3f5b33', roughness: .8 }),
    leaf2: std({ color: '#56743f', roughness: .8 }),
    lavender: std({ color: '#8a7fb0', roughness: .8 }),
    pot: photo('beige_wall_001', '#3a3532', { roughness: .8 }),
    grass: photo('leafy_grass', '#ffffff', { roughness: 1 }),
    pave: photo('rectangular_paving', '#d8d2c8', { roughness: .9 }),
    deck: photo('wood_floor_deck', '#d9c4ad', { roughness: .72 }),
    plinth: photo('beige_wall_001', '#6b665e', { roughness: .9 }, { lm: .35 }),
    rattan: std({ map: T.rattan, roughness: .9 }, { albedoLin: lin('#b07a3d') }),
    red: std({ color: '#A3302A', roughness: .6 }),
    amber: std({ color: '#C47A2C', roughness: .6 }),
    cream: std({ color: '#EDE4D3', roughness: .7 }),
    trunk: std({ color: '#4a3a2c', roughness: 1 }),
    tree1: foliage(T.leaves, '#8fb066'), tree2: foliage(T.leaves, '#b9bc63'), tree3: foliage(T.leaves, '#e0974a'),
    lavenderCard: foliage(T.lavender, '#ffffff', { lm: .5 }, '#6c6876'), mintCard: foliage(T.mint, '#ffffff', { lm: .5 }, '#3f5a30'),
    letters: std({ map: T.letters, transparent: true, metalness: .8, roughness: .3 }, { noBake: true, noOcclude: true }),
    screen: std({ color: '#f2efe8', emissive: '#ffffff', emissiveIntensity: .05 }),
    record: std({ map: T.record, roughness: .35 }, { albedoLin: lin('#1c1715') }),
  };
  const picCache = new Map();
  const pic = (t, albedo = '#8a7a66') => { if (!picCache.has(t)) picCache.set(t, std({ map: t, roughness: .6 }, { albedoLin: lin(albedo) })); return picCache.get(t); };
  const plain = (color, roughness = 1, extra, ud) => std({ color, roughness, ...extra }, ud);

  // светящиеся материалы: интенсивность днём и вечером
  const glow = (color, day = .15, eve = 2.2) => std({ color, emissive: color, emissiveIntensity: day, roughness: .5 }, { glow: { day, eve }, noBake: true });
  const G = {
    opal: glow('#FBE7BF', .25, 2.4),
    bulb: glow('#ffd59a', .3, 4),
    garland: glow('#ffc979', .1, 3.2),
    candle: glow('#ffb35c', .4, 3),
    lamp: glow('#ffe1b0', .2, 2.5),
    wc: glow('#7fd07f', .6, 2),
    panel: glow('#fff4e2', 1.6, 1.8),     // светильники в помещениях без окон: горят и днём
    downlight: glow('#ffe9c8', .5, 2.4),
    pleat: std({ map: T.pleat, emissive: '#ffdca8', emissiveMap: T.pleat, emissiveIntensity: .1, roughness: .9, side: THREE.DoubleSide }, { glow: { day: .1, eve: 1.1 }, noBake: true, albedoLin: lin('#eadbc0') }),
    lightbox: std({ map: T.lightbox, emissive: '#ffffff', emissiveMap: T.lightbox, emissiveIntensity: .25 }, { glow: { day: .25, eve: 1.3 }, noBake: true, albedoLin: lin('#e8dcc8') }),
    busy: std({ map: T.busy, emissive: '#ffffff', emissiveMap: T.busy, emissiveIntensity: .3 }, { glow: { day: .4, eve: 1.4 }, noBake: true, albedoLin: lin('#6b3a28') }),
  };
  return { M, G, pic, plain };
}
