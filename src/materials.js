// Материалы сцены. userData.albedo — средний цвет текстуры для запекания света в Blender
// (там важен только цвет отражённого света), userData.glow — светящиеся материалы (день/вечер),
// userData.noBake — материал не получает запечённый свет (стекло, лампы, металлические буквы).
import * as THREE from 'three';

export function makeMaterials(T) {
  const std = (o, ud) => { const m = new THREE.MeshStandardMaterial(o); if (ud) Object.assign(m.userData, ud); return m; };
  const phys = (o, ud) => { const m = new THREE.MeshPhysicalMaterial(o); if (ud) Object.assign(m.userData, ud); return m; };
  const M = {
    terr: std({ map: T.terrazzo(4, 4), roughness: .55 }, { albedo: '#c8b79d' }),
    terrTile: std({ map: T.terrazzo(1, 1), roughness: .5 }, { albedo: '#c8b79d' }),
    park: std({ map: T.parquet(3, 3), roughness: .6 }, { albedo: '#4b3122' }),
    carpet: std({ color: '#3a302b', roughness: 1 }),
    darkTile: std({ color: '#2b2b28', roughness: .8 }),
    graphite: std({ color: '#3a3836', roughness: .85 }),
    sapPanel: std({ map: T.sapele(3, 1.4), roughness: .55 }, { albedo: '#43201a' }),
    sapPanelV: std({ map: T.sapele(1, 1.4), roughness: .55 }, { albedo: '#43201a' }),
    sap: std({ map: T.sapele(1, 1, false), roughness: .5 }, { albedo: '#48221a' }),
    sage: std({ color: '#6E7A68', roughness: .9 }),
    milk: std({ color: '#EDE4D3', roughness: .85 }),
    white: std({ color: '#e9e6df', roughness: .6 }),
    larchOut: std({ map: T.slats(6, 1), roughness: .75 }, { albedo: '#a97f5a' }),
    larchOutV: std({ map: T.slats(3, 1), roughness: .75 }, { albedo: '#a97f5a' }),
    ceiling: std({ map: T.slats(20, 1, false), roughness: .8, side: THREE.DoubleSide }, { albedo: '#2c1c12' }),
    roofTop: std({ color: '#5d5852', roughness: .9 }),
    fascia: std({ map: T.slats(30, 1), roughness: .7 }, { albedo: '#a97f5a' }),
    olive: std({ map: T.oliveTiles(14, 1), roughness: .25 }, { albedo: '#3f4b36' }),
    oliveV: std({ map: T.oliveTiles(6, 1), roughness: .25 }, { albedo: '#3f4b36' }),
    quartz: std({ color: '#e4ded2', roughness: .25 }),
    cognac: phys({ color: '#7A4A2A', roughness: .8, sheen: 1, sheenColor: new THREE.Color('#c88a5a'), sheenRoughness: .5 }),
    caramel: phys({ color: '#A0683F', roughness: .8, sheen: 1, sheenColor: new THREE.Color('#e3a873'), sheenRoughness: .5 }),
    velvetOlive: phys({ map: T.curtain, color: '#ffffff', roughness: .85, sheen: 1, sheenColor: new THREE.Color('#7f9a6a'), side: THREE.DoubleSide }, { albedo: '#3b4732' }),
    black: std({ color: '#141110', roughness: .5 }),
    blackMetal: std({ color: '#1c1a18', roughness: .4, metalness: .6 }),
    graphMetal: std({ color: '#3b3c3d', roughness: .5, metalness: .5 }),
    brass: std({ color: '#b98d45', roughness: .3, metalness: 1 }),
    steel: std({ color: '#b7b9bb', roughness: .3, metalness: .9 }),
    darkWood: std({ color: '#3b2418', roughness: .6 }),
    amberGlass: phys({ color: '#C47A2C', roughness: .1, transparent: true, opacity: .75, emissive: '#5a2a00', emissiveIntensity: .2 }),
    glass: phys({ color: '#c7dade', roughness: .05, transparent: true, opacity: .14, depthWrite: false, side: THREE.DoubleSide }, { noBake: true, glass: true }),
    ribGlass: std({ map: T.ribbed, transparent: true, opacity: .82, roughness: .4 }, { albedo: '#dde3dd' }),
    frame: std({ color: '#2a2420', roughness: .5, metalness: .3 }),
    verde: std({ map: T.verde, roughness: .2 }, { albedo: '#2b4336' }),
    rugLounge: std({ map: T.rugRings('#EDE4D3', '#17130F'), roughness: 1 }, { albedo: '#b5ab9b' }),
    rugQuiet: std({ map: T.rugRings('#6f7a61', '#4e5944'), roughness: 1 }, { albedo: '#66705a' }),
    rugCab: std({ color: '#3E4A35', roughness: 1 }),
    leaf: std({ color: '#3f5b33', roughness: .8 }),
    leaf2: std({ color: '#56743f', roughness: .8 }),
    pot: std({ color: '#2c2622', roughness: .7 }),
    grass: std({ map: T.grass, roughness: 1 }, { albedo: '#4f673b' }),
    pave: std({ map: T.pave(30, 2), roughness: .9 }, { albedo: '#999389' }),
    deck: std({ map: T.deck(1, 12), roughness: .8 }, { albedo: '#9e7853' }),
    plinth: std({ color: '#5a554e', roughness: .9 }),
    rattan: std({ map: T.rattan, roughness: .9 }, { albedo: '#b07a3d' }),
    red: std({ color: '#A3302A', roughness: .6 }),
    amber: std({ color: '#C47A2C', roughness: .6 }),
    cream: std({ color: '#EDE4D3', roughness: .7 }),
    trunk: std({ color: '#4a3a2c', roughness: 1 }),
    tree1: std({ color: '#3b5a30', roughness: .9 }),
    tree2: std({ color: '#6b7a32', roughness: .9 }),
    tree3: std({ color: '#a3622a', roughness: .9 }),
    letters: std({ map: T.letters, transparent: true, metalness: .8, roughness: .3 }, { noBake: true, noOcclude: true }),
    screen: std({ color: '#f2efe8', emissive: '#ffffff', emissiveIntensity: .05 }),
  };
  const picCache = new Map();
  const pic = (t, albedo = '#8a7a66') => { if (!picCache.has(t)) picCache.set(t, std({ map: t, roughness: .6 }, { albedo })); return picCache.get(t); };
  const plain = (color, roughness = 1, extra) => std({ color, roughness, ...extra });

  // светящиеся материалы: интенсивность днём и вечером
  const glow = (color, day = .15, eve = 2.2) => std({ color, emissive: color, emissiveIntensity: day, roughness: .5 }, { glow: { day, eve }, noBake: true });
  const G = {
    opal: glow('#FBE7BF', .25, 2.4),
    bulb: glow('#ffd59a', .3, 4),
    garland: glow('#ffc979', .1, 3.2),
    candle: glow('#ffb35c', .4, 3),
    lamp: glow('#ffe1b0', .2, 2.5),
    wc: glow('#7fd07f', .6, 2),
    pleat: std({ map: T.pleat, emissive: '#ffdca8', emissiveMap: T.pleat, emissiveIntensity: .1, roughness: .9, side: THREE.DoubleSide }, { glow: { day: .1, eve: 1.1 }, noBake: true, albedo: '#eadbc0' }),
    lightbox: std({ map: T.lightbox, emissive: '#ffffff', emissiveMap: T.lightbox, emissiveIntensity: .25 }, { glow: { day: .25, eve: 1.3 }, noBake: true, albedo: '#e8dcc8' }),
    busy: std({ map: T.busy, emissive: '#ffffff', emissiveMap: T.busy, emissiveIntensity: .3 }, { glow: { day: .4, eve: 1.4 }, noBake: true, albedo: '#6b3a28' }),
  };
  return { M, G, pic, plain };
}
