// THE PALACE RUN (the user, 2026-11-28; NEON_CORNER.PALACE, src/track.js): a void under a red sunset, spiral platforms to jump from one to the next, red and cyan neon borders, rock islands with palms, and at the end the Arab palace
// on its floating island. The road itself is not drawn (Renderer3D: road.cut, voidCut); the platforms and everything else are props. Numbers (colours, sizes) are all at the top.
window.ENV3D = window.ENV3D || {};
(function () {
  if (!ENV3D.neon || typeof NEON_CORNER === 'undefined' || !NEON_CORNER.PALACE) return;
  const PA = NEON_CORNER.PALACE, LL = 12.2, mod = (a, n) => ((a % n) + n) % n, N = Math.round((PA.L + PA.island) / 12);
  const K = { stone: '#7a6a8c', stoneD: '#4a3a5c', spiral: '#c050ff', spiral2: '#ffffff', spiral3: '#ff4ad8', red: '#ff3a10', cyan: '#35e6ff', rock: '#2a1840', rock2: '#3a2258', palm: '#1b0f2a', gold: '#ffd27a', dome: '#6a3ad0', wall: '#e8a860', glow: '#ff9a30' };
  const hr = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
  // THE USER'S MATERIAL AS IS: the spiral platform's picture laid flat on each disc, the picture of the run as a huge backdrop at the end (the palace, the rocks, the sky), the blueprint as a panel by the start pad
  const texMat = (src, opts) => { const m = new THREE.MeshBasicMaterial(Object.assign({ color: 0x8890c0, side: THREE.DoubleSide, fog: false }, opts || {})); if (src) new THREE.TextureLoader().load(src, t => { t.colorSpace = THREE.SRGBColorSpace; m.map = t; m.color.set(0xffffff); m.needsUpdate = true; }); return m; };
  let mDisc = null, mPic = null, mBp = null; const discMat = () => mDisc || (mDisc = texMat(window.PALACE_DISC)), picMat = () => mPic || (mPic = texMat(window.PALACE_PIC)), bpMat = () => mBp || (mBp = texMat(window.PALACE_BP));
  const disc = () => { const R = PA.D / 2, H = PA.H, p = [], NB = 18, ch = 2 * R * Math.tan(Math.PI / NB), tone = q => ['#7b7b86', '#8f8f9b', '#6c6c78', '#85858f'][q % 4];      // the user's SPIRALE ROSE asset, every detail but the size: two tiers of stone blocks (the lower tier staggered), the notched upper profile, a stepped glowing strip between the tiers, a glowing line along the foot, the lit rim ring, the underside (a rim, an inner ring, radial ribs), the top picture laid flat
    p.push(Kit.cyl(R - 0.12, R - 0.12, H * 0.9, 0, 0, 0, '#2c2c36', { seg: 48 }));                                                                                      // (the core)
    for (let q = 0; q < NB; q++) { const a = q / NB * Math.PI * 2, b = a + Math.PI / NB, ux = R * Math.sin(a), uz = R * Math.cos(a);
      p.push(Kit.box(ch * 0.97, H * (q % 2 ? 0.40 : 0.46), 0.55, (R - 0.18) * Math.sin(a), H * 0.52, (R - 0.18) * Math.cos(a), tone(q), { ry: a }));                    // upper tier: blocks of two heights (the notched profile)
      p.push(Kit.box(ch * 0.97, H * 0.38, 0.55, (R - 0.18) * Math.sin(b), H * 0.1, (R - 0.18) * Math.cos(b), tone(q + 2), { ry: b }));                                // lower tier, staggered by half a block
      p.push(Kit.box(ch * 0.9, 0.07, 0.12, (R - 0.02) * Math.sin(a), H * 0.5 + (q % 4 < 2 ? 0 : 0.1), (R - 0.02) * Math.cos(a), '#b050ff', { ry: a, glow: true }));      // the stepped glowing strip between the tiers
      p.push(Kit.box(ch * 0.9, 0.06, 0.12, (R - 0.02) * Math.sin(b), 0.08 + (q % 3 === 0 ? 0.08 : 0), (R - 0.02) * Math.cos(b), '#e060ff', { ry: b, glow: true })); }  // the glowing line along the foot
    p.push(Kit.cyl(R + 0.03, R + 0.03, 0.05, 0, -0.02, 0, '#a040ff', { seg: 48, glow: true }));                                                                          // the lit rim ring at the bottom
    p.push(Kit.cyl(R * 0.97, R * 0.97, 0.04, 0, -0.06, 0, '#4a4a56', { seg: 48 }), Kit.cyl(R * 0.36, R * 0.36, 0.05, 0, -0.1, 0, '#15151c', { seg: 32 }), Kit.cyl(R * 0.5, R * 0.5, 0.03, 0, -0.07, 0, '#5a5a68', { seg: 32 }));      // the underside
    for (let q = 0; q < 8; q++) { const a = q / 8 * Math.PI * 2; p.push(Kit.box(0.18, 0.05, R * 0.62, R * 0.62 * Math.sin(a), -0.09, R * 0.62 * Math.cos(a), '#3a3a46', { ry: a })); }
    return { merged: Kit.merge(p), sprite: new THREE.CircleGeometry(PA.D / 2 - 0.2, 48).rotateX(-Math.PI / 2).translate(0, H + 0.02, 0), material: discMat }; };
  const border = () => { const p = [], hw = PA.W / 2; for (const s of [-1, 1]) p.push(Kit.box(1.4, 1.2, LL + 0.05, s * hw, 0, 0, K.rock2), Kit.box(0.5, 0.18, LL + 0.05, s * (hw - 0.45), 1.2, 0, K.red, { glow: true }), Kit.box(0.4, 0.16, LL + 0.05, s * (hw - 0.4), 0.7, 0, K.cyan, { glow: true }));
    return Kit.merge(p); };
  const isle = (k) => () => { const p = [], s = k % 2 ? 1 : -1; p.push(Kit.cyl(14 + hr(k, 1) * 8, 7, 18 + hr(k, 2) * 14, 0, -20, 0, K.rock, { seg: 8 }), Kit.cyl(16 + hr(k, 3) * 6, 14, 1.2, 0, -2, 0, K.rock2, { seg: 8 }), Kit.cyl(5, 1, 28, 0, -30, 0, '#6a1aff', { seg: 6, glow: true }));
    for (let q = 0; q < 3; q++) { const a = q * 2.1 + k, x = 6 * Math.sin(a), z = 6 * Math.cos(a); p.push(Kit.cyl(0.25, 0.4, 7, x, -0.8, z, K.palm, { seg: 5 })); for (let l = 0; l < 5; l++) { const b = l * 1.26; p.push(Kit.box(0.4, 0.15, 4.5, x + Math.sin(b) * 2, 6.2, z + Math.cos(b) * 2, K.palm, { ry: b, rx: 0.35 })); } }
    return Kit.merge(p); };
  const palace = () => { const p = [], W = 60;
    p.push(Kit.cyl(46, 30, 12, 0, -14, 0, K.rock, { seg: 10 }), Kit.cyl(46, 46, 1.4, 0, -2, 0, K.rock2, { seg: 10 }), Kit.cyl(8, 2, 60, 12, -74, 0, '#6a1aff', { seg: 6, glow: true }));       // the floating island and its glowing waterfall
    p.push(Kit.box(W, 14, 18, 0, -0.6, -6, K.wall), Kit.box(W + 1, 1.2, 19, 0, 13, -6, K.gold, { glow: true }), Kit.box(22, 24, 14, 0, -0.6, -6, K.wall), Kit.box(23, 1, 15, 0, 22, -6, K.gold, { glow: true }), Kit.box(7, 12, 0.6, 0, -0.6, 1.3, K.glow, { glow: true }), Kit.box(9, 1.2, 0.8, 0, 11.4, 1.3, K.gold, { glow: true }));
    p.push(Kit.ico(10, 0, 31, -6, K.dome, { detail: 1 }), Kit.cyl(0.4, 0.8, 9, 0, 40, -6, K.gold, { seg: 6, glow: true }));
    for (const s of [-1, 1]) for (const [x, h] of [[16, 28], [26, 22], [38, 17]]) { p.push(Kit.cyl(1.6, 2.0, h, s * x, -0.6, -6, K.wall, { seg: 10 }), Kit.cone(2.4, 5, s * x, h - 0.6, -6, K.dome, { seg: 10 }), Kit.ico(0.7, s * x, h + 5.4, -6, K.gold, { glow: true })); for (const y of [6, 12]) p.push(Kit.box(0.8, 1.6, 0.4, s * x, y, -4.2, K.glow, { glow: true })); }
    for (let q = 0; q < 9; q++) p.push(Kit.box(1.2, 4, 0.4, -24 + q * 6, 6, 3.2, q % 2 ? K.glow : K.gold, { glow: true }));
    return Kit.merge(p); };
  const back = () => { const W = PA.back.w, H = W * 9 / 16; return { merged: Kit.merge([Kit.box(0.2, 0.2, 0.2, 0, -90, 0, K.rock)]), sprite: new THREE.PlaneGeometry(W, H).translate(0, PA.back.y + H / 2, 0), material: picMat }; };
  const blue = () => { const W = PA.blueprint.w, H = W * 2 / 3; return { merged: Kit.merge([Kit.box(0.4, 6, 0.4, -W / 2 + 1, 0, 0, K.stoneD), Kit.box(0.4, 6, 0.4, W / 2 - 1, 0, 0, K.stoneD)]), sprite: new THREE.PlaneGeometry(W, H).translate(0, 5 + H / 2, 0), material: bpMat }; };
  const island = () => Kit.merge([Kit.cyl(32, 30, 1.4, 0, 0.1, 0, K.stone, { seg: 14 }), Kit.cyl(32.4, 32.4, 0.14, 0, 1.4, 0, K.stoneD, { seg: 14 }), Kit.cyl(30, 12, 26, 0, -26, 0, K.rock, { seg: 10 }), Kit.cyl(5, 1, 30, 8, -56, 0, '#6a1aff', { seg: 6, glow: true })]);
  const pad = (end) => () => { const p = [Kit.box(0.2, 0.2, 0.2, 0, -90, 0, K.rock)];      // (no slab: the start pad IS the tunnel's road lengthened, drawn by the road itself; only the end of the road is marked, so that the void is seen)
    if (end) { for (let q = 0; q < 7; q++) p.push(Kit.box(1, 0.12, 1.2, -3 + q, 0.04, -LL / 2 + 0.7, q % 2 ? '#101010' : '#ffd21a', { glow: q % 2 === 0 })); p.push(Kit.box(7.4, 0.16, 0.3, 0, 0.04, -LL / 2 + 0.15, K.red, { glow: true }));
      for (const x of [-3.6, 3.6]) p.push(Kit.box(0.3, 4.5, 0.3, x, 0, -LL / 2 + 0.3, K.red, { glow: true }), Kit.ico(0.5, x, 4.8, -LL / 2 + 0.3, '#ff6a3a', { glow: true })); }
    return Kit.merge(p); };
  const abyss = () => Kit.merge([Kit.box(240, 0.5, LL, 0, -46, 0, '#3a0f6a', { glow: true }), Kit.box(240, 0.3, LL, 0, -44, 0, '#14061c')]);
  const props = { pcPadEnd: pad(true), pcAbyss: abyss, pcIsland: island, pcBack: back, pcBlue: blue, pcPad: pad(false), pcDisc: disc, pcBorder: border, pcIsleA: isle(0), pcIsleB: isle(1), pcIsleC: isle(2), pcPalace: palace };
  ENV3D.palace = Object.assign({}, ENV3D.neon, {
    name: 'PALAIS ARABE', entrance: null, props: Object.assign({}, ENV3D.neon.props, ENV3D.archTunnel ? ENV3D.archTunnel.props : {}, props),
    sky: { top: '#2a0a14', mid: '#a02a1a', horizon: '#e0582a' }, sunDisc: { color: '#ffb070', size: 5 }, sunGlow: 0.6, sunPos: [0, 7], fog: { color: '#6a1a2a', near: 60, far: 420 }, hemi: { sky: '#ff9a70', ground: '#3a1060', intensity: 1.7 }, sun: { color: '#ffb080', intensity: 1.1, position: [0, 9, -6] }, groundFar: '#14061c',
    road: ENV3D.archTunnel ? ENV3D.archTunnel.road : Object.assign({}, ENV3D.neon.road, { asphalt: ['#0a0414', '#08030f'] }),      // (the arch tunnel's road: the start pad is that road lengthened)
    layout(i) { const g = typeof window !== 'undefined' && window.__wf, w = g && g.world, P = w && w.pieceAt(i * 120 + 60), kk = P && P.id === 'palaceRun' ? Math.round((i * 120 - P.z0) / 120) : -1; if (kk < 0) return [];
      const out = []; if (kk < N - 2) out.push({ prop: 'pcBorder', x: 0, dist: 6, solo: true });
      if (kk * 12 < PA.pad && ENV3D.archTunnel) out.push({ prop: (kk * 12 + 12 >= PA.pad ? 'ucArchEnd' : 'ucArch') + mod(kk, 3), x: 0, dist: 6, solo: true, dy: -0.15 });      // (the arch tunnel goes on over the start pad, up to the void)
      if (kk * 12 < PA.pad && kk * 12 + 12 >= PA.pad) out.push({ prop: 'pcPadEnd', x: 0, dist: 6, solo: true, dy: -0.15 });
      if (kk < N) out.push({ prop: 'pcAbyss', x: 0, dist: 6, solo: true, dy: 0 });
      for (const d of PA.discs()) if (Math.floor(d.z / 120) === kk) out.push({ prop: 'pcDisc', x: d.x * 2.2 / 0.62, dist: (d.z % 120) / 10, solo: true, dy: -0.15 });
      if (kk % 5 === 2 && kk < N - 8) for (const s of [-1, 1]) out.push({ prop: 'pcIsle' + 'ABC'[mod(kk + (s > 0 ? 1 : 0), 3)], x: s * (60 + hr(kk, s) * 40), dist: 6, solo: true, dy: -6 });
      if (kk === Math.round((PA.L + 30) / 12)) out.push({ prop: 'pcIsland', x: 0, dist: 6, solo: true, dy: -0.15 });
      if (kk === PA.back.slot) out.push({ prop: 'pcBack', x: 0, dist: 6, solo: true, dy: 0 });
      if (kk === 1) out.push({ prop: 'pcBlue', x: PA.blueprint.x, dist: 6, solo: true, dy: 0 });
      return out; },
  });
})();
