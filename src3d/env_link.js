// THE METRO LINK TUNNEL (the user, 2026-11-28, a picture and its blueprint "TUNNEL SOUTERRAIN - Style: Futuriste Premium", 18 m x 8 m: chrome walls with big concentric circle arches, white LED ceiling with rings,
// yellow/black safety barriers, wet black road): the tunnel from the station's exit S1 to the arch tunnel. "Une ligne de metro, le joueur court a cote: un rail et une piste reservee a droite". It is 18 m wide, then
// the last LINK.widen slots it grows vaster and vaster and ends in two openings facing each other: the RIGHT one is the arch tunnel (to the Palace), the LEFT one lets the rail go on into its own tunnel.
// Everything that may change is in NEON_CORNER.LINK (src/track.js).
window.ENV3D = window.ENV3D || {};
(function () {
  if (!ENV3D.neon || typeof NEON_CORNER === 'undefined' || !NEON_CORNER.LINK) return;
  const LK = NEON_CORNER.LINK, LL = 12.2, N = LK.slots, WN = LK.widen, e = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  const C = { chrome: '#8a93aa', chromeD: '#4a5168', dark: '#0a0d18', floor: '#1a1036', white: '#eaf6ff', blue: '#58a8ff', yel: '#ffd21a', black: '#101010', rail: '#9aa4b8', conc: '#6c7388' };
  const geo = idx => { const wk = idx / WN; return { xl: -17 - LK.extraL * e(wk), xr: 9 + LK.extraR * e(wk), H: 8 + LK.extraH * e(wk), rail: w => -LK.railX - (LK.railEnd - LK.railX) * e(w) }; };
  const slot = (idx, end) => () => { const g = geo(idx), p = [], { xl, xr, H } = g, xm = (xl + xr) / 2, Wd = xr - xl;
    p.push(Kit.box(Wd + 2, 0.1, LL, xm, -0.12, 0, C.floor), Kit.box(Wd + 2, 0.6, LL, xm, H, 0, C.dark));                                                       // the wet black floor and the ceiling
    if (!end) for (let z = -4.5; z < 6; z += 6) p.push(Kit.box(1.6, 0.1, 3.2, xm, H - 0.08, z, C.white, { glow: true }), Kit.box(0.4, 0.08, 3.2, xm, H - 0.14, z, C.blue, { glow: true }));   // the white LED panels down the ceiling's axis
    if (idx === 0) for (const [r, col] of [[Math.min(Wd * 0.3, 9), C.white], [Math.min(Wd * 0.3, 9) - 1.0, C.dark], [Math.min(Wd * 0.3, 9) - 1.5, C.blue]]) p.push(Kit.cyl(r, r, 0.08, xm, H - 0.1, 0, col, { seg: 36, glow: col !== C.dark }));   // the ceiling's big rings
    for (const [x, s] of [[xl, 1], [xr, -1]]) { p.push(Kit.box(1.4, H, LL, x - s * 0.7, 0, 0, C.chromeD), Kit.box(0.3, H - 1.4, LL * 0.9, x + s * 0.02, 1.0, 0, C.chrome));          // the chrome wall
      const cy = Math.min(H * 0.5, 4.2); for (const [r, col, th] of [[3.6, C.chrome, 0.35], [3.1, C.white, 0.2], [2.5, C.dark, 0.25], [2.1, C.blue, 0.2], [1.5, C.white, 0.25], [0.7, C.white, 0.3]]) p.push(Kit.cyl(r, r, th, x + s * 0.3, cy, 0, col, { seg: 32, rz: Math.PI / 2, glow: col !== C.chrome && col !== C.dark }));   // the big concentric circle arch, on the wall
      for (let q = 0; q < 6; q++) p.push(Kit.box(0.5, 0.18, 1.0, x + s * 0.5, 0.55, -LL / 2 + 1 + q * 2, q % 2 ? C.black : C.yel, { glow: q % 2 === 0 }));   // the yellow / black safety barrier along the foot
      p.push(Kit.box(0.5, 0.12, LL, x + s * 0.6, 0.0, 0, C.yel, { glow: true })); }
    const z0 = -LL / 2 + 0.2;                                                                                                                                       // the arch frame (octagonal, chrome with lit edges) at the slot's far end
    for (const [x, s] of [[xl + 0.3, 1], [xr - 0.3, -1]]) p.push(Kit.box(0.7, H - 1.6, 0.8, x, 0, z0, C.chrome), Kit.box(0.14, H - 1.6, 0.9, x + s * 0.3, 0, z0, C.white, { glow: true }), Kit.box(2.6, 0.7, 0.8, x + s * 1.2, H - 1.4, z0, C.chrome, { rz: s * 0.7 }));
    p.push(Kit.box(Wd - 3.5, 0.7, 0.8, xm, H - 0.9, z0, C.chrome), Kit.box(Wd - 3.5, 0.14, 0.9, xm, H - 1.3, z0, C.white, { glow: true }));
    // THE RAIL (left of the reserved track) and the barrier between them: it bends towards the left opening over the widening
    const rx0 = g.rail((idx - 0.5) / WN), rx1 = g.rail((idx + 0.5) / WN), rxm = (rx0 + rx1) / 2, ry = Math.atan2(rx0 - rx1, LL), cs = Math.cos(ry), sn = Math.sin(ry);
    p.push(Kit.box(4.4, 0.16, LL + 0.4, rxm, -0.06, 0, '#1a1e2c', { ry }));
    for (const s of [-1, 1]) p.push(Kit.box(0.14, 0.22, LL + 0.3, rxm + s * 0.72 * cs, 0.08, s * 0.72 * sn, C.rail, { ry }));
    for (let q = 0; q < 10; q++) { const z = -LL / 2 + 0.6 + q * 1.2; p.push(Kit.box(2.4, 0.08, 0.3, rxm - (z) * (rx1 - rx0) / (-LL) * 0 + (rx0 - (z + LL / 2) * (rx0 - rx1) / LL) - rxm + rxm, 0.0, z, '#2a2f40', { ry })); }
    for (let q = 0; q < 6; q++) p.push(Kit.box(0.6, 0.5, 1.0, -LK.barrierX, 0.25, -LL / 2 + 1 + q * 2, q % 2 ? C.black : C.yel, { glow: q % 2 === 0 }));                                   // the barrier between the rail and the player's track
    p.push(Kit.box(0.14, 0.12, LL, -LK.barrierX + 0.5, 0.5, 0, C.yel, { glow: true }));
    for (const s of [-1, 1]) p.push(Kit.box(1.5, 0.35, LL, s * 6.0, 0, 0, '#8a4bd0'), Kit.box(0.12, 0.05, LL, s * 5.28, 0.35, 0, '#ff3df0', { glow: true }), Kit.box(0.14, 0.06, LL, s * 5.0, 0.0, 0, '#35e6ff', { glow: true }));      // (both pavements, as in the arch tunnel)
    for (let q = 0; q < 6; q++) { const h = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); }; p.push(Kit.box(0.07, 0.02, 2.2 + h(idx * 7 + q, 30) * 2.5, (h(idx + q, 1) - 0.5) * 8, -0.015, (h(idx, q + 9) - 0.5) * 10, '#35e6ff', { glow: true, ry: (h(q, idx + 20) - 0.5) * 2.2 })); }      // (the cracks of the arch tunnel's floor, lit)      // (the arch tunnel's own track: purple pavement and lit kerbs along the player's road)
    if (end) { const frame = (x0, x1, y1, col) => { p.push(Kit.box(x1 - x0, 0.3, 0.9, (x0 + x1) / 2, y1, -LL / 2 + 0.1, col, { glow: true })); for (const x of [x0, x1]) p.push(Kit.box(0.3, y1, 0.9, x, 0, -LL / 2 + 0.1, col, { glow: true })); };
      const lw = LK.leftPortal, wallZ = -LL / 2 + 0.4;                                                                                                                 // the end wall: solid except the two openings
      p.push(Kit.box(lw[0] - xl, H, 0.7, (xl + lw[0]) / 2, 0, wallZ, C.chromeD), Kit.box(-9.3 - lw[1], H, 0.7, (lw[1] - 9.3) / 2, 0, wallZ, C.chromeD), Kit.box(xr - 9.3, H, 0.7, (9.3 + xr) / 2, 0, wallZ, C.chromeD), Kit.box(lw[1] - lw[0], H - 6.5, 0.7, (lw[0] + lw[1]) / 2, 6.5, wallZ, C.chromeD));
      for (let x = -9.3; x < 9.3; x += 0.2) { const xc = x + 0.1, ey = 8.3 * Math.sqrt(Math.max(0, 1 - (xc / 9.3) * (xc / 9.3))); p.push(Kit.box(0.22, H - ey, 0.7, xc, ey, wallZ, C.chromeD)); }      // (the grey end wall stretches down to the arch: its opening is the arch's own half-ellipse, no frame)
      frame(lw[0], lw[1], 6.5, '#ff9a30'); p.push(Kit.box(lw[1] - lw[0] - 0.6, 6.4, 0.2, (lw[0] + lw[1]) / 2, 0, wallZ - 0.3, '#02030a')); }                // (left: the rail's own tunnel, dark; right: the arch tunnel's mouth, magenta)
    return Kit.merge(p); };
  const props = {}; for (let i = 0; i <= WN; i++) { props['mlSlot' + i] = slot(i, false); props['mlEnd' + i] = slot(i, true); }
  ENV3D.metroLink = Object.assign({}, ENV3D.neon, {
    indoor: true,
    name: 'TUNNEL DE METRO', entrance: null, props: Object.assign({}, ENV3D.neon.props, props), road: ENV3D.archTunnel ? ENV3D.archTunnel.road : Object.assign({}, ENV3D.neon.road, { mark: '#ffffff', edge: '#35e6ff', asphalt: ['#1b1236', '#150e2c'] }),      // (the arch tunnel's road, so that the track is the same all along)
    sky: { top: '#05060f', mid: '#0a1020', horizon: '#18284a' }, sunDisc: { color: '#0a1020', size: 1 }, sunGlow: 0, fog: { color: '#0a0e1c', near: 40, far: 240 }, hemi: { sky: '#bfd4ff', ground: '#303a60', intensity: 2.1 }, sun: { color: '#dbe8ff', intensity: 1.2, position: [0, 9, 4] }, groundFar: '#080a14',
    layout(i) { const g = typeof window !== 'undefined' && window.__wf, w = g && g.world, P = w && w.pieceAt(i * 120 + 60), kk = P && P.id === 'metroLink' ? Math.round((i * 120 - P.z0) / 120) : -1; if (kk < 0) return [];
      const idx = Math.max(0, Math.min(WN, kk - (N - WN) + 1)), last = kk === N - 1; return [{ prop: (last ? 'mlEnd' : 'mlSlot') + idx, x: 0, dist: 6, solo: true, dy: -0.15 }]; },
  });
})();
