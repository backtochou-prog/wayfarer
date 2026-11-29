// THE SHIP TUNNEL (the user, 2026-11-29: the exit B of the metro station leads to a tunnel "presque comme la distance du tunnel sortie S1", in the style of the kart circuit's SHIP HALL under Saturn - the glass
// tunnel of hexagon panels between heavy black ribs with violet neon edges, dark side walls with neon lines, a pink mesh floor with a blue walkway; src3d/kart3d.js buildHall - "utiliser la meme et allonger la").
// Everything that may change is NEON_CORNER.SHIP (src/track.js): the size (A half-width, B height), the length (the segment), the colours.
window.ENV3D = window.ENV3D || {};
(function () {
  if (!ENV3D.neon || typeof NEON_CORNER === 'undefined' || !NEON_CORNER.SHIP) return;
  const SH = NEON_CORNER.SHIP, A = SH.A, B = SH.B, LL = 12.2, NSEG = 32, ell = (t, a, b) => [a * Math.cos(t), b * Math.sin(t)], mod = (a, n) => ((a % n) + n) % n;
  const K = { rib: '#0c0c14', neon: '#b040ff', cyan: '#35f0ff', wall: '#07070d' };
  const tex = (w, h, f, rx, ry) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; f(cv.getContext('2d'), w, h); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; return t; };
  let mHex = null, mFloor = null;
  const hexMat = () => mHex || (mHex = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, map: tex(128, 512, (x, w, h) => { x.fillStyle = '#0a3a8a'; x.fillRect(0, 0, w, h); const r = 22, dx = r * 1.5, dy = r * Math.sqrt(3);
    for (let i = -1; i < 6; i++) for (let j = -1; j < 12; j++) { const cx = i * dx, cy = j * dy + (i % 2 ? dy / 2 : 0); x.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; x.lineTo(cx + (r - 2) * Math.cos(a), cy + (r - 2) * Math.sin(a)); } x.closePath(); const l = 45 + 20 * Math.abs(Math.sin(i * 3.1 + j * 1.7)); x.fillStyle = 'hsl(' + (198 + 14 * Math.sin(i + j * 2)) + ',95%,' + l + '%)'; x.fill(); } }, 1, 1) }));
  const floorMat = () => mFloor || (mFloor = new THREE.MeshBasicMaterial({ map: tex(512, 128, (x, w, h) => { x.fillStyle = '#12040c'; x.fillRect(0, 0, w, h); x.fillStyle = '#e0206a'; for (let j = 0; j < 8; j++) for (let i = 0; i < 40; i++) { x.save(); x.translate(i * 12.8 + (j % 2) * 6 + 3, j * 16 + 8); x.rotate(-0.5); x.fillRect(-5, -1.4, 10, 2.8); x.restore(); }
    const c0 = w / 2 - w * 4 / (2 * A), c1 = w / 2 + w * 4 / (2 * A); x.fillStyle = '#0a1a3a'; x.fillRect(c0, 0, c1 - c0, h); x.fillStyle = '#2a6aff'; for (let j = 0; j < 16; j++) for (let i = 0; i < 6; i++) x.fillRect(c0 + 4 + i * (c1 - c0 - 8) / 6, j * 8 + 3, 8, 2); x.fillStyle = '#35f0ff'; x.fillRect(c0 - 3, 0, 4, h); x.fillRect(c1 - 1, 0, 4, h); }, 1, 1) }));
  const main = (k) => () => { const p = [], quads = [];
    for (let q = 0; q < NSEG; q++) { const t0 = Math.PI * q / NSEG, t1 = Math.PI * (q + 1) / NSEG, [x0, y0] = ell(t0, A, B), [x1, y1] = ell(t1, A, B); quads.push([[x0, y0, LL / 2], [x1, y1, LL / 2], [x1, y1, -LL / 2], [x0, y0, -LL / 2]]); }
    const heavy = k % 5 === 0;                                                                                                                                         // the ribs: heavy black arches with a violet neon edge inside, every slot, heavier every 5th
    for (let q = 0; q < NSEG; q++) { const t0 = Math.PI * q / NSEG, t1 = Math.PI * (q + 1) / NSEG, [x0, y0] = ell(t0, A - 0.5, B - 0.5), [x1, y1] = ell(t1, A - 0.5, B - 0.5), len = Math.hypot(x1 - x0, y1 - y0) * 1.06, rz = Math.atan2(y1 - y0, x1 - x0), xm = (x0 + x1) / 2, ym = (y0 + y1) / 2, [nx, ny] = ell((t0 + t1) / 2, A - 1.5, B - 1.5);
      p.push(Kit.box(len, heavy ? 1.6 : 0.9, heavy ? 1.4 : 0.8, xm, ym, -LL / 2 + 0.4, K.rib, { rz }), Kit.box(len * 0.98, 0.18, 0.2, nx, ny, -LL / 2 + 0.4, K.neon, { glow: true, rz })); }
    for (const a of [0.55, 1.1, 1.6, 2.04, 2.59]) { const [bx, by] = ell(a, A - 0.6, B - 0.6); p.push(Kit.box(1.2, 1.2, LL, bx, by, 0, K.rib)); }                        // the long beams between the glass panels
    for (const s of [-1, 1]) { p.push(Kit.box(1.0, 9, LL, s * (A - 0.5), 0, 0, K.wall)); for (const [yy, c] of [[3.5, K.neon], [7.5, K.cyan]]) p.push(Kit.box(0.25, 0.25, LL, s * (A - 1.2), yy, 0, c, { glow: true })); p.push(Kit.box(0.4, 0.3, LL, s * 4.2, 0, 0, K.cyan, { glow: true })); }    // the dark lower walls with their two neon lines, the walkway's cyan edges
    return { merged: Kit.merge(p), sprite: NeonAvenue.merge(quads.map(q => NeonAvenue.plain(...q))), material: hexMat }; };
  const floor = () => ({ merged: Kit.merge([Kit.box(0.1, 0.1, 0.1, 0, -60, 0, K.rib)]), sprite: new THREE.PlaneGeometry(2 * A, LL).rotateX(-Math.PI / 2).translate(0, 0.04, 0), material: floorMat });
  const props = { shFloor: floor }; for (let k = 0; k < 5; k++) props['shMain' + k] = main(k);
  const road = Object.assign({}, ENV3D.neon.road, { mark: '#ffffff', edge: '#35f0ff', asphalt: ['#0a1a3a', '#08142e'] });
  ENV3D.shipTunnel = Object.assign({}, ENV3D.neon, { indoor: true,
    name: 'TUNNEL DU VAISSEAU', entrance: null, props: Object.assign({}, ENV3D.neon.props, props), road,
    sky: { top: '#05060f', mid: '#0a0a24', horizon: '#14143a' }, sunDisc: { color: '#05060f', size: 1 }, sunGlow: 0, fog: { color: '#070820', near: 40, far: 260 }, hemi: { sky: '#8aa0ff', ground: '#301860', intensity: 2.0 }, sun: { color: '#bfd0ff', intensity: 1.0, position: [0, 9, 4] }, groundFar: '#05050f',
    layout(i) { const g = typeof window !== 'undefined' && window.__wf, w = g && g.world, P = w && w.pieceAt(i * 120 + 60), kk = P && P.id === 'shipTunnel' ? Math.round((i * 120 - P.z0) / 120) : -1; if (kk < 0) return [];
      return [{ prop: 'shMain' + mod(kk, 5), x: 0, dist: 6, solo: true, dy: -0.15 }, { prop: 'shFloor', x: 0, dist: 6, solo: true, dy: -0.15 }]; },
  });
})();
