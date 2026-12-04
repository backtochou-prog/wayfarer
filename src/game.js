// Game state, input and main loop.
// Speed starts forgiving and climbs ~1.6 u/s per second to a cap (about 75 s to reach it).
const BASE_SPEED = 220, MAX_SPEED = 340, ACCEL = 1.6, STEER = 2.7;
// on-canvas buttons (canvas pixels); the renderer draws them, the game hit-tests them
// THE KART QUICK MENU (a see-through panel before the start: the two cameras and VR)
const KMENU = [{ id: 'chase', label: '1 CAMERA', x: 100, y: 64, w: 120, h: 18 }, { id: 'saturn', label: '2 SATURNE', x: 100, y: 88, w: 120, h: 18 }, { id: 'vr', label: '3 VR', x: 100, y: 112, w: 120, h: 18 }];
const BTN = {
  title: { x: 110, y: 123, w: 100, h: 16, label: 'START', art: 'startImg' },   // art: the name of a renderer image to draw as the button face (the 3D front end sets it; without it the button is plain amber)
  pause: { x: 110, y: 88, w: 100, h: 16, label: 'RESUME' },
  over:  { x: 100, y: 114, w: 120, h: 16, label: 'RUN AGAIN' },
  char:  { x: 216, y: 123, w: 96, h: 16, label: 'CHARACTER' },   // the 3D front end's character button on the title screen (strawberry / Zagla; the C key too)
  sound: { x: 298, y: 158, w: 18, h: 16 },     // the sound on / off icon (menu, pause and game-over screens; only when the front end has a GameAudio, g.sfx)
};
// touch controls (canvas pixels): hold left/right to steer, tap jump/slide/pause; each finger is tracked separately
const TOUCH = [
  { id: 'left',  x: -15,  y: 137, w: 46, h: 42 },        // (pushed out to the screen edges, away from the centre, at the user's request; a little bigger than before, to match the 42 px ring picture they wear: 46 x 42 instead of 38 x 32)
  { id: 'right', x: 41,  y: 137, w: 46, h: 42 },
  { id: 'slide', x: 233, y: 137, w: 46, h: 42 },
  { id: 'jump',  x: 289, y: 137, w: 46, h: 42 },
  { id: 'pause', x: 145, y: 2,   w: 30, h: 18 },
  { id: 'cam', x: 132, y: 132, w: 56, h: 18 },          // the second camera on a vehicle (the rider's eyes), only while riding; V on a keyboard
  { id: 'scooter', x: 132, y: 154, w: 56, h: 20 },       // 'hop off' (only while riding the scooter); getting on is a tap on the indicator over a parked scooter
];
// THE MAGNETIC SCOOTER'S CONTROLLER (the user, 2026-11-17: "when the user takes this scooter, the control buttons change to this sophisticated controller"): while riding it, the four
// steering buttons move to the right of the screen as the controller's four keys (left, right, down, up) in a cross, beside the handlebar's LCD (MAG_PAD_ART, drawn at `lcd`)
// THE VEHICLE LAYOUT (the user, 2026-11-18): on a vehicle, left and right are apart at the bottom left, with the STUNT keys (spin, flip) just over them, and up / down on the right; on the
// magnetic scooter its handlebar LCD (MAG_PAD_ART) stands at the right edge, except in the rider's-eyes camera (the LCD is on the handlebar then): up / down take its place
const rideKeys = (ux) => [
  { id: 'left',  x: -15, y: 148, w: 30, h: 26, mag: true },      // (the user: the left group pushed to the left edge of the phone)
  { id: 'right', x: 18, y: 148, w: 30, h: 26, mag: true },
  { id: 'ollie', x: 1, y: 92, w: 30, h: 22, mag: true },
  { id: 'spin',  x: -15, y: 118, w: 30, h: 24, mag: true },
  { id: 'flip',  x: 18, y: 118, w: 30, h: 24, mag: true },
  { id: 'jump',  x: ux, y: 112, w: 30, h: 26, mag: true },
  { id: 'slide', x: ux, y: 146, w: 30, h: 26, mag: true },
  { id: 'pause', x: 145, y: 2,   w: 30, h: 18 },
  { id: 'cam', x: -15, y: 57, w: 32, h: 32, round: true },      // (the user, 2026-11-24: the camera and get-off buttons wear their own round pictures, RIDE_BTN_ART, and stand at the left, over the other keys)
  { id: 'scooter', x: 18, y: 57, w: 32, h: 32, round: true },
];
const TOUCH_MAG = rideKeys(230);
TOUCH_MAG.lcd = { x: 265, y: 108, w: 70, h: 59 };
const TOUCH_RIDE = rideKeys(296);
const TOUCH_OUT = 15;      // the smooth buttons may stand this many canvas pixels outside the screen canvas, on each side (the user wanted them nearer the edges of the phone): the touch layer and the pointer listeners cover that margin
const GRAV = 900, JUMP_V = 268, SLIDE_T = 0.55, P_HW = 0.12;   // P_HW: runner half-width (0.43 m in the 3D build)

class Game {
  // opts.world / opts.renderer let another front end (the 3D version) reuse this state machine, input and rules
  constructor(cv, opts = {}) {
    this.cv = cv;
    this.world = opts.world || new World(TRACK);
    this.r = opts.renderer || new Renderer(cv);
    this.keys = {}; this.held = {}; this.tleft = this.tright = false;
    this.touch = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches); // shows the on-screen controls
    this.time = 0; this.best = 0;
    try { this.best = +localStorage.getItem('wayfarer.best') || 0; } catch (e) {}
    this.pk = (this.r.supportsPerks && typeof Perks !== 'undefined') ? new Perks(this) : null;               // the 3D build's power-ups, shards and missions (Perks); the classic game has none
    this.world.extras = !!this.pk;
    this.portal = (this.r.supportsPortals && typeof Portal !== 'undefined') ? new Portal(this) : null;      // the passages between zones as a journey through a Stargate (3D build only; it draws and sounds, nothing else)
    this.rare = 0; try { this.rare = +localStorage.getItem('wf.rare') || 0; } catch (e) {}                           // the rare tokens of the race zone, kept between runs
    this.race = null; this.raceN = 0; this.rl = this.rr = false;
    this.state = 'title';
    this.loopOwner = 'window';                                                     // who drives the frames: 'window' (requestAnimationFrame) or 'xr' (the headset, src3d/xr3d.js)
    this.resetRun();
    addEventListener('keydown', e => this.onKey(e, true));
    addEventListener('keyup', e => this.onKey(e, false));
    const away = () => { this.keys = {}; this.releaseTouch(); if (this.state === 'play') this.state = 'pause'; };
    addEventListener('blur', away); const hide = () => { if (this.loopOwner !== 'xr') away(); }; addEventListener('pagehide', hide); document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); });      /* (not while a VR session owns the frames: entering VR may hide the page for a moment, and the headset has its own pause rules) */      // (a phone's tab switch or lock screen does not always blur the window)
    this.mouse = { x: -1, y: -1, down: false };
    this.look = { yaw: 0, pitch: 0, last: 0, drag: null };      /* FREE LOOK (the user: 'on peut tourner la caméra de vue du joueur en haut, en bas, à droite et à gauche, libre de regarder où il veut ?'): in the kart race, dragging the mouse or a finger over the view turns the camera on the spot (kart3d reads this.look: yaw about the camera's up, pitch about its side, around the chase pose); after 2.5 s without a drag it eases back; C or a double tap recentres at once; in VR the head does it */
    const at = e => { const r = cv.getBoundingClientRect(); this.mouse.x = (e.clientX - r.left) * VW / r.width; this.mouse.y = (e.clientY - r.top) * VH / r.height; };
    cv.addEventListener('pointermove', at);
    cv.addEventListener('pointerleave', () => { this.mouse.x = this.mouse.y = -1; this.mouse.down = false; });
    cv.addEventListener('contextmenu', e => e.preventDefault());
    const zone = () => this.touchSet().find(c => ((c.id !== 'scooter' && c.id !== 'cam' && c.id !== 'spin' && c.id !== 'flip' && c.id !== 'ollie') || this.riding) && this.mouse.x >= c.x && this.mouse.x <= c.x + c.w && this.mouse.y >= c.y && this.mouse.y <= c.y + c.h);
    const overHint = () => { const h = this.scooterHint, m = this.mouse; return !!h && !this.riding && Math.abs(m.x - h.x) <= 14 + Math.min(36, h.rx * 1.4) + 24 && m.y >= h.y - 80 && m.y <= h.y + h.ry * 1.6 + 36; };      // the ring under a parked scooter and the scooter above it, with a very generous touch area (it passes at running speed)
    addEventListener('pointerdown', e => {
      if (e.target !== cv && !((this.state === 'play' || this.state === 'race') && e.pointerType === 'touch')) return;      // (the touch buttons stand partly outside the screen canvas: in the race too, or the accelerator's outer edge did nothing)
      at(e); this.mouse.down = true;
      if (e.pointerType === 'touch') this.touch = true;
      const c = (this.state === 'play' || this.state === 'race') && this.touch && zone();
      if (!c && this.state === 'play' && overHint()) { this.mount(); return; }
      if (this.state === 'race' && this.race && this.race.intro > 0) { this.race.intro = 0; return; }
      if (this.state === 'race' && this.race && this.race.menu) { const b = KMENU.find(q => this.mouse.x >= q.x && this.mouse.x <= q.x + q.w && this.mouse.y >= q.y && this.mouse.y <= q.y + q.h); if (b) this.kartChoose(b.id); return; }
      if (!c && this.state === 'race' && this.race && this.race.honour && this.race.honour.ph === 'free' && this.mouse.y < 32) { this.honourExit = true; return; }      // (the honour lap: a tap on the top bar leaves)
      if (!c && this.state === 'race' && this.race && this.race.kart && this.mouse.y < 32) { this.kartCam = (this.kartCam || 0) ? 0 : 1; return; }      // a tap on the top of the screen (the progress bars) switches the kart camera                // a tap or click on the ring gets on the scooter (the touch buttons keep priority)
      if (!c && this.state === 'race' && this.race && this.race.kart && !this.race.menu && !(this.race.intro > 0) && this.mouse.y >= 32 && !(this.r && this.r.xr && this.r.xr.presenting)) { const L = this.look, now = performance.now(); if (now - (L.tap || 0) < 320) { L.yaw = L.pitch = 0; } L.tap = now; L.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; L.last = now; return; }
      if (c) { try { cv.setPointerCapture(e.pointerId); } catch (err) {} if (c.id === 'ollie') { this.grindP = { id: e.pointerId, x: e.clientX }; this.grindDir = 0; } this.hold(e.pointerId, c.id, true); if (this.state === 'race') this.laneQ = (this.laneQ || 0) + (c.id === 'right' ? 1 : c.id === 'left' ? -1 : 0); }
    });
    addEventListener('pointermove', e => { const L = this.look; if (L.drag && L.drag.id === e.pointerId) { const dx = e.clientX - L.drag.x, dy = e.clientY - L.drag.y; L.drag.x = e.clientX; L.drag.y = e.clientY; L.yaw = Math.max(-Math.PI, Math.min(Math.PI, L.yaw - dx * 0.006)); L.pitch = Math.max(-1.2, Math.min(1.2, L.pitch - dy * 0.0045)); L.last = performance.now(); } });
    addEventListener('pointermove', e => { const G = this.grindP; if (!G || G.id !== e.pointerId) return; const r = cv.getBoundingClientRect(), dx = (e.clientX - G.x) * VW / r.width; this.grindDir = dx < -5 ? -1 : dx > 5 ? 1 : 0; });      // THE GRIND: the HOP key held and dragged to the left or to the right (towards the low wall)
    addEventListener('pointermove', e => { // sliding a finger between left and right keeps steering
      if (this.held[e.pointerId] !== 'left' && this.held[e.pointerId] !== 'right') return;
      const c = zone(); this.hold(e.pointerId, c && (c.id === 'left' || c.id === 'right') ? c.id : null, false);
    });
    const lift = e => { delete this.held[e.pointerId]; this.syncTouch(); if (this.grindP && this.grindP.id === e.pointerId) { this.grindP = null; this.grindDir = 0; } if (this.look.drag && this.look.drag.id === e.pointerId) { this.look.drag = null; this.look.last = performance.now(); } };
    addEventListener('pointercancel', lift);
    addEventListener('pointerup', e => { // a click counts when released over the same button it started on
      lift(e);
      const was = this.mouse.down; this.mouse.down = false; at(e);
      if (was) this.pressAt(this.mouse.x, this.mouse.y);
    });
    addEventListener('resize', () => this.fit()); addEventListener('orientationchange', () => setTimeout(() => this.fit(), 200));
    this.fit();
    let last = performance.now(), probe = [], cap = 0;
    // PERFORMANCE: phones with a 120 Hz (or 144 Hz) screen, as most recent Xiaomi / Redmi are, call this loop twice as often as a 60 Hz phone, and the game drew a full frame every time: twice the work for
    // the same game. The loop measures the screen's rate over its first 40 frames and, on a screen faster than 100 Hz, draws at most about 60 frames a second (it skips the frames that come early). The game's
    // clock is the real time, so nothing runs faster or slower. ?fps=0 turns the cap off, ?fps=N sets it.
    const fq = typeof location !== 'undefined' && location.search.match(/[?&]fps=(\d+)/), fixed = fq ? +fq[1] : -1;
    this.frameCap = () => cap;
    const loop = now => {
      requestAnimationFrame(loop); // re-arm first so one bad frame can never freeze the game
      if (this.loopOwner !== 'window') { last = now; return; }                         // VR (src3d/xr3d.js) owns the frames while a session runs: this loop stays armed but idle, and resumes with no time jump
      if (fixed >= 0) cap = fixed ? 1000 / fixed - 1 : 0;
      else if (probe.length < 40) { probe.push(now); if (probe.length === 40) { const d = probe.slice(1).map((t, i) => t - probe[i]).sort((x, y) => x - y)[19]; cap = d < 10 ? 1000 / 60 - d / 2 : 0; } }
      if (cap && now - last < cap) return;                                            // too early on a fast screen: skip this one
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;   // never negative: the first frame's timestamp can precede the clock read at start-up, which used to send the game clock below zero (and hid the pickup sparkle, whose pool marks unused slots with t < 0)
      this.frame(dt);
    };
    requestAnimationFrame(loop);
  }

  // simulate in slices of at most 1/60 s so jump height and collisions don't depend on the frame rate
  advance(dt) {
    const n = Math.max(1, Math.ceil(dt * 60 - 1e-6));
    for (let i = 0; i < n; i++) this.update(dt / n);
  }

  draw() { this.r.draw(this); }
  frame(dt) { this.advance(dt); this.draw(dt); }                                  // one frame: the window loop and the VR loop (src3d/xr3d.js) both call this

  fit() {
    // whole-number scaling keeps pixels even; on screens too small for 2x (phones in portrait) use the exact fit instead
    const f = Math.min(innerWidth / VW, innerHeight / VH), s = f >= 2 ? Math.floor(f) : f;
    this.cv.style.width = VW * s + 'px'; this.cv.style.height = VH * s + 'px';
    this.fitTouch();
  }
  // the smooth touch layer (canvas #touch, see Renderer.touchLayer): the same place and size on the page as the screen canvas, one canvas pixel per device pixel up to 2 (a 2.75 phone at full density
  // made a canvas of 3 million pixels redrawn and composited on every frame) (pointer events go through it to the screen canvas)
  fitTouch() {
    const t = typeof document !== 'undefined' && document.getElementById('touch'); if (!t) return;
    const r = this.cv.getBoundingClientRect(), dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1)), m = r.width * TOUCH_OUT / VW, w = Math.max(1, Math.round((r.width + 2 * m) * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    t.style.left = (r.left - m) + 'px'; t.style.top = r.top + 'px'; t.style.width = (r.width + 2 * m) + 'px'; t.style.height = r.height + 'px'; if (t.width !== w) t.width = w; if (t.height !== h) t.height = h;
  }

  // The route order of a run: seed 0 is the canonical order (the first lap goes forest / market, then seeded laps), what automated browsers (navigator.webdriver) and ?seed=0 get so tests
  // are reproducible; any other seed varies the order of the destinations from the first fork on. A real player gets a fresh random seed every run, ?seed=N pins one.
  static runSeed() {
    const m = (typeof location !== 'undefined' && location.search.match(/[?&]seed=(\d+)/)) || null;
    if (m) return +m[1];
    if (typeof navigator !== 'undefined' && navigator.webdriver) return 0;
    return 1 + Math.floor(Math.random() * 1e6);
  }

  resetRun() {
    this.world.seed = Game.runSeed();
    this.world.reset();
    this.p = { x: 0, z: 0, vx: 0, jy: 0, vy: 0, slide: 0, speed: BASE_SPEED };
    const zm = typeof location !== 'undefined' && location.search.match(/[?&]zone=(\w+)/);                       // ?zone=vic starts the run just before that piece of the track (a segment id, or vic / utrecht / coast / neon / city as shortcuts): to test a zone without running to it
    if (zm) { const id = { race: 'neonRun', kart: 'neonRun', vic: 'vicA', utrecht: 'utrechtA', coast: 'coastSunset', neon: 'neonRun', city: 'cityRun', tram: 'tramRun', gare: 'gareMidi', terrace: 'terraceRun' }[zm[1]] || zm[1]; this.world.extend(id === 'terraceRun' ? 260000 : 120000); const Z = this.world.pieces.find(q => q.id === id || (q.type === 'fork' && (q.fork.left.route === id || q.fork.right.route === id)));      /* (a fork branch: the run starts before its junction) */ if (Z) { this.p.z = Math.max(0, Z.z0 - 250); this.world.extend(this.p.z + 3000); } }
    if (zm && zm[1] === 'station') { const P0 = this.world.pieces[0], N = this.world.cutAt(P0.z0 + 1200, NEON_CORNER.STATION.route('A10'), 'cityRun'); if (N) { this.p.z = Math.max(0, N.z0 - 250); this.world.extend(this.p.z + 3000); } }      // ?zone=station: the run opens just before the metro station
    if (zm && zm[1] === 'palace') { const P0 = this.world.pieces[0], N = this.world.cutAt(P0.z0 + 1200, [{ seg: 'palaceRun' }], 'cityRun'); if (N) { this.p.z = Math.max(0, N.z0 - 250); this.world.extend(this.p.z + 3000); } }      // ?zone=palace: the run opens just before the palace run
    if (zm && zm[1] === 'spiral') { const P0 = this.world.pieces[0], N = this.world.cutAt(P0.z0 + 1200, [{ seg: 'spiralTube' }], 'cityRun'); if (N) { this.p.z = Math.max(0, N.z0 - 250); this.world.extend(this.p.z + 3000); } }      // ?zone=spiral: the run opens just before the spiral tube
    if (zm && zm[1] === 'arch') { const P0 = this.world.pieces[0], N = this.world.cutAt(P0.z0 + 1200, [{ seg: 'archTunnel' }, { seg: 'palaceRun' }], 'cityRun'); if (N) { this.p.z = Math.max(0, N.z0 - 250); this.world.extend(this.p.z + 3000); } }      // ?zone=arch: the run opens just before the arch tunnel (to look at it)
    this.raceNow = !!(zm && (zm[1] === 'race' || zm[1] === 'kart')); this.kartNow = !!(zm && zm[1] === 'kart'); this.race = null;                                  // ?zone=race: the run opens straight in the race zone (to test it)
    this.coins = 0; if (this.pk) this.pk.reset(); if (this.portal) this.portal.reset(); this.camX = 0; this.camOff = 0; this.camRel = 0; this.camErr = 0; this.prevTgt = 0; this.killer = null;
    const ahead0 = this.world.playerBand(300, 0);                                    // the atmosphere starts as the road ahead looks (the run opens in the neon quarter), not eased in from the base look
    this.bgT = ahead0.t; this.bgTo = ahead0.t > 0 ? ahead0.to : this.world.baseBiome; this.canopy = 0; this.flash = 0; this.overT = 0; this.overDelay = 0.5;
    this.fx = []; this.dustT = 0; this.shake = 0; this.coinPulse = 0; this.jumpBuf = 0;
    this.scene = null; this.fadeIn = 0; this.ride = null; this.fadeOut = 0; this.distAdd = 0;                                                  // no cutscene running, no fade
    this.corner = null; this.detour = null; if (this.world) { this.world.extraLift = null; this.world.extraOff = null; this.world.noRoad = null; }                                             // the neon corner: no pivot running, not in the picture district (NEON_CORNER)
    this.onLane = false; this.trick = null; this.olliePop = null; this.ollieDone = false; this.combo = 0; this.stuntPts = 0; this.camFP = false; this.riding = false; this.vehicle = 'scooter'; this.grind = null; this.grindK = 0; this.grindY = 0; this.grindDir = 0; this.grindHint = 0; this._ldg = null;
    { const rm = typeof location !== 'undefined' && location.search.match(/[?&]ride=(scooter|bike)/); if (rm) { this.riding = true; this.vehicle = rm[1]; } }      // ?ride=scooter / ?ride=bike: the run starts on that vehicle (a link to try it)
    this._stLine = null; this.laneEase = 0; this.liftRoute = null; this.mallDeep = false; this.laneQ = 0; this.freeFly = false; this.voidT = 0; this.onDiscH = false; this.honourExit = false; this.kartCam = 0; this.kartBoard = false;
    this.scooterHint = null; this.surf = false;                // on foot, no indicator, not on the water
    this.carryC = 0; this.lane2 = 0; this.lean = 0; this.kick = null; this.sway = 0; this.prompt = null; this.banner = null;
    if (this.r.onReset) this.r.onReset(this);
  }

  nextCharacter() { this.r.nextCharacter(); if (this.sfx) this.sfx.play('click'); }                // strawberry <-> Zagla (3D front end only)

  activeButton() {
    if (this.state === 'title') return BTN.title;
    if (this.state === 'pause') return BTN.pause;
    if (this.state === 'over' && this.overT > this.overDelay) return BTN.over;
    return null;
  }
  // a click released at (x, y) in canvas pixels (320 x 180): the sound icon, the character button, or the screen's main button. The pointer handler calls it, and so does the VR controller ray
  // (src3d/xr_input.js); returns what it did ('sound', 'char', 'resume', 'start') or null
  pressAt(x, y) {
    this.mouse.x = x; this.mouse.y = y;
    if (this.sfx && this.state !== 'play' && this.state !== 'scene' && this.state !== 'race' && this.overButton(BTN.sound)) { this.sfx.toggle(); return 'sound'; }
    if (this.state === 'title' && this.r.nextCharacter && this.overButton(BTN.char)) { this.nextCharacter(); return 'char'; }
    const b = this.activeButton();
    if (b && this.overButton(b)) {
      if (this.state === 'pause') { this.state = 'play'; return 'resume'; }
      if (this.state === 'title' && this.touch) this.goFullscreen(); this.start(); return 'start';
    }
    return null;
  }
  overButton(b) { const m = this.mouse; return m.x >= b.x && m.x <= b.x + b.w && m.y >= b.y && m.y <= b.y + b.h; }

  start() { this.resetRun(); this.state = 'play'; this.emit('start'); }
  // the optional scooter: get on (the nearest parked scooter / station that has an indicator right now; it is taken) or off again, whenever the player wants. Drawing only: the rules are the same.
  mount() { const h = this.scooterHint; if (this.state !== 'play' || this.riding || this.surf || !h) return false; this.riding = true; this.vehicle = h.kind || 'scooter'; this.scooterHint = null; if (this.r.onScooter) this.r.onScooter(this, h); this.emit('mount'); if (this.touch && navigator.vibrate) navigator.vibrate(30); return true; }
  dismount() { if (this.state !== 'play' || !this.riding) return false; this.riding = false; this.emit('dismount'); return true; }
  emit(name, arg) { if (this.sfx) this.sfx.play(name, arg); if (this.onEmit) this.onEmit(name, arg); }       // a sound effect, if the front end has sound; onEmit: an optional listener (the VR controllers' haptics)

  // which road the player would take if the junction line were crossed now: an explicit left/right input given inside the
  // prompt window wins (lane steering outside the window never counts); with no input, the side the runner is on, else right
  preview() {
    const p = this.p;
    if (this.lean) return this.lean < 0 ? 'left' : 'right';
    if (p.x < -0.25) return 'left';
    return 'right';
  }
  score() { return Math.floor((this.p.z + (this.distAdd || 0)) / 10) + this.coins * 10 + (this.pk ? this.pk.bonus : 0) + (this.stuntPts || 0) * 10; }

  jump() { this.jumpBuf = 0.12; } // buffered: a press just before landing still jumps
  // down: fast-fall in the air; on the ground start a slide (a slide already under way is not restarted, so taps can't chain)
  slideKey() { const p = this.p; if (p.jy > 0) p.vy = -600; else if (p.slide <= 0) { p.slide = SLIDE_T; this.emit('slide'); } }

  // a finger went down on / moved onto a control; jump, slide and pause fire once, steering is held
  hold(pid, id, fresh) {
    if (id === null) delete this.held[pid]; else this.held[pid] = id;
    this.syncTouch();
    if (!fresh || this.state !== 'play') return;
    if (id === 'jump') this.jump(); else if (id === 'slide') this.slideKey(); else if (id === 'scooter') this.dismount(); else if (id === 'cam') this.camFP = !this.camFP; else if (id === 'spin' || id === 'flip' || id === 'ollie') this.stunt(id); else if (id === 'pause') { this.state = 'pause'; this.releaseTouch(); }
  }
  // THE RACE'S PEDALS: accelerate = the up key (Z / W / arrow) or the jump button held (touch, or the VR controllers through the same touch channel); brake = the down key or the slide button held
  pedal(id) { return id === 'jump' ? !!(this.keys.up || Object.values(this.held).includes('jump')) : !!(this.keys.down || Object.values(this.held).includes('slide')); }
  // THE STUNTS (the user, 2026-11-18): on a vehicle, in the air (after a jump), SPIN turns the rider and the vehicle a full turn, FLIP turns the vehicle under the feet; landing with it done
  // earns its points (and a growing combo for stunts in a row), landing before it is done is a BAD LANDING (a jolt, the combo lost; the run goes on). Drawn by Renderer3D / RunnerSprite.
  // OLLIE (the user: 'olé'): the skater's own jump, from the ground: a higher jump than the plain one, the vehicle's nose popped up then levelled; it counts as a stunt at the landing,
  // so an ollie can be followed by a spin or a flip in the air
  stunt(kind) { const p = this.p; if (this.state !== 'play' || !this.riding || this.trick) return;
    if (kind === 'ollie') { if (p.jy > 0) return; p.slide = 0; p.vy = JUMP_V * (this.vehicle === 'bike' ? 1.05 : 1.15); p.jy = 0.01; this.olliePop = { t: 0 }; this.trick = null; this.ollieDone = true; this.emit('jump'); return; }
    if (p.jy <= 0) return; const bk = this.vehicle === 'bike'; this.trick = { kind, t: 0, dur: kind === 'spin' ? (bk ? 0.55 : 0.45) : (bk ? 0.5 : 0.4) }; this.emit('jump'); }      // (THE E-BIKE, a heavy bike on wheels: a slower 360, a TAILWHIP for the flip)
  stuntName(k) { return this.vehicle === 'bike' ? { spin: '360', flip: 'TAILWHIP', ollie: 'BUNNY HOP' }[k] : { spin: 'SPIN', flip: 'FLIP', ollie: 'OLLIE' }[k]; }
  landTrick() {
    let olliePts = 0;
    if (this.ollieDone) { this.ollieDone = false; this.combo = (this.combo || 0) + 1; olliePts = (this.vehicle === 'bike' ? 4 : 3) * this.combo; this.stuntPts = (this.stuntPts || 0) + olliePts;      // the ollie counts first (then the stunt done in its air, if any)
      if (!this.trick) { this.banner = { t: 1.2, text: this.stuntName('ollie') + '! +' + olliePts + (this.combo > 1 ? ' X' + this.combo : '') }; this.emit('coin'); return; } }
    const T = this.trick; if (!T) return; this.trick = null;
    if (olliePts && T.t >= T.dur) { this.combo++; const pts = (T.kind === 'flip' ? (this.vehicle === 'bike' ? 10 : 8) : (this.vehicle === 'bike' ? 6 : 5)) * this.combo; this.stuntPts += pts; this.banner = { t: 1.6, text: this.stuntName('ollie') + ' + ' + this.stuntName(T.kind) + '! +' + (olliePts + pts) + ' X' + this.combo }; this.emit('coin'); return; }
    if (T.t >= T.dur) { this.combo = (this.combo || 0) + 1; const pts = (T.kind === 'flip' ? (this.vehicle === 'bike' ? 10 : 8) : (this.vehicle === 'bike' ? 6 : 5)) * this.combo; this.stuntPts = (this.stuntPts || 0) + pts; this.banner = { t: 1.4, text: this.stuntName(T.kind) + '! +' + pts + (this.combo > 1 ? ' X' + this.combo : '') }; this.emit('coin'); }
    else { this.combo = 0; this.banner = { t: 1.2, text: 'BAD LANDING' }; this.shake = 0.25; }
  }
  // the bike lane at z: { edge: the road's right edge, c: the lane's centre (lateral units), entry: an entrance is there } or null. Where the scenery puts the coastBike strip (the renderer's
  // cached layout of the biome at that slot), single road only, the biome well in.
  bikeLane(z) {
    const w = this.world; if (!this.r || !this.r.layoutFor) return null; const bands = w.bandsAt(z); if (bands.length !== 1) return null; const b = bands[0];
    { const L = this._stLine; if (L && z >= L.zA - 1 && z < L.zw) { const U = 2.2 / 0.62, t = Math.max(0, Math.min(1, (z - L.zA) / (L.zE - L.zA))), e = t * t * (3 - 2 * t); return { edge: -1e9, c: (b.lo + b.hi) / 2 + L.xd * (L.mode === 'in' ? 1 - e : e) / U, entry: false, any: true, walk: true }; } }      // (THE STATION's EXIT LINE: from the road to the chosen door)
    if (this.detour && !this.detour.up && typeof NEON_CORNER !== 'undefined' && NEON_CORNER.bikeEntry) { const C = NEON_CORNER, rf = (z - this.detour.z0) / C.SLOT - C.STREET - C.TUNNEL, r = Math.floor(rf), qf = rf - C.ART, U = 2.2 / 0.62;      // ART CITY's bike lane (NEON_CORNER.bikeM): open to everyone, on foot too
      if (this.detour.land) return null;
      if (this.detour.liftT && C.liftM && this.detour.dist && z >= this.detour.zS) return { edge: b.hi - 0.12, c: (b.lo + b.hi) / 2 + C.liftM(Math.max(C.LIFT_F0, (z - this.detour.zS) / C.SLOT)) / U, entry: false, any: true, walk: true };      // THE LIFT TRACK (NEON_CORNER.liftM): from the district's lane to the first right quarter's lift
      if (this.detour.walk && C.walkM && C.far(this.detour) && qf < C.CANYON + C.DOWN + C.WALK_END) return { edge: b.hi - 0.12, c: (b.lo + b.hi) / 2 + (C.walkM(qf) - C.sideM(qf)) / U, entry: false, any: true, walk: true };      // THE WALK (NEON_CORNER.walkM): the dirt track to the paved walk, its sand strip in the district; no way off it before it ends in the district's lane
      if (this.detour.dist && !this.detour.glass && z >= this.detour.zS) { const f = (z - this.detour.zS) / C.SLOT;      // THE CENTRAL DISTRICT's own lane (src3d/env_district.js), BIKE_DX right of its avenue: ART CITY's lane runs into it
        return f < C.DN - 14 / 12 ? { edge: b.hi - 0.12, c: (b.lo + b.hi) / 2 + (C.BIKE_DX + C.BIKE_G) / U, entry: C.BIKE_IN.some(([i, j]) => f >= i && f < j), any: true } : null; }
      if (r >= 0 && r < C.ART - C.PIN) return { edge: b.hi - 0.12, c: (b.lo + b.hi) / 2 + (C.bikeM(qf) + C.BIKE_G) / U, entry: C.bikeEntry(r), any: true };
      if (r >= 0 && this.detour.side && !this.detour.glass && typeof C.DESC_Q === 'number' && qf >= C.DESC_Q - 3) {      // (the bike lane does not go down: its last 3 slots bring the rider over to the tarmac, the back road, which alone enters the shopping centre)
        if (qf >= C.DESC_Q + C.PIT_N + 3) return null; const e = t => t * t * (3 - 2 * t), t = e(Math.max(0, Math.min(1, (qf - (C.DESC_Q - 3)) / 1.5))), m = (b.lo + b.hi) / 2;
        return { edge: b.hi - 0.12, c: (m + (C.bikeM(qf) + C.BIKE_G - C.sideM(qf)) / U) * (1 - t) + (m + (C.backM(qf) - C.sideM(qf)) / U) * t, entry: false, any: true }; }
      if (r >= 0 && this.detour.side && !this.detour.glass && typeof C.DESC_Q === 'number' && qf >= C.DESC_Q) return null;      // (the back road and its lane end at the shopping centre's entrance: NEON_CORNER.DESC_Q)
      if (r >= 0 && this.detour.side && !this.detour.glass && qf < (C.far(this.detour) ? C.BIKE_FAR : C.BIKE_END)) return { edge: b.hi - 0.12, c: (b.lo + b.hi) / 2 + (C.bikeM(qf) + C.BIKE_G - C.sideM(qf)) / U, entry: qf < C.SIN - C.PIN || (qf >= C.BIKE_RET + 5.15 && qf < 72), any: true,
        road: qf >= C.NRQ + 3 && qf < C.BIKE_RET ? (b.lo + b.hi) / 2 + (C.backM(qf) - 1.9 + 1.2 * C.dipK(qf) - C.sideM(qf)) / U : null,
        roadHi: C.dipK(qf) > 0.02 || C.dipK(qf + 1) > 0.02 || C.dipK(qf - 1) > 0.02 ? (b.lo + b.hi) / 2 + (C.backM(qf) + 1.9 - C.sideM(qf)) / U : null }; }      // (road: along the BACK ROAD the runner may leave the lane to the left and run the road itself, its two sides)      // (beyond the fork, on the side road's detour: by the roundabout and the back road)
    if (!(b.t > 0.6) || !/^coast/.test(b.to) || !this.r.envs || !this.r.envs[b.to] || !this.r.layouts[b.to]) return null;
    const i = Math.floor(z * U3.Z / SEG_LEN); if (!this.r.layoutFor(b.to, i).some(q => q.prop === 'coastBike')) return null;
    const m = ((i % 20) + 20) % 20; return { edge: b.hi - 0.12, c: b.hi + 0.31, entry: m <= 1 };
  }
  // THE GRIND (the user, 2026-11-24: "quand le joueur est a cote d'un petit mur ... la bouton doit contenir un geste de slide ... en maintenant appuye et en glissant la bouton a la direction du mur
  // ... en relachant, revenir a la piste"): low walls stand beside the bike lanes, five slots (60 m) in every six, on the left or on the right. On the bike or the scooter, beside one, the
  // HOP key shows a slide tab on the wall's side: the key held and dragged that way puts the rider on the wall, sliding along it (points all the way); letting go, or the wall's end, brings the rider back to the lane.
  // ledgeAt(z): { side: -1 | 1, z0, z1, off: the wall's distance from the rider's line (lateral units) } or null
  ledgeAt(z) { const S = 120, n = Math.floor(z / S), blk = Math.floor(n / 6), k = n - blk * 6; if (k < 1) return null;      // (2026-11-24, later: walls nearly all along, five slots in every six, in the gentle bends too, open at the lane's entrances: they were too rare to find)
    if (!this._ldg || this._ldg.size > 400) this._ldg = new Map(); let L = this._ldg.get(n); if (!L || this.time - L.at > 0.5 || this.time < L.at) { const w = this.world, rel = q => { const B = this.bikeLane(q), b = w.bandsAt(q)[0]; return B && B.any && !B.walk && !B.entry && b ? B.c - (b.lo + b.hi) / 2 : null; };
      const a = [n * S + 1, n * S + 60, n * S + 119].map(rel), ok = a.every(v => v != null) && Math.abs(a[2] - a[0]) < 0.35, side = (blk * 7 + 3) % 5 < 2 ? 1 : -1;
      this._ldg.set(n, L = { at: this.time, v: ok ? { side, z0: n * S, z1: (n + 1) * S, off: side * (side > 0 ? 0.75 : 1.75) * 0.62 / 2.2 } : null }); }
    return L.v; }
  grindStep(dt) { const p = this.p, onVeh = this.riding && (this.vehicle === 'bike' || this.vehicle === 'scooter'), BL0 = onVeh && this.onLane ? this.bikeLane(p.z) : null, near = !!BL0 && Math.abs(p.x - BL0.c) < 0.07, L = near ? this.ledgeAt(p.z) : null, A = near && !L ? this.ledgeAt(p.z + 260) : null;
    this.grindHint = L ? L.side : A ? A.side : 0;
    const can = !!L && this.grindDir === L.side && this.state === 'play';
    if (can && !this.grind) { this.grind = { side: L.side, off: L.off, t: 0, y0: p.jy / 10, pts: 0 }; this.trick = null; this.ollieDone = false; this.emit('land'); }
    else if (!can && this.grind) { const G = this.grind, pts = Math.floor(G.pts); if (pts > 0) { this.stuntPts = (this.stuntPts || 0) + pts; this.banner = { t: 1.4, text: 'SLIDE! +' + pts }; this.emit('coin'); } this.grind = null; p.jy = this.grindY * 10; p.vy = 0; this.grindY = 0; }
    const G = this.grind; this.grindK = Math.max(0, Math.min(1, this.grindK + (G ? 1 : -1) * dt * 6));
    if (G) { G.t += dt; G.pts += dt * (this.vehicle === 'bike' ? 5 : 4); p.jy = 0; p.vy = 0; p.slide = 0; const e = Math.min(1, G.t * 6); this.grindY = G.y0 + (0.57 - G.y0) * e; this.grindSide = G.side; this.grindOff = G.off; } }
  touchSet() { return !this.riding ? TOUCH : this.vehicle !== 'board' && !this.camFP && typeof MAG_PAD_ART !== 'undefined' ? TOUCH_MAG : TOUCH_RIDE; }      // (on foot / the scooter with its LCD / any vehicle without, or in the rider's eyes)      // (the magnetic scooter's controller while riding it)
  syncTouch() { const h = Object.values(this.held); this.tleft = h.includes('left'); this.tright = h.includes('right'); }
  releaseTouch() { this.held = {}; this.grindP = null; this.grindDir = 0; this.syncTouch(); }
  goFullscreen() { // hides the browser bars and asks for landscape (Android Chrome); silently ignored elsewhere
    try {
      const de = document.documentElement;
      if (!document.fullscreenElement && de.requestFullscreen) de.requestFullscreen().then(() => { try { screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} }).catch(() => {});
    } catch (e) {}
  }

  onKey(e, down) {
    const c = e.code, k = (e.key || '').toLowerCase();                                    // by position (WASD cluster: on an AZERTY keyboard that is ZQSD) and by letter (Q Z D S on any layout)
    const L = c === 'ArrowLeft' || c === 'KeyA' || k === 'q', R = c === 'ArrowRight' || c === 'KeyD' || k === 'd', U = c === 'ArrowUp' || c === 'KeyW' || k === 'z', D = c === 'ArrowDown' || c === 'KeyS' || k === 's';
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(c)) e.preventDefault();
    if (L) this.keys.left = down;
    if (R) this.keys.right = down;
    if (U) this.keys.up = down; if (D) this.keys.down = down;                          // (held: the race's pedals read them; a run acts on the press only, below)
    if (down && !e.repeat && this.state === 'race' && !(this.race && (this.race.menu || this.race.intro > 0 || this.race.cd > 0))) { if (L) this.laneQ = (this.laneQ || 0) - 1; if (R) this.laneQ = (this.laneQ || 0) + 1; }                 // in the race a press changes lane (one lane per press)
    if (!down || e.repeat) return;
    if (c === 'KeyM' && this.sfx) { this.sfx.toggle(); return; }                      // M: sound on / off
    if (c === 'KeyC' && this.state === 'title' && this.r.nextCharacter) { this.nextCharacter(); return; }
    if (c === 'KeyC' && this.state === 'race' && this.look) { this.look.yaw = this.look.pitch = 0; return; }      // C (karting): recentre the free look
    if (down && !e.repeat && this.state === 'race' && this.race && this.race.intro > 0) { this.race.intro = 0; return; }
    if (down && !e.repeat && this.state === 'race' && this.race && this.race.menu) { const k = { Digit1: 'chase', Numpad1: 'chase', Enter: 'chase', Space: 'chase', Digit2: 'saturn', Numpad2: 'saturn', Digit3: 'vr', Numpad3: 'vr' }[c]; if (k) this.kartChoose(k); return; }
    if (down && !e.repeat && this.state === 'race' && this.race && this.race.honour && this.race.honour.ph === 'free' && (c === 'Enter' || c === 'KeyE' || c === 'Escape')) { this.honourExit = true; return; }      // (the honour lap: Enter / E / Esc leaves)
    if (down && !e.repeat && c === 'KeyV' && this.state === 'race' && this.race && this.race.kart) { this.kartCam = (this.kartCam || 0) ? 0 : 1; return; }      // V (karting): the other camera, the SATURN view (optional)   // C (menu): the other character
    const s = this.state;
    if (s === 'title' && (c === 'Enter' || c === 'Space')) this.start();
    else if (s === 'over' && this.overT > this.overDelay && (c === 'Enter' || c === 'Space' || c === 'KeyR')) this.start();
    else if (s === 'play') {
      if (c === 'Space' || U) this.jump();
      else if (D) this.slideKey();
      else if (c === 'KeyE' || k === 'e') { if (this.riding) this.dismount(); else this.mount(); }
      else if (c === 'KeyV' || k === 'v') { if (this.riding) this.camFP = !this.camFP; }
      else if (c === 'KeyQ' || k === 'q') this.stunt('spin'); else if (c === 'KeyF' || k === 'f') this.stunt('flip'); else if (c === 'KeyO' || k === 'o') this.stunt('ollie');          // the stunts on a vehicle (in the air)          // V: on a vehicle, the second camera (the rider's own eyes) on / off          // E: get on the scooter that has an indicator / get off
      else if (c === 'KeyP' || c === 'Escape') this.state = 'pause';
    } else if (s === 'pause' && (c === 'KeyP' || c === 'Escape')) this.state = 'play';
  }

  update(dt) {
    const w = this.world, p = this.p, ab = this.activeButton();
    this.cv.style.cursor = (ab && this.overButton(ab)) || (this.sfx && this.state !== 'play' && this.state !== 'scene' && this.state !== 'race' && this.overButton(BTN.sound)) ? 'pointer' : 'default';
    if (this.sfx) this.sfx.tick(this, dt);                                          // beat clock, music volume and state-change sounds (also while paused)
    if (this.state === 'pause') return;
    this.time += dt;
    if (this.riding && !((this.bgTo === 'tram' || this.bgTo === 'gare' || this.bgTo === 'neon' || /^coast(?!Aqua)/.test(this.bgTo)) && this.bgT > 0.25)) this.riding = false;      // (and the coast: its bike lane)          // the vehicles belong to Saint-Gilles and the Neon Quarter: getting out of those zones puts the runner back on foot
    this.updateFx(dt);
    if (this.state === 'play') { if (this.corner) this.cornerStep(dt); else this.step(dt); }
    else if (this.state === 'scene') this.sceneStep(dt);
    else if (this.state === 'race') this.raceStep(dt);
    else if (this.state === 'title') {
      const z0 = p.z;
      p.z += 110 * dt; w.extend(p.z);
      if (Math.floor(p.z / 100) !== Math.floor(z0 / 100)) w.prune(p.z);
      const F = w.openFork(); if (F && p.z > F.z0 - 300) this.resetRun();
    } else { this.overT += dt; this.flash = Math.max(0, this.flash - dt); }

    // camera: tracks the centre of the player's road exactly (so merges don't make the runner slide),
    // eases out any jump in that centre (e.g. when the branch is chosen), and follows half the player's offset
    const pb = w.playerBand(p.z, p.x);
    const jump = this.prevTgt - pb.c;
    this.camErr = (this.camErr + (Math.abs(jump) > 0.2 ? jump : 0)) * Math.exp(-6 * dt); this.prevTgt = pb.c;
    const dxc = p.x - pb.c;                                                              // (on the bike lane, and on the back road it leads to, the camera goes with the runner: centred)
    this.camRel += ((this.onLane ? dxc : dxc * 0.5) - this.camRel) * Math.min(1, dt * 5);
    this.camX = pb.c + this.camErr + this.camRel;
    this.camOff = pb.off;

    // brief lean of the road toward the chosen branch; the runner's screen position is unaffected
    if (this.kick) {
      this.kick.t += dt;
      this.sway = this.kick.side * 16 * Math.sin(Math.PI * Math.min(1, this.kick.t / 1.8));
      if (this.kick.t >= 1.8) { this.kick = null; this.sway = 0; }
    }
    if (this.banner) this.banner.t -= dt;
    if (this.fadeIn > 0) this.fadeIn = Math.max(0, this.fadeIn - dt / 1.1);

    // sky/parallax/canopy follow the road ahead of the player (leaning side before the choice is made)
    const ahead = w.playerBand(p.z + 300, p.x);
    const A = id => (BIOMES[id] && BIOMES[id].atmo) || id;
    let to = ahead.to, tt = ahead.t;
    if (BIOMES[to] && BIOMES[to].keep) { to = this.bgTo; tt = this.bgT; }             // the aquarium tunnel (`keep`): the atmosphere stays what it was; the 3D renderer blends the look under the sea in by depth (Renderer3D.seaMix)
    if (to !== this.bgTo && A(to) === A(this.bgTo)) this.bgTo = to;                // same sky, fog and light (Saint-Gilles -> the station): switch at once, no dip back to the base look
    if (to !== this.bgTo && this.bgT > 0.02) tt = 0; // finish easing out the old biome first
    this.bgT += (tt - this.bgT) * Math.min(1, dt * 1.5);
    if (this.bgT <= 0.02 && to !== this.bgTo) this.bgTo = to;
    const here = w.playerBand(p.z + 60, p.x);
    this.canopy += ((here.to === 'forest' ? here.t : 0) - this.canopy) * Math.min(1, dt * 2);
    this.surf = /^utrecht/.test(here.to) && here.to !== 'utrechtQuay' && here.t > 0.5;                           // on the canals of Utrecht the runner is on a surfboard (drawing only, the rules are the same); no scooter there
    if (this.surf) { this.riding = false; this.scooterHint = null; }
  }

  // ---- THE CUTSCENE at the end of Saint-Gilles (the Gare du Midi). The player has no control: the runner carries on by itself to the platform door, boards the train, the train leaves, the
  // screen fades and the run resumes further on (a new zone). Timeline of S.t (seconds): run [0, T] (an ease-out from about the running speed to a stop at the door, drifting over to the
  // platform), board [T, T+1.2] (steps into the doorway), doors [.., +0.9] (the beeps, they close), depart [.., +2.8] (the horn, the train pulls out, the fade to black in the last second). Hazards and coins are
  // ignored, no input is read, pause is off. The score, the coins and the distance carry on; nothing else changes. There is no music in the scene: GameAudio fades it out and plays the station's
  // sounds, cut to this timeline by the emit() calls below (station bed, steps, doors, whistle, horn, pull).
  beginScene(P) {
    const p = this.p, sc = P.seg.scene; P.sceneDone = true;
    const doorZ = P.z0 + sc.at + sc.run;
    this.scene = { P, t: 0, phase: 'run', z0: p.z, x0: p.x, doorZ, doorX: sc.x, T: Math.max(2.4, Math.min(5, 3 * (doorZ - p.z) / Math.max(150, p.speed))), speed0: p.speed, trainS: 0, fade: 0, caption: 'GARE DU MIDI', boarded: false, open: 0, honked: false, stepAcc: 0, stepK: 0, bs: 0, openHeard: false, luggage: false, whistled: false, beeped: false, closed: false };
    this.state = 'scene'; this.riding = false; this.scooterHint = null; this.keys = {}; this.releaseTouch(); p.vx = 0; p.slide = 0; this.jumpBuf = 0;
    this.emit('train'); this.emit('station', this.scene.T + 5.3);                                                       // the chime and the bed of the station (no music in the scene: see GameAudio.tick)
  }
  sceneStep(dt) {
    const S = this.scene, p = this.p, ease3 = u => 1 - Math.pow(1 - u, 3), sm = u => u * u * (3 - 2 * u), cl = u => Math.max(0, Math.min(1, u));
    S.t += dt; const tb = S.T, td = tb + 1.2, tc = td + 0.9, te = tc + 2.8;
    if (p.jy > 0) { p.vy -= GRAV * dt; p.jy += p.vy * dt; if (p.jy <= 0) { p.jy = 0; p.vy = 0; } }                      // a jump in the air when the scene starts comes down
    if (S.t < tb) {                                                                                                     // run to the door
      const u = S.t / tb, D = S.doorZ - S.z0; S.phase = 'run'; p.z = S.z0 + D * ease3(u); p.x = S.x0 + (S.doorX - S.x0) * sm(cl((u - 0.2) / 0.8)); p.speed = 3 * D * (1 - u) * (1 - u) / tb; S.open = cl((u - 0.55) / 0.35); S.caption = u < 0.6 ? 'GARE DU MIDI' : '';
      S.stepAcc += dt * (0.9 + p.speed / 80); if (p.speed > 8 && S.stepAcc >= 1) { S.stepAcc = 0; this.emit('step', S.stepK ^= 1); }                    // footsteps to the stride, slowing with the runner
      if (S.open > 0.02 && !S.openHeard) { S.openHeard = true; this.emit('doorOpen'); } if (S.t > 0.9 && !S.luggage) { S.luggage = true; this.emit('luggage'); }
    } else if (S.t < td) {                                                                                              // board
      const v = (S.t - tb) / 1.2; S.phase = 'board'; p.z = S.doorZ; p.x = S.doorX + 0.5 * sm(v); p.speed = 40 * (1 - v); S.open = 1; S.caption = 'ALL ABOARD'; if (v > 0.72) S.boarded = true;
      if (v > 0.1 && S.bs < 1) { S.bs = 1; this.emit('step', S.stepK ^= 1); } if (v > 0.5 && S.bs < 2) { S.bs = 2; this.emit('step', S.stepK ^= 1); } if (v > 0.8 && !S.whistled) { S.whistled = true; this.emit('whistle'); }
    } else if (S.t < tc) {                                                                                              // doors close
      S.phase = 'doors'; p.speed = 0; S.boarded = true; S.open = 1 - cl((S.t - td) / 0.6); S.caption = 'ALL ABOARD';
      if (!S.beeped) { S.beeped = true; this.emit('doorBeep'); } if (S.t > td + 0.55 && !S.closed) { S.closed = true; this.emit('doorClose'); }
    } else if (S.t < te) {                                                                                              // the train leaves
      const q = S.t - tc; S.phase = 'depart'; S.open = 0; S.boarded = true; if (!S.honked) { S.honked = true; this.emit('horn'); this.emit('pull'); } S.trainS = 0.5 * 75 * q * q; S.caption = q > 1.2 ? 'NEXT ZONE' : ''; S.fade = cl((q - 1.8) / 1.0);
    } else this.endScene();
  }
  endScene() {
    const S = this.scene, p = this.p, w = this.world;
    p.x = 0; p.z = S.doorZ + 100; p.vx = 0; p.jy = 0; p.vy = 0; p.slide = 0; p.speed = Math.max(BASE_SPEED, S.speed0 * 0.85); this.jumpBuf = 0; this.keys = {};
    this.scene = null; this.state = 'play'; this.fadeIn = 1; w.extend(p.z); this.camRel = 0; this.camErr = 0;
    const ah = w.playerBand(p.z + 300, p.x); this.bgTo = ah.to; this.bgT = ah.t;      // the new zone's sky and light are in at once (the screen is black: no dip through the old look)
  }

  updateFx(dt) {
    this.shake = Math.max(0, this.shake - dt); this.coinPulse = Math.max(0, this.coinPulse - dt);
    for (const f of this.fx) { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += (f.gy === undefined ? 260 : f.gy) * dt; f.t -= dt; }
    this.fx = this.fx.filter(f => f.t > 0);
  }
  burst(x, y, cols, n, speed, life) {
    for (let i = 0; i < n; i++) {
      const a = Math.PI * 2 * i / n + 0.4;
      this.fx.push({ x, y, vx: Math.cos(a) * speed * (0.6 + 0.4 * ((i * 7) % 3) / 2), vy: Math.sin(a) * speed - speed * 0.5, t: life, col: cols[i % cols.length] });
    }
  }

  // THE HIGH LOOP (NEON_CORNER.TOUR; the step above starts it): the run holds still, this.ride = { x, y, z, yaw } (metres, radians) carries the runner and the camera through the scenery,
  // which stays where it stands (Renderer3D). 'up': into the square tunnel's glass lift and up to its second floor, a fade. 'tour': the grand tour of the loop, on rails at the run's
  // speed, a quarter turn at every corner; it ends on the glass ramp down to the 11 m track (the detour's glass 'N'), where the run goes on.
  rideStep(dt) {
    const C = NEON_CORNER, r = this.ride, e = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }; r.t += dt;
    if (r.kind === 'down') { r.z = 9.5 * e(r.t / 1.4); r.y = (r.sink == null ? -2.4 : r.sink) * e((r.t - 1.7) / 1.0); this.fadeOut = Math.max(0, Math.min(1, (r.t - 1.9) / 0.7)); if (r.t >= 3.0) this.liftEnd(); return; }
    if (r.kind === 'up') { r.x = C.LPLX * e(r.t / 0.7); r.y = C.LPLY / 10 * e((r.t - 0.6) / 1.8); this.fadeOut = Math.max(0, Math.min(1, (r.t - 1.7) / 0.6)); if (r.t >= 2.4) this.tourStart(); return; }
    this.tourStep(dt);
  }
  // THE LIFT OF THE CENTRAL DISTRICT: the run goes on elsewhere. Step 1: straight to Saint-Gilles (World.reroute: the district's pieces ahead are dropped, the sequence goes on with its next cityRun, then Utrecht and Vic).
  // Later steps put the underground tunnel, the underground city and the climb in between (the `inject` specs).
  liftEnd() {
    const w = this.world, p = this.p, P = w.pieceAt(p.z), oldZ = p.z, N = P ? w.reroute(p.z, this.liftRoute || NEON_CORNER.STATION.route('L1'), 'cityRun') : null;
    this.liftRoute = null; this.ride = null; this.fadeOut = 0; if (!N) return;
    this.detour = null; w.extraLift = null; w.extraOff = null; w.noRoad = null; w.ver++;
    if (this.portal && this.portal.list) { this.portal.list = this.portal.list.filter(q => q.zIn < P.z1 - 400); if (this.portal.seen) this.portal.seen.add(P.uid + '>' + N.uid); }
    p.x = 0; p.z = N.z0 + 100; p.vx = 0; p.jy = 0; p.vy = 0; p.slide = 0; this.jumpBuf = 0; this.keys = {}; this.onLane = false; this.laneEase = 0; this._bkT = null; this.distAdd += oldZ - p.z;
    this.fadeIn = 1; w.extend(p.z); this.camRel = 0; this.camErr = 0; const ah = w.playerBand(p.z + 300, p.x); this.bgTo = ah.to; this.bgT = ah.t; this.banner = { t: 2.4, text: N.seg && N.seg.name || 'SAINT-GILLES' };
  }
  tourStart() {
    const C = NEON_CORNER, w = this.world, p = this.p, d = Object.assign({}, this.detour, { glass: 'L', askedL: true, wantL: false });
    w.extraLift = z => C.lift(d, z); w.extraOff = z => C.off(d, z); w.ver++; this.detour = d; this.fadeOut = 0; this.fadeIn = 1; p.jy = 0; p.vy = 0; p.slide = 0; this.onLane = false; this._bkT = null;
    this.ride = { kind: 'tour', t: 0, x: 0, y: 0, z: 0, yaw: Math.PI, i: 0, s: 0, run: 0, d0: p.z + (this.distAdd || 0), turn: null };
    this.banner = { t: 2.4, text: 'LA BOUCLE - GRAND TOUR' }; this.emit('corner'); this.tourStep(0);
  }
  // (the scenery is laid for a few slots behind the run's place and some twenty ahead of it: the run's place is kept that far "ahead" of the runner the way it looks: 19 slots back
  //  when it runs south, half of that across; DIST goes on counting the way run, distAdd)
  tourStep(dt) {
    const C = NEON_CORNER, w = this.world, p = this.p, r = this.ride, T = C.TOUR, e = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }, yawOf = (a, b) => Math.atan2(a[0] - b[0], b[1] - a[1]);
    p.speed = Math.min(MAX_SPEED, p.speed + ACCEL * dt); if (this.pk) this.pk.update(dt);      // (the power-ups' timers and the toasts go on: the tour is part of the run)
    if (r.turn) { r.turn.t += dt; r.yaw = r.turn.a + r.turn.d * e(r.turn.t / C.TOUR_T); if (r.turn.t >= C.TOUR_T) { r.yaw = r.turn.a + r.turn.d; r.turn = null; } }
    else if (r.i < T.length - 1) { const a = T[r.i], b = T[r.i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ds = p.speed * dt / 10; r.s += ds; r.run += ds;
      if (r.s >= L) { r.run -= r.s - L; r.s = 0; r.i++; let dd = (r.i < T.length - 1 ? yawOf(T[r.i], T[r.i + 1]) : 0) - r.yaw; dd -= Math.round(dd / (2 * Math.PI)) * 2 * Math.PI; r.turn = { t: 0, a: r.yaw, d: dd }; this.emit('corner'); } }
    const a = T[r.i], b = T[Math.min(T.length - 1, r.i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = r.s / L, X = a[0] + (b[0] - a[0]) * k, Z = a[1] + (b[1] - a[1]) * k;
    const ofs = 9.5 * (1 - Math.cos(r.yaw)), zQ = this.detour.z0 + (C.STREET + C.TUNNEL + C.ART) * C.SLOT;
    p.z = zQ + Z * 10 - ofs * C.SLOT; r.z = ofs * C.SLOT / 10; r.x = X - C.LPX; r.y = 0;
    p.x = w.playerBand(p.z, 0).c; this.camRel = 0; this.camErr = 0; this.prevTgt = p.x; this.distAdd = r.d0 + r.run * 10 - p.z;
    if (r.i >= T.length - 1 && !r.turn) this.tourEnd();
  }
  tourEnd() {
    const C = NEON_CORNER, w = this.world, p = this.p, d = Object.assign({}, this.detour, { glass: 'N', zC: p.z }), zE = d.z1 - C.EXIT * C.SLOT;
    w.items = w.items.filter(it => !(it.z >= d.zC && it.z <= zE && (OBST[it.kind] || it.kind === 'raceGate' || (it.kind === 'coin' && Math.abs(it.x) > 0.2))));
    w.extraLift = z => C.lift(d, z); w.extraOff = z => C.off(d, z); w.ver++; this.detour = d; this.ride = null;
    p.x = w.playerBand(p.z, 0).c; this.camRel = 0; this.camErr = 0; this.prevTgt = p.x; this.onLane = false; this._bkT = null; this.banner = { t: 2.2, text: 'RAMPE VITREE - 11 M' };
  }

  // the pivot at the neon corner: the run holds still for NEON_CORNER.T seconds while the camera and the runner turn 90 degrees left (Renderer3D), then the run goes on in the picture district:
  // its street and tunnel take the next 28 slots (the scenery reads g.detour), its hazards are cleared, the runner stands in the middle of its road
  cornerStep(dt) {
    const c = this.corner, w = this.world, p = this.p; c.t += dt;
    if (c.t < NEON_CORNER.T) return;
    this.corner = null; this.detour = { z0: c.z0, z1: c.z0 + (NEON_CORNER.STREET + NEON_CORNER.TUNNEL + NEON_CORNER.ART + NEON_CORNER.EXIT) * NEON_CORNER.SLOT };
    w.items = w.items.filter(it => !((OBST[it.kind] || it.kind === 'raceGate') && it.z >= this.detour.z0 - 40 && it.z <= this.detour.z1));      // (no race entrance in the district: the user)
    p.x = w.playerBand(p.z, 0).c; this.camRel = 0; this.camErr = 0; this.prevTgt = p.x;
  }

  step(dt) {
    const w = this.world, p = this.p, prevZ = p.z, pk = this.pk;
    if (this.ride) { this.rideStep(dt); return; }                                  // (in the lift of the high loop, and on its grand tour: the run holds still)
    p.speed = Math.min(MAX_SPEED, p.speed + ACCEL * dt);
    if (pk) pk.update(dt);                                                         // power-up timers, mission distance, toasts: only ever advance here, so a pause or a cutscene freezes them
    p.z += p.speed * (pk ? pk.speedMul : 1) * (this.riding && this.vehicle === 'bike' ? 1.12 : 1) * dt;      // (the sport e-bike is 12 % faster)                                  // the dash: a forward boost on top of the run's own speed ramp
    if (typeof NEON_CORNER !== 'undefined' && NEON_CORNER.on && !this.detour) {          // THE NEON CORNER: reaching the junction in the left lane turns into the picture district
      const zJ = NEON_CORNER.junction(w, prevZ + 1);
      if (zJ !== null && prevZ < zJ && p.z >= zJ && p.x - w.playerBand(zJ, p.x).c < -LANE_W * 0.5) { p.z = zJ; this.corner = { t: 0, z0: zJ }; this.emit('corner'); return; }
    }
    if (this.detour && !this.detour.decided && typeof NEON_CORNER.landM === 'function') {      // THE NEW LAND (NEON_CORNER.landM): 11 slots before the tunnel, the LEFT lane with LEFT held leaves by the small roundabout, to the road behind the picture towers
      const C = NEON_CORNER, zQ = this.detour.z0 + (C.STREET + C.TUNNEL + C.ART) * C.SLOT, zL = zQ + C.LQ * C.SLOT;
      if (p.z > zL - 4 * C.SLOT && p.z < zL) { if ((this.keys.left || this.tleft) && p.x - w.playerBand(p.z, p.x).c < -LANE_W * 0.3) this.detour.wantL = true; else if (this.keys.right || this.tright) this.detour.wantL = false; }
      if (prevZ < zL && p.z >= zL && this.detour.wantL) { const zE = zQ + C.G3E * C.SLOT;
        const d = Object.assign({}, this.detour, { decided: true, up: false, down: false, asked: true, asked2: true, asked4: true, side: true, glass: 3, land: true, zC: zL, zE3: zL, zG: zQ, zLE: zE - 2 * C.SLOT });      // (glass 3: the walled ramp's way into the Central District, here on the ground all along)
        d.z1 = zQ + (C.CANYON + C.DOWN + C.EXIT) * C.SLOT;
        if (C.DN) { const P = w.pieceAt(p.z), add = C.DN * C.SLOT, old = w.stretch(P, add); if (old !== null) { if (this.portal && this.portal.shift) this.portal.shift(old, add); d.z1 = zQ + (C.CANYON + C.DOWN + C.DN) * C.SLOT; } }
        w.noRoad = z => z > zL && z < zE;      // (its own asphalt: props, from the circuit's edge to the district)
        w.items = w.items.filter(it => !((OBST[it.kind] || it.kind === 'raceGate') && it.z >= zL - 40 && it.z <= zQ));
        w.extraLift = null; w.extraOff = z => C.off(d, z); w.ver++; this.detour = d; this.banner = { t: 1.6, text: 'NEW LAND' }; this.emit('corner'); }
    }
    if (this.detour && !this.detour.decided) {                                              // THE GLASS RAMP near the end of ART CITY: the left lane climbs it (NEON_CORNER.UP), the others go on to the tunnel
      const C = NEON_CORNER, zD = this.detour.z0 + (C.STREET + C.TUNNEL + C.ART - C.UP) * C.SLOT;
      if (prevZ < zD && p.z >= zD) {
        const dx = p.x - w.playerBand(zD, p.x).c, up = dx < -LANE_W * 0.3 || (dx < 0 && (this.keys.left || this.tleft)), d = Object.assign({}, this.detour, { decided: true, up });      // (forgiving: nearly in the left lane, or on the way to it)
        if (up) { d.z1 = d.z0 + (C.STREET + C.TUNNEL + C.ART + C.CANYON + C.DOWN + C.EXIT) * C.SLOT; const rampL = (a, b) => { const c = w.playerBand(a, 0).c; return it => it.z >= a && it.z <= b && Math.abs(it.x - c) > 0.2; };
          const onUp = rampL(zD, zD + (C.UP + C.CANYON) * C.SLOT), onDown = rampL(zD + (C.UP + C.CANYON) * C.SLOT, zD + (C.UP + C.CANYON + C.DOWN) * C.SLOT);      // (the whole glass route has one lane: no coin left in the side lanes, the user)
          w.items = w.items.filter(it => !((OBST[it.kind] || it.kind === 'raceGate') && it.z >= zD && it.z <= d.z1) && !(it.kind === 'coin' && (onUp(it) || onDown(it))));      // (the ramps have one lane: only the coins of the middle stay)
          w.extraLift = z => C.lift(d, z); w.extraOff = z => C.off(d, z); w.ver++; this.emit('corner'); }
        else { d.down = true; d.z1 = d.z0 + (C.STREET + C.TUNNEL + C.ART + C.DIVE + C.UNDER + C.RISE + C.EXIT) * C.SLOT; w.items = w.items.filter(it => !(OBST[it.kind] && it.z >= zD + C.UP * C.SLOT && it.z <= d.z1)); w.extraLift = z => C.lift(d, z); }      // no ramp: the underground tunnel
        this.detour = d;
      }
    }
    if (this.detour && this.detour.down && !this.detour.asked) {                             // THE CAR PARK: at the tunnel's mouth the left lane takes the second tunnel (NEON_CORNER.PARK)
      const C = NEON_CORNER, zT = this.detour.z0 + (C.STREET + C.TUNNEL + C.ART) * C.SLOT, zP = zT - C.PIN * C.SLOT;      // (chosen PIN slots before the mouth, where its slip road leaves the circuit)
      if (prevZ < zP && p.z >= zP) {
        const dx = p.x - w.playerBand(zP, p.x).c, park = dx < -LANE_W * 0.3 || (dx < 0 && (this.keys.left || this.tleft));
        const side = !park && typeof C.sideM === 'function' && (dx > LANE_W * 0.3 || (dx > 0 && (this.keys.right || this.tright)));      // THE SIDE ROAD: the right lane leaves to the right (NEON_CORNER.sideM)
        if (side) { const d = Object.assign({}, this.detour, { asked: true, down: false, side: true }); d.z1 = d.z0 + (C.STREET + C.TUNNEL + C.ART + C.CANYON + C.DOWN + C.EXIT) * C.SLOT; d.zG = zT + (C.SIN - C.PIN) * C.SLOT;
          const zE = d.z1 - C.EXIT * C.SLOT; w.noRoad = z => z > zT && z < zE;      // (its own neon asphalt from the mouth's line on: props, over the tiled floor, the street and the park)
          w.items = w.items.filter(it => !(OBST[it.kind] && it.z >= zP && it.z <= d.zG));
          w.extraLift = null; w.extraOff = z => C.off(d, z); w.ver++; this.detour = d; this.emit('corner'); }
        else if (!park) this.detour.asked = true;
        else { const d = Object.assign({}, this.detour, { asked: true, down: false, park: true }); d.z1 = d.z0 + (C.STREET + C.TUNNEL + C.ART + C.CANYON + C.DOWN + C.EXIT) * C.SLOT; d.zG = zT + (C.DIVE + C.PARK + C.PRISE + C.PMERGE) * C.SLOT;
          const zN = zT + C.DIVE * C.SLOT, zE = d.z1 - C.EXIT * C.SLOT; w.noRoad = z => z > zN && z < zE;      // (no asphalt from the car park on: its floor, the ramp, then the tiled floor, "sans goudron")
          w.items = w.items.filter(it => !(OBST[it.kind] && it.z >= zP && it.z <= zT));
          w.extraLift = z => C.lift(d, z); w.extraOff = z => C.off(d, z); w.ver++; this.detour = d; this.emit('corner'); }
      }
    }
    if (this.detour && this.detour.side && !this.detour.asked2 && !this.onLane && typeof NEON_CORNER.glassM === 'function') {      // THE GLASS BRANCH of the side road: at the park's end its right lane climbs the glass ramp between the towers (NEON_CORNER.glassW)
      const C = NEON_CORNER, zC = this.detour.z0 + (C.STREET + C.TUNNEL + C.ART + C.GQ) * C.SLOT;
      if (prevZ < zC && p.z >= zC) {
        const dx = p.x - w.playerBand(zC, p.x).c, glass = dx > LANE_W * 0.3 || (dx > 0 && (this.keys.right || this.tright));
        if (!glass) this.detour.asked2 = true;
        else { const d = Object.assign({}, this.detour, { asked2: true, glass: true }), zE = d.z1 - C.EXIT * C.SLOT; d.zC = zC;
          w.items = w.items.filter(it => !(it.z >= zC && it.z <= zE && (OBST[it.kind] || it.kind === 'raceGate' || (it.kind === 'coin' && Math.abs(it.x) > 0.2))));      // (one lane of glass: nothing in the way, only the coins of the middle)
          w.extraLift = z => C.lift(d, z); w.extraOff = z => C.off(d, z); w.ver++; this.detour = d; this.emit('corner'); }
      }
    }
    if (this.detour && this.detour.glass === true && !this.detour.asked3 && typeof NEON_CORNER.glass2W === 'function') {      // THE HIGH BRANCH: RIGHT pressed on the glass branch takes the second ramp, up to 7 m (NEON_CORNER.glass2W)
      const C = NEON_CORNER, zC2 = this.detour.z0 + (C.STREET + C.TUNNEL + C.ART + C.G2Q) * C.SLOT;
      if (p.z > this.detour.zC + C.SLOT * 0.5 && p.z < zC2) { if (this.keys.right || this.tright) this.detour.want2 = true; else if (this.keys.left || this.tleft) this.detour.want2 = false; }
      if (prevZ < zC2 && p.z >= zC2) {
        if (!this.detour.want2) this.detour.asked3 = true;
        else { const d = Object.assign({}, this.detour, { asked3: true, glass: 2 }); w.extraLift = z => C.lift(d, z); w.extraOff = z => C.off(d, z); w.ver++; this.detour = d; this.emit('corner'); }
      }
    }
    if (this.detour && this.detour.side && !this.detour.glass && !this.detour.land && !this.detour.askedW && typeof NEON_CORNER.walkM === 'function' && NEON_CORNER.far(this.detour)) {      // THE WALK: RIGHT pressed on the bike lane just after the roundabout takes the dirt track (NEON_CORNER.walkM)
      const C = NEON_CORNER, zW = this.detour.z0 + (C.STREET + C.TUNNEL + C.ART + C.WALK_Q) * C.SLOT, BW = p.z > zW - 3.5 * C.SLOT && prevZ < zW ? this.bikeLane(p.z) : null, on = !!(BW && this.onLane && Math.abs(p.x - BW.c) < 0.3);
      if (on && p.z < zW) { if (!this.detour.hintW) { this.detour.hintW = true; this.banner = { t: 2.4, text: 'DIRT TRACK: PRESS RIGHT' }; }
        if (this.keys.right || this.tright) this.detour.wantW = true; else if (this.keys.left || this.tleft) this.detour.wantW = false; }
      if (prevZ < zW && p.z >= zW) { this.detour.askedW = true; if (this.detour.wantW && on) { this.detour.walk = true; this.banner = { t: 2, text: 'THE WALK' }; this.emit('corner'); } }
    }
    { const P = typeof NEON_CORNER === 'object' && NEON_CORNER.STATION && !this.ride ? w.pieceAt(p.z) : null;      // THE STATION's FOUR ENTRANCES (STATION.entranceX): the route arrives through its own door and the road leads from there to the middle of the hall
      if (P && P.id === 'metroStation' && !P.entered && P.entrance && NEON_CORNER.STATION.entranceX[P.entrance] != null && p.z >= P.z0) { const ST = NEON_CORNER.STATION, C = NEON_CORNER, xd = ST.entranceX[P.entrance]; P.entered = true; if (ST.straight[P.entrance]) { this.banner = { t: 2, text: 'ENTRÉE ' + P.entrance.slice(1) }; } else { p.x = xd / (2.2 / 0.62); this.camRel = p.x * 0.5; this.carryC = w.playerBand(p.z, p.x).c; this.onLane = true; this.laneEase = 0.2; this._stLine = { mode: 'in', zA: P.z0, zE: P.z0 + 4 * C.SLOT, zw: P.z0 + 4 * C.SLOT, xd }; this.banner = { t: 2, text: 'ENTRÉE ' + P.entrance.slice(1) }; } }
      if (this._stLine && this._stLine.mode === 'in' && P && P.id === 'metroStation' && p.z >= this._stLine.zE) this._stLine = null;
    }
    { const P = typeof NEON_CORNER === 'object' && NEON_CORNER.STATION && !this.ride ? w.pieceAt(p.z) : null;      // THE STATION's FOUR EXITS, each a REAL PASSAGE (NEON_CORNER.STATION.exitX / reach / exits): in the last slots before the far wall the runner is taken along a line to the door of the chosen exit (LEFT / RIGHT held, STATION.reach of its entrance; nothing held: the first built exit it can reach), goes in, and the road goes on from that door
      if (P && P.id === 'metroStation' && !P.exitDone) { const ST = NEON_CORNER.STATION, C = NEON_CORNER, NH = Math.round(ST.L / 12), zw = P.z0 + NH * C.SLOT, zA = zw - 9 * C.SLOT, SX = ST.straight[P.entrance], R = SX ? {} : ST.reach[P.entrance || 'E2'] || {}, built = x => x && ST.exits[x];
        if (!P.exitChosen && !SX && p.z >= zw - 15 * C.SLOT && p.z < zA) { const k = this.keys.left || this.tleft ? 'left' : this.keys.right || this.tright ? 'right' : null; if (k) P.wantSide = k; if (!P.hintSt) { P.hintSt = true; const xs = ['left', 'right'].filter(q => built(R[q])).map(q => 'SORTIE ' + ST.letters[R[q]] + ' = ' + q.toUpperCase()); this.banner = { t: 2.8, text: xs.length ? xs.join(' · ') : 'STATION' }; } }
        if (!P.exitChosen && prevZ < zA && p.z >= zA) { const side = P.wantSide && built(R[P.wantSide]) ? P.wantSide : ['left', 'right'].find(q => built(R[q])) || null, x = SX || (side ? R[side] : ST.defaultExit), xd = ST.exitX[x] + ST.shift(P.entrance); P.exitChosen = x;
          this._stLine = { zA, zE: zw - 1.5 * C.SLOT, zw, xd }; this.onLane = true; this.laneEase = 0.8; this.banner = { t: 2, text: 'SORTIE ' + ST.letters[x] }; this.emit('corner'); }
        if (P.exitChosen && !P.exitDone && p.z >= zw - 0.5 * C.SLOT) { const x = P.exitChosen, K = ST._xl(this._stLine.xd), N = x === ST.defaultExit ? true : w.cutAt(zw, ST.exits[x], 'cityRun'); P.exitDone = true;
          if (N) { w.extraOff = z => z < zw ? 0 : K; const U = 2.2 / 0.62; this.detour = { mallJoin: true, distNo: true, zCut: zw, xT: p.x, z0: zw, z1: zw, decided: true, joinBanner: 'SORTIE ' + ST.letters[x] }; this._stLine = null; if (N !== true && this.portal && this.portal.list) { for (const q of w.pieces) if (this.portal.seen) this.portal.seen.add(q.uid + '>' + N.uid); } w.extraOff = z => z < zw ? 0 : this.detour && this.detour.xT != null ? this.detour.xT : K; w.ver++; } } } }
    if (this.detour && !this.detour.stDone && !this.detour.mallJoin && !this.ride && (this.detour.up || this.detour.glass === true || this.detour.glass === 2 || this.detour.park) && !this.detour.land && !this.detour.down && typeof NEON_CORNER.STATION === 'object' && NEON_CORNER.STATION.ramp) {      // THE STATION's OPEN GLASS RAMPS (the user, 2026-11-28; NEON_CORNER.STATION.ramp): from the glass avenue (LEFT, to the left escalator E3) or the 2.8 m / 7 m ramps (RIGHT, to the right escalator E4), the way down into the metro station, close to where they pass above
      const C = NEON_CORNER, ST = C.STATION, d = this.detour, zS0 = d.dist ? d.zS : d.z1 - C.EXIT * C.SLOT, zB = zS0 - ST.ramp.start * C.SLOT, zCut = zS0 - ST.ramp.cut * C.SLOT, left = !!d.up || !!d.park, key = d.up ? 'A4' : d.park ? 'A5' : d.glass === 2 ? 'A12' : 'A11';
      if (!d.stPit) { if (p.z > zB - 6 * C.SLOT && p.z < zB) { if (!d.hintSt) { d.hintSt = true; this.banner = { t: 2.6, text: left ? 'STATION: PRESS LEFT FOR THE ESCALATOR' : 'STATION: PRESS RIGHT FOR THE ESCALATOR' }; }
          const yes = left ? (this.keys.left || this.tleft) : (this.keys.right || this.tright), no = left ? (this.keys.right || this.tright) : (this.keys.left || this.tleft); if (yes) d.wantSt = true; else if (no) d.wantSt = false; }
        if (prevZ < zB && p.z >= zB) { if (d.wantSt) { const d2 = Object.assign({}, d, { stPit: { z0: zB, n: ST.ramp.n, h: C.lift(d, zB), key }, distNo: true, zCutSt: zCut }); w.extraLift = z => C.lift(d2, z); w.extraOff = z => C.off(d2, z); w.ver++; this.detour = d2; this.banner = { t: 2.2, text: left ? 'ESCALATOR GAUCHE' : 'ESCALATOR DROIT' }; this.emit('corner'); } else d.stDone = true; } }
      else if (p.z > zCut - 7 * C.SLOT) { const d3 = this.detour, K = C.off(d3, zCut - 1), N = w.cutAt(zCut, ST.route(d3.stPit.key), 'cityRun');
        if (N) { w.extraOff = z => z < zCut ? C.off(d3, z) : K; this.detour = Object.assign({}, d3, { mallJoin: true, distNo: true, zCut, xT: 0, joinBanner: 'STATION MÉTRO' }); if (this.portal && this.portal.list) { this.portal.list = this.portal.list.filter(q => q.zIn < zCut - 400); if (this.portal.seen) for (const P of w.pieces) this.portal.seen.add(P.uid + '>' + N.uid); } w.ver++; } }
    }
    if (this.detour && this.detour.side && !this.detour.glass && !this.detour.land && !this.detour.walk && !this.detour.dist && !this.ride && typeof NEON_CORNER.DESC_Q === 'number' && !this.detour.mallJoin) {      // THE MALL's WAY DOWN (NEON_CORNER.DESC_Q): the back road ends at the yellow tunnel's mouth; the tunnel dives PIT_M m over PIT_N slots and the run goes straight on into the shopping centre, never stopping
      const C = NEON_CORNER, d = this.detour, zCut = d.z0 + (C.STREET + C.TUNNEL + C.ART + C.DESC_Q + C.PIT_N + 1) * C.SLOT, zE = zCut - 3 * C.SLOT;
      if (p.z > zE - (C.PIT_N + 3.5) * C.SLOT && p.z <= zCut) { const BL = this.bikeLane(zE - 5), on = !!(BL && (this.onLane || Math.abs(p.x - BL.c) < 2));
        if (on && !d.hintMall && p.z > zE - (C.PIT_N + 3.4) * C.SLOT && p.z < zE - (C.PIT_N + 1) * C.SLOT) { d.hintMall = true; this.banner = { t: 2.6, text: 'BIKE LANE ENDS: THE ROAD GOES DOWN' }; }
        if (on && !d.mallPit && p.z < zE) { const d2 = Object.assign({}, d, { mallPit: true }); w.extraLift = z => C.lift(d2, z); w.extraOff = z => C.off(d2, z); w.ver++; this.detour = d2; }      // (only a runner on the back road: the way down is dug for real, NEON_CORNER.lift; the side road's runners never see it)
        if (this.detour.mallPit && p.z > zCut - 7 * C.SLOT) {      // the pieces after the tunnel (the gallery of the shopping centre, the car park, the yellow tunnel, the underground city, the climb) are laid now, right after the tunnel's last slot
          const U = 2.2 / 0.62, xT = (C.backM(C.DESC_Q + C.PIT_N) - C.sideM(C.DESC_Q + C.PIT_N)) / U, d3 = this.detour, K = C.off(d3, zCut - 1) + xT, N = w.cutAt(zCut, C.STATION.route('A10', [{ seg: 'mallDescent' }, { seg: 'mallParking' }]), 'cityRun');
          if (N) { w.extraOff = z => z < zCut ? C.off(d3, z) : K; this.detour = Object.assign({}, d3, { mallJoin: true, distNo: true, zCut, xT }); if (this.portal && this.portal.list) { this.portal.list = this.portal.list.filter(q => q.zIn < zCut - 400); if (this.portal.seen) for (const P of w.pieces) this.portal.seen.add(P.uid + '>' + N.uid); } w.ver++; } }
      }
    }
    if (this.detour && this.detour.mallJoin && this.detour.zCut != null) {      // (the run crosses the tunnel's end: from here the runner is on the new road, which stands where the back road stood; later, with no old slot in view, the offsets are dropped: a plain translation)
      const C = NEON_CORNER, d = this.detour;
      if (!d.mallCrossed && p.z >= d.zCut) { d.mallCrossed = true; p.x -= d.xT; this.camRel -= d.xT; this.carryC = w.playerBand(p.z, p.x).c; this.onLane = false; this.laneEase = 0; this._bkT = null; this.mallDeep = true; this.banner = { t: 2.4, text: d.joinBanner || 'CENTRE COMMERCIAL' }; this.emit('corner'); }
      if (d.mallCrossed && p.z > d.zCut + 14 * C.SLOT) { this.detour = null; w.extraLift = null; w.extraOff = null; w.noRoad = null; w.ver++; this.mallDeep = false; }
    }
    if (this.detour && this.detour.dist && this.detour.zS != null && !this.detour.glass && !this.detour.land && !this.detour.walk && !this.detour.stPit && typeof NEON_CORNER.liftM === 'function') {      // THE LIFT TRACK (the user, 2026-11-25: the district is the hub of the circuits, each round construction a door): RIGHT pressed on the district's lane (or the avenue's right half) at its first slots takes the raised track to the first right quarter's LIFT ROTUNDA; at its door the lift goes down (Game.liftEnd)
      const C = NEON_CORNER, d = this.detour, zL = d.zS + C.LIFT_F0 * C.SLOT, zT = d.zS + C.LIFT_F1 * C.SLOT - C.LIFT_STOP * 10;
      if (!d.liftT && !d.askedLift && p.z >= d.zS && p.z < zL + C.SLOT) { const BL = this.bikeLane(p.z), b = w.bandsAt(p.z)[0], on = !!(BL && b && ((this.onLane && Math.abs(p.x - BL.c) < 0.3) || p.x > (b.lo + b.hi) / 2 + 0.3));
        if (on && p.z < zL) { if (!d.hintLift) { d.hintLift = true; this.banner = { t: 2.4, text: 'LIFT TOWER: PRESS RIGHT' }; }
          if (this.keys.right || this.tright) d.wantLift = true; else if (this.keys.left || this.tleft) d.wantLift = false; }
        if (prevZ < zL && p.z >= zL) { d.askedLift = true; if (d.wantLift && on) { d.liftT = true; this.onLane = true; this.laneEase = 0.8; this.banner = { t: 2, text: 'LIFT TOWER' }; this.emit('corner'); } } }
      if (d.liftT && !this.ride && p.z < zT && d.liftZ == null) d.liftZ = Math.max(p.z + 300, zL + 2 * C.SLOT);
      if (d.liftT && !this.ride) { while (d.liftZ != null && d.liftZ < zT - 60 && d.liftZ < p.z + 1500) { const z = d.liftZ, B = this.bikeLane(z), f = (z - d.zS) / C.SLOT; if (!B) break; for (let i = 0; i < 4; i++) { const b2 = this.bikeLane(z + i * 36); if (b2) w.items.push({ kind: 'coin', z: z + i * 36, x: b2.c, h: 12, tag: 'walk', wk: C.liftH((z + i * 36 - d.zS) / C.SLOT) }); } d.liftZ += 3 * C.SLOT; } }
      if (d.liftT && !this.ride && p.z >= zT) { p.z = zT; p.vx = 0; p.jy = 0; p.vy = 0; p.slide = 0; this.ride = { kind: 'down', t: 0, x: 0, y: 0, z: 0, only: true }; this.banner = { t: 2.2, text: 'LIFT: GOING DOWN' }; this.emit('corner'); }
    }
    if (this.detour && this.detour.side && (this.detour.glass === 3 || (!this.detour.glass && !this.detour.asked4)) && typeof NEON_CORNER.glass3M === 'function') {      // THE WALLED RAMP of the back road (NEON_CORNER.glass3W): its LEFT place climbs it, just after the roundabout, through the square tunnel
      const C = NEON_CORNER, U = 2.2 / 0.62, zQ = this.detour.z0 + (C.STREET + C.TUNNEL + C.ART) * C.SLOT, zC = zQ + C.G3Q * C.SLOT, zE = zQ + C.G3E * C.SLOT;
      if (!this.detour.glass && prevZ < zC && p.z >= zC) { const BL = this.bikeLane(zC);
        if (!(BL && BL.road != null && this.onLane && p.x < BL.road + 1.9 / U)) this.detour.asked4 = true;
        else { const d = Object.assign({}, this.detour, { asked2: true, asked4: true, glass: 3 }), dx = (C.glass3M(C.G3Q) - C.sideM(C.G3Q)) / U; d.zC = zC; d.zE3 = zE;
          if (C.DN) { const P = w.pieceAt(p.z), add = C.DN * C.SLOT, old = w.stretch(P, add);      // THE CENTRAL DISTRICT (src3d/env_district.js): the ramp lands on its avenue, DN slots straight on, on a road of its own length
            if (old !== null) { if (this.portal && this.portal.shift) this.portal.shift(old, add); d.z1 = zQ + (C.CANYON + C.DOWN + C.DN) * C.SLOT; w.noRoad = z => z > zQ && z < zE; } }
          w.items = w.items.filter(it => !(it.z >= zC && it.z <= zE && (OBST[it.kind] || it.kind === 'raceGate' || (it.kind === 'coin' && Math.abs(it.x) > 0.2))));
          w.extraLift = z => C.lift(d, z); w.extraOff = z => C.off(d, z); w.ver++; this.detour = d; p.x -= dx; this.camRel -= dx; this.onLane = false; this._bkT = null;      // (the road's centre is the ramp's line from here: the runner and the camera stay where they are)
          this.banner = { t: 1.6, text: 'GLASS RAMP' }; this.emit('corner'); } }
      else if (this.detour.glass === 3 && !C.DN && prevZ < zE && p.z >= zE) { const d = Object.assign({}, this.detour, { glass: null }), dx = (C.glass3M(C.G3E) - C.sideM(C.G3E)) / U;      // (out of the hall and back on the circuit: the side road's detour again)
        w.extraLift = null; w.extraOff = z => C.off(d, z); w.ver++; this.detour = d; p.x += dx; this.camRel += dx; this._bkT = null; }
    }
    if (this.detour && this.detour.side && !this.detour.land && (this.detour.glass >= 4 || (!this.detour.glass && !this.detour.asked5)) && typeof NEON_CORNER.mallO === 'function') {      // THE UNDERGROUND MALL (NEON_CORNER.mallO, src3d/env_mall.js): the side road's LEFT place turns onto the forecourt (MQ); there LEFT keeps the mall's road, RIGHT takes the trucks' tunnel under it
      const C = NEON_CORNER, U = 2.2 / 0.62, zQ = this.detour.z0 + (C.STREET + C.TUNNEL + C.ART) * C.SLOT, zM = zQ + C.MQ * C.SLOT, zD = zQ + C.MD * C.SLOT, zX = zQ + (C.ML1 + 0.5) * C.SLOT, L = this.keys.left || this.tleft, R = this.keys.right || this.tright;
      if (!this.detour.glass && prevZ < zM && p.z >= zM) { const dx = p.x - w.playerBand(zM, p.x).c;
        if (!(!this.onLane && (dx < -LANE_W * 0.3 || (dx < 0 && L)))) this.detour.asked5 = true;
        else { const d = Object.assign({}, this.detour, { asked2: true, asked4: true, asked5: true, glass: 4, zC: zM, zE3: zX });
          w.items = w.items.filter(it => !(it.z >= zM && it.z <= zX && (OBST[it.kind] || it.kind === 'raceGate' || (it.kind === 'coin' && Math.abs(it.x) > 0.2))));
          w.extraLift = z => C.lift(d, z); w.extraOff = z => C.off(d, z); w.ver++; this.detour = d; this.onLane = false; this._bkT = null; this.banner = { t: 1.6, text: 'CENTRE COMMERCIAL' }; this.emit('corner'); } }
      else if (this.detour.glass >= 4 && p.z < zD - 0.3 * C.SLOT && (L || R) && (R ? 5 : 4) !== this.detour.glass) { const want = R ? 5 : 4, qf = (p.z - zQ) / C.SLOT, dx = (C.mallO(want, qf) - C.mallO(this.detour.glass, qf)) / U, d = Object.assign({}, this.detour, { glass: want });      // (on the forecourt, before the dividing wall's ramps: the other road)
        w.extraLift = z => C.lift(d, z); w.extraOff = z => C.off(d, z); w.ver++; this.detour = d; p.x -= dx; this.camRel -= dx; this._bkT = null; this.banner = { t: 1.6, text: want === 5 ? 'TUNNEL CAMIONS' : 'CENTRE COMMERCIAL' }; this.emit('corner'); }
      else if (this.detour.glass >= 4 && prevZ < zX && p.z >= zX) { const zL = zQ + C.LQ * C.SLOT, zE = zQ + C.G3E * C.SLOT;      // (out of the walled court, on the new land's road: its way from here, to the Central District)
        const d = Object.assign({}, this.detour, { decided: true, up: false, down: false, asked: true, asked2: true, asked4: true, side: true, glass: 3, land: true, zC: zL, zE3: zL, zG: zQ, zLE: zE - 2 * C.SLOT });
        d.z1 = zQ + (C.CANYON + C.DOWN + C.EXIT) * C.SLOT;
        if (C.DN) { const P = w.pieceAt(p.z), add = C.DN * C.SLOT, old = w.stretch(P, add); if (old !== null) { if (this.portal && this.portal.shift) this.portal.shift(old, add); d.z1 = zQ + (C.CANYON + C.DOWN + C.DN) * C.SLOT; } }
        w.noRoad = z => z > zL && z < zE; w.extraLift = null; w.extraOff = z => C.off(d, z); w.ver++; this.detour = d; }
    }
    if (this.detour && this.detour.side && (this.detour.glass === 2 || this.detour.glass === 'N') && typeof NEON_CORNER.LPX === 'number') {      // THE HIGH LOOP (NEON_CORNER.TOUR): the lift of the square tunnel up to it and its grand tour (rideStep); then the 11 m glass track, down to the circuit
      const C = NEON_CORNER, d0 = this.detour, zQ = d0.z0 + (C.STREET + C.TUNNEL + C.ART) * C.SLOT, R = this.keys.right || this.tright, L = this.keys.left || this.tleft, at = q => zQ + q * C.SLOT, cross = q => prevZ < at(q) && p.z >= at(q);
      if (d0.glass === 2 && !d0.askedL) {
        if (cross(C.LPIN - 3)) this.banner = { t: 2.4, text: 'ASCENSEUR : DROITE' };
        if (p.z > at(C.LPIN - 3) && p.z < at(C.LPIN)) { if (R) { if (!d0.wantL) this.banner = { t: 1.4, text: 'ASCENSEUR' }; d0.wantL = true; } else if (L) d0.wantL = false; }
        if (cross(C.LPIN)) { if (!d0.wantL) d0.askedL = true; else { p.z = at(C.LPIN); this.ride = { kind: 'up', t: 0, x: 0, y: 0 }; this.emit('corner'); } }
      } else if (d0.glass === 'N' && p.z >= at(C.NEND)) { const d = Object.assign({}, d0, { glass: null }); w.extraLift = null; w.extraOff = z => C.off(d, z); w.ver++; this.detour = d; }      // (on the circuit again: the side road's detour from here)
    }
    if (this.detour && this.detour.decided && !this.detour.dist && !this.detour.distNo && !this.detour.land && !(this.detour.glass >= 3) && this.detour.glass !== 'L' && !this.ride && typeof NEON_CORNER !== 'undefined' && NEON_CORNER.DN) {      // THE CENTRAL DISTRICT for every way (the user, 2026-11-22: "je veux que la suite de toutes ces connexions va au district 1400"): the glass avenue, the underground tunnel, the car park, the side road and its glass ramps no longer end in the short tunnel back: 20 slots before it (every choice is made by then) the district's avenue is laid straight on in its place
      const C = NEON_CORNER, zS = this.detour.z1 - C.EXIT * C.SLOT;
      if (p.z >= zS - 20 * C.SLOT && p.z < zS) { const P = w.pieceAt(p.z), add = C.DN * C.SLOT, old = w.stretch(P, add);
        if (old !== null) { if (this.portal && this.portal.shift) this.portal.shift(old, add); const d = Object.assign({}, this.detour, { dist: true, zS, z1: zS + add }); if (w.extraOff) w.extraOff = z => C.off(d, z); if (w.extraLift) w.extraLift = z => C.lift(d, z); w.ver++; this.detour = d; }
        else { this.detour.distNo = true; w.ver++; } }
    }
    if (this.detour && this.detour.decided && (this.detourSweep = (this.detourSweep || 0) + 1) % 20 === 0) {      // (items the world builds later along the glass route or the underground tunnel: the same rule as at the choice)
      const C = NEON_CORNER, up = this.detour.up, a = this.detour.z0 + (C.STREET + C.TUNNEL + C.ART - C.UP) * C.SLOT + (up ? 0 : (C.UP - (this.detour.park || this.detour.side ? C.PIN : 0)) * C.SLOT), b2 = this.detour.park || this.detour.side ? this.detour.zG : this.detour.z1;      // (the car park's way: the circuit on the ground keeps its obstacles after the slip road)
      const gone = it => it.z >= a && it.z <= b2 && (OBST[it.kind] || it.kind === 'raceGate' || (up && it.kind === 'coin' && Math.abs(it.x) > 0.2));
      if (w.items.some(gone)) w.items = w.items.filter(it => !gone(it));
      if (this.detour.glass) { const zC = this.detour.zC, zE = this.detour.glass === 3 ? this.detour.zE3 : this.detour.dist ? this.detour.z1 : this.detour.z1 - C.EXIT * C.SLOT, g2 = it => it.z >= zC && it.z <= zE && (OBST[it.kind] || it.kind === 'raceGate' || (it.kind === 'coin' && Math.abs(it.x) > 0.2)); if (w.items.some(g2)) w.items = w.items.filter(it => !g2(it)); }
    }
    if (this.detour && p.z > this.detour.z1) { this.detour = null; w.extraLift = null; w.noRoad = null; if (w.extraOff) { w.extraOff = null; w.ver++; } }      // out of the tunnel: back on the neon street
    { const P0 = w.pieceAt(p.z); this.kartRide = !!(P0 && (P0.id === 'shipTunnel' || P0.id === 'spiralTube') && this.state === 'play');      // THE KART's OWN VEHICLE under the runner from the very start of the ship tunnel (Renderer3D, the user's hover vehicle): the race then takes it up
    }
    { const P = w.pieceAt(p.z); if (P && P.id === 'shipTunnel' && !P.boarded && NEON_CORNER.SHIP.kartSlot != null && p.z >= P.z1 - (NEON_CORNER.SHIP.tube - NEON_CORNER.SHIP.kartSlot - 0.5) * NEON_CORNER.SLOT) { P.boarded = true; this.kartBoard = true; this.riding = false; this.banner = { t: 2.2, text: 'KART' }; this.emit('corner'); }
      if (P && P.id === 'shipTunnel' && !P.raceGo && this.state === 'play' && p.z >= P.z1 - NEON_CORNER.SHIP.tube * NEON_CORNER.SLOT) {      // THE SHIP TUNNEL leads to the KART CIRCUIT's lower zone (under Saturn): its tunnel in the right lane, towards the ship hall, the particle portal and the rings (the user, 2026-11-29)
        P.raceGo = true; this.kartBoard = false; this.kartNow = true; this.kartStart = 'arch'; this.beginRace(null); const R = this.race; if (R && R.kart) { R.menu = false; R.intro = 0; R.cd = 0; R.t = Math.max(R.t || 0, 60); R.venue = true; R.botsStep(0); this.banner = { t: 2.4, text: 'SOUS SATURNE' }; } } }
    this.steer(dt);
    { const P = w.pieceAt(p.z), SPI = typeof NEON_CORNER === 'object' && NEON_CORNER.SPIRAL; this.freeFly = !!(P && P.id === 'spiralTube' && SPI && this.state === 'play');      // THE SPIRAL TUBE: the player FLIES anywhere in the tube (the user: "il peut bouger partout"): left / right and up / down (the jump and slide keys), kept inside the tube's circle; the obstacles hang at any place
      if (this.freeFly) { const F = SPI.fly, UX = 2.2 / 0.62, dir = (this.keys.right || this.tright ? 1 : 0) - (this.keys.left || this.tleft ? 1 : 0), vy = (this.pedal('jump') ? 1 : 0) - (this.pedal('slide') ? 1 : 0); this._fx = (this._fx == null ? p.x * UX : this._fx) + dir * F.speedX * dt; this._fy = Math.max(0, (this._fy || 0) + vy * F.speedY * dt);
        const cy = SPI.cy, rr = F.r; let hy = this._fy + 0.9 - cy; const d = Math.hypot(this._fx, hy); if (d > rr) { this._fx *= rr / d; hy *= rr / d; this._fy = hy + cy - 0.9; } if (this._fy < 0.2 - 0.9 + 0.9 && false) this._fy = 0;
        p.x = this._fx / UX; p.vx = 0; p.jy = this._fy / 0.075; p.vy = 0; const zr = p.z - P.z0, xm = this._fx, ym = this._fy + 0.9; for (const o of SPI.obs()) if (Math.abs(zr - o.z) < 14 && Math.hypot(xm - o.xm, ym - o.ym) < SPI.size * 0.42) { this.die({ kind: 'spiral', x: p.x, z: p.z }); break; } } else { this._fx = null; this._fy = 0; } }      // THE SPIRAL TUBE's obstacles: the small pink spiral tunnel across a lane
    { const P = w.pieceAt(p.z), PA = typeof NEON_CORNER === 'object' && NEON_CORNER.PALACE;      // THE PALACE RUN: the road is a void, only the start pad, the spiral platforms and the end island hold the runner: grounded over the void for 0.08 s = a fall
      if (P && P.seg && P.seg.voidRoad && PA && !P.coinsDone) { P.coinsDone = true; for (const d of PA.discs()) for (let c = 0; c < PA.coins; c++) w.items.push({ kind: 'coin', z: P.z0 + d.z + (c - (PA.coins - 1) / 2) * 35, x: d.lane, h: 12, tag: 'palace' }); }      // (3 coins on each platform)
      if (P && P.seg && P.seg.voidRoad && PA && this.state === 'play') { const zr0 = p.z - P.z0; if (!P.hintV0 && zr0 > 20) { P.hintV0 = true; this.banner = { t: 2.4, text: 'LE VIDE: SAUTEZ DE SPIRALE EN SPIRALE' }; } if (!P.hintV1 && zr0 > PA.pad * 10 - 150) { P.hintV1 = true; this.banner = { t: 1.8, text: 'ATTENTION: LE VIDE COMMENCE ICI' }; } const on = PA.onSolid(p.z - P.z0, p.x); this.onDiscH = on && zr0 >= PA.pad * 10 ? PA.H : 0; if (p.jy > 0.02 || on) this.voidT = 0; else { this.voidT = (this.voidT || 0) + dt; if (this.voidT > 0.08) { this.voidT = 0; this.die({ kind: 'void', x: p.x, z: p.z }); } } } else { this.voidT = 0; this.onDiscH = 0; } }
    if (this.jumpBuf > 0) { // jump starts on the ground, cancels a slide; a press just before landing is kept briefly
      this.jumpBuf -= dt;
      if (p.jy === 0 && !this.freeFly) { p.slide = 0; p.vy = JUMP_V * (this.riding && this.vehicle === 'bike' ? 0.92 : 1); p.jy = 0.01; this.jumpBuf = 0; this.emit('jump'); }      // (the e-bike is heavier: a lower jump)
    }
    if (p.jy > 0 && !this.freeFly) { p.vy -= GRAV * dt; p.jy += p.vy * dt; if (p.jy <= 0) { p.jy = 0; p.vy = 0; this.emit('land'); this.landTrick(); } }
    this.grindStep(dt);
    if (this.trick) this.trick.t += dt; if (this.olliePop) { this.olliePop.t += dt; if (this.olliePop.t > 0.5) this.olliePop = null; }
    if (p.slide > 0) p.slide = Math.max(0, p.slide - dt);
    this.dust(dt);
    w.extend(p.z);
    if (Math.floor(p.z / 100) !== Math.floor(prevZ / 100)) w.prune(p.z);
    if (this.portal) this.portal.update(this, prevZ);                                                 // the doors crossed this step, and the light of the journey
    if (this.r.supportsScene) { const P = w.pieceAt(p.z); if (P && P.type === 'seg' && P.seg.scene && !P.sceneDone && p.z >= P.z0 + P.seg.scene.at) { this.beginScene(P); return; } }   // the station: the cutscene (only in a front end that can show it)

    if (this.raceNow) { this.raceNow = false; this.beginRace(null); return; }
    const top = p.slide > 0 ? 8 : 24;
    if (pk && pk.t.magnet > 0) pk.pull(w.items, dt);
    for (const it of w.items) {
      if (it.taken || it.z < prevZ - 10 || it.z > p.z + 10) continue;
      const dx = Math.abs(it.x - p.x);
      if (it.kind === 'raceGate') { if (dx < 0.5 && it.z > prevZ - 12 && it.z < p.z + 12 && this.r.supportsRace && (this.raceTest || typeof navigator === 'undefined' || !navigator.webdriver)) { this.beginRace(it); return; } continue; }                // the sphere: the way into the race zone (automated browsers run through it unless a test sets g.raceTest: the bots of the other tests must not be taken off the road)
      if (it.kind === 'coin') {
        if (dx < 0.2 && it.z > prevZ - 9 && it.z < p.z + 9 && p.jy < it.h + 6 && p.jy + top > it.h - 6) {
          it.taken = true; this.coins++; this.coinPulse = 0.2;
          this.onCoin(it); if (pk) pk.coin();
        }
      } else if (pk && PICKUPS[it.kind]) {                                          // shards, waymarks and the three power-ups: the same box as a coin, taken once
        if (dx < 0.2 && it.z > prevZ - 9 && it.z < p.z + 9 && p.jy < it.h + 6 && p.jy + top > it.h - 6) { it.taken = true; pk.pickup(it); }
      } else if (it.kind !== 'prop') {
        const o = OBST[it.kind];
        if (dx < o.hw + P_HW && it.z > prevZ - 8 && it.z < p.z + 8 && p.jy < o.y1 && p.jy + top > o.y0) { if (pk && pk.absorb(it)) continue; this.die(it); return; }   // the aura takes one hit and destroys that hazard
        if (pk && it.z <= p.z) pk.passed(it, o, dx, top);                           // past the runner without a hit: near miss, sequence bonus, dash count (once per hazard)
      }
    }
  }

  // THE RACE ZONE (3D build): the sphere in a zone opens a race against the robot's magnetic car (rules: src/race.js, scene: src3d/race3d.js). One sphere in each zone, used up when entered; a lost race throws the player
  // straight back onto the road (the robot crossed first), a won one pays a bonus; the rare tokens picked up on the way are kept at once (this.rare, saved on the device).
  beginRace(gate) {
    if (!this.r.supportsRace || typeof Race === 'undefined' || this.state !== 'play') return;
    if (gate) gate.taken = true;
    const R = this.race = new Race(((Game.runSeed() || 0) + (++this.raceN) * 977) % 100000 + 1, (gate && gate.kart) || this.kartNow ? { kart: true, len: KART.HONOUR ? KART.FIN : KART.LEN } : null); this.kartNow = false; if (R.kart) R.menu = true;
    { const st = this.kartStart || (R.kart && typeof location !== 'undefined' && (location.search.match(/[?&]start=(tunnel|tour5|arch)\b/) || [])[1]); this.kartStart = null;      // ?zone=kart&start=tunnel: open just before the gate at the end of lap 3 (to test the tunnel without racing three laps); start=tour5: at the start of the last, all-glass lap
      if (st) { R.p.s = st === 'tunnel' ? KART.GATE_S - 300 : st === 'arch' ? KART.PORT_A - 180 : (KART.LAPS - 1) * KART.LAP + 5; R.p.lane = st === 'arch' ? 1 : -1; R.p.x = st === 'arch' ? RACE.LANE_M : -RACE.LANE_M;      /* (start=arch: the tunnel, in the right lane, 180 m before the particle portal's arch in the ship hall) */ R.t = 60; R.bots.forEach((b, i) => { b.s = R.p.s - 40 - i * 25; }); R.items = R.items.filter(it => it.s > R.p.s + 30 || it.s < R.p.s - 400); } } R.cd = 3.2; this.state = 'race'; this.riding = false; this.scooterHint = null; this.keys = {}; this.releaseTouch(); this.rl = this.rr = false;
    this.emit('start');
  }
  raceStep(dt) {
    const R = this.race; if (!R) { this.state = 'play'; return; }
    if (R.menu || R.hold) { this.laneQ = 0; return; } if (R.intro > 0) { R.intro -= dt; this.laneQ = 0; return; }                                                                 // (the kart's quick menu is open: nothing moves until a choice)
    if (R.cd > 0) { R.cd -= dt; this.laneQ = 0; return; }
    if (R.kart && R.honour) {                                                                           // THE HONOUR LAP: the lift, then free driving on the hall's floor (the rules in Race.honourStep)
      const lq = this.laneQ || 0, hl = this.keys.left || Object.values(this.held).includes('left'), hr = this.keys.right || Object.values(this.held).includes('right'); this.laneQ = 0;
      R.honourStep(Math.min(dt, 0.05), { steer: (hr ? 1 : 0) - (hl ? 1 : 0), flick: Math.max(-1, Math.min(1, lq)), accel: this.pedal('jump'), brake: this.pedal('slide'), exit: !!this.honourExit }); this.honourExit = false;
      if (R.honour.over) this.endRace(); return; }
    const lane = R.p.lane + Math.max(-1, Math.min(1, this.laneQ || 0)); this.laneQ = 0;
    R.step(Math.min(dt, 0.05), { lane, accel: this.pedal('jump'), brake: this.pedal('slide') });
    for (const ev of R.events.splice(0)) {
      if (ev.e === 'rare') { this.rare++; try { localStorage.setItem('wf.rare', String(this.rare)); } catch (e) {} this.emit('coin'); }
      else if (ev.e === 'spiral') this.emit('coin'); else if (ev.e === 'jump') this.emit('jump'); else if (ev.e === 'hit' || ev.e === 'ring') this.emit('land');
    }
    if (R.done && R.fin > 2.8) this.endRace();
  }
  kartChoose(id) {                                                                         // the kart quick menu: the camera behind, the Saturn view, or VR (the headset, then the camera behind)
    const R = this.race; if (!R || !R.menu) return;
    if (id === 'vr') { const X = this.r.xr; if (!(X && X.button)) return; try { X.enter(); } catch (e) {} this.kartCam = 0; }
    else this.kartCam = id === 'saturn' ? 1 : 0;
    R.menu = false; R.intro = R.kart ? 7 : 0; this.emit('start');      // (the kart: a 7 s flyover first - the sphere, the roundabout, the gate - any key or tap skips it)
  }
  endRace() {
    const R = this.race; if (R && R.result === 'win') this.coins += 30;
    this.race = null; this.state = 'play'; this.fadeIn = 0.6; this.p.speed = BASE_SPEED; this.p.x = this.world.playerBand(this.p.z, this.p.x).c || this.p.x; this.keys = {};
  }

  // free steering across the road, the junction choice, and keeping the runner on its road
  steer(dt) {
    const w = this.world, p = this.p;
    const dir = (this.keys.right || this.tright ? 1 : 0) - (this.keys.left || this.tleft ? 1 : 0);
    const vp = w.pieceAt(p.z); let lanes = 0, lc = 0;
    if ((w.extraLift && w.extraLift(p.z) > 1) || (this.detour && this.detour.glass === 3 && !(this.detour.land && p.z < this.detour.zLE)) || (this.detour && this.detour.glass >= 4) || (this.detour && this.detour.stPit)) { lanes = 1; lc = w.playerBand(p.z, p.x).c; }      // THE GLASS RAMPS (up and down, NEON_CORNER): one lane, narrower than the circuit, like the ramps of a motorway
    else if (vp && vp.type === 'seg') lanes = vp.seg.lanes || 0; else if (vp && vp.type === 'fork' && vp.choice) { lanes = w.track.segments[vp.fork[vp.choice].route].lanes || 0; lc = w.playerBand(p.z, p.x).c; }       // (on a chosen road of a junction the places are those of that road)
    if (lanes) {                                   // VIC, the narrow streets: only TWO places, the left half and the right half of the street (lane +-0.28), or ONE in the alley: a key sends the runner to that half, it stays there until the other key
      if (dir) this.lane2 = dir; else if (!this.lane2) this.lane2 = p.x < lc ? -1 : 1;
      const tx = lc + (lanes === 1 ? 0 : this.lane2 * 0.28), nx = p.x + (tx - p.x) * Math.min(1, dt * 15); p.vx = dt > 0 ? (nx - p.x) / dt : 0; p.x = nx;
    } else {
      this.lane2 = 0; p.vx += (dir * STEER - p.vx) * Math.min(1, dt * 14);
      p.x += p.vx * dt;
    }
    // junction: the choice is only read inside the prompt window, and locks when the junction line is crossed
    const F = w.openFork();
    this.prompt = null;
    if (F && p.z > F.z0 - PROMPT_DIST) {
      if (dir && p.z < F.z0) this.lean = dir;
      if (p.z >= F.z0) {
        const side = this.preview();
        w.commit(F, side); this.emit('choose');
        this.kick = { t: 0, side: side === 'left' ? -1 : 1 };
        this.banner = { t: 2.2, text: w.track.segments[F.fork[side].route].name };
        this.lean = 0;
      } else { this.prompt = { fork: F.fork, sel: this.preview() }; if (!this._hadPrompt) this.emit('prompt'); }
    }
    this._hadPrompt = !!this.prompt;
    // once a road has been picked, ease the runner onto that road's side for the last stretch before the junction line,
    // so it never has to cut across the widening gap at the fork's tip (only while no steering key is held)
    if (F && this.lean && !dir && p.z < F.z0 && p.z > F.z0 - GUIDE_DIST) p.x += ((this.lean < 0 ? -0.45 : 0.45) - p.x) * Math.min(1, dt * 4);
    // carry the runner along with the road's centre line (diverge / merge) so they stay put on screen;
    // a sudden jump in that centre (the moment the choice locks) is eased by the clamp below instead
    const c0 = w.playerBand(p.z, p.x).c;
    if (Math.abs(c0 - this.carryC) < 0.2) p.x += c0 - this.carryC;
    this.carryC = c0;
    let cx = w.clampX(p.x, p.z); const pc = w.pieceAt(p.z);
    // THE BIKE LANE (the user, 2026-11-18): where the road has a bike lane on its right (the coast, the island: the coastBike strip of the scenery), a runner on the e-bike or the scooter can ride
    // it, but only gets on (or off) it at an ENTRANCE (a lowered kerb every 240 m, 24 m long): a missed entrance waits for the next one; on foot or on the skateboard, never. The lane is clear.
    if (this.detour && this.detour.walk && typeof NEON_CORNER !== 'undefined' && NEON_CORNER.WALK_J0) {      // THE WALK's PROMENADE (2026-11-24): coins all along, now and then a low barrier to jump or a banner to slide under (the deck is one place wide: no way round). Laid 170 m ahead of the runner, on the deck (it.wk: its height, metres)
      const C = NEON_CORNER, d = this.detour, q0 = d.z0 + (C.STREET + C.TUNNEL + C.ART) * C.SLOT, zE = q0 + (C.CANYON + C.DOWN + C.WALK_J0 - 1) * C.SLOT; if (d.wkZ == null) { d.wkZ = Math.max(p.z + 600, q0 + (C.CANYON + 1.5) * C.SLOT); d.wkN = 0; }
      while (d.wkZ < zE && d.wkZ < p.z + 1700) { const z = d.wkZ, n = d.wkN, B = this.bikeLane(z + 160); if (!B) break; const at = (kind, dz, h) => { const b = this.bikeLane(z + dz); if (b) w.items.push({ kind, z: z + dz, x: b.c, h, tag: 'walk', wk: C.walkH((z + dz - q0) / C.SLOT) }); };
        if (n % 6 === 2) { at('barrier', 160, 12); for (const [dz, h] of [[80, 12], [125, 22], [160, 30], [195, 22], [240, 12]]) at('coin', dz, h); }
        else if (n % 6 === 5) { at('over', 160, 12); for (const dz of [0, 80, 240, 320]) at('coin', dz, 12); }
        else for (let i = 0; i < 5; i++) at('coin', i * 40, 12);
        d.wkZ += 3 * C.SLOT; d.wkN++; } }
    const BL = this.bikeLane(p.z), onVeh = this.riding && (this.vehicle === 'bike' || this.vehicle === 'scooter');
    if (BL && (onVeh || BL.any) && (this.onLane || BL.entry)) {
      const b = w.bandsAt(p.z)[0]; let lo = BL.entry ? b.lo + 0.12 : BL.road != null ? BL.road : BL.c - 0.05, hi = BL.c + 0.05;
      if (BL.roadHi != null && !BL.entry) { if (p.x > (BL.roadHi + BL.c) / 2) lo = BL.c - 0.05; else hi = BL.roadHi; }      // (under the station the lane and the road are apart, its legs between them: no crossing there)     // at an entrance: anywhere from the road to the lane; between two: kept in the lane
      cx = Math.min(hi, Math.max(lo, p.x));
      if (BL.road != null && !BL.entry && !dir) { const U = 2.2 / 0.62, R = BL.road + (3.8 - 1.2 * NEON_CORNER.dipK((p.z - this.detour.z0) / NEON_CORNER.SLOT - NEON_CORNER.STREET - NEON_CORNER.TUNNEL - NEON_CORNER.ART)) / U,      // THE BACK ROAD's two places (the user, 2026-11-21): its left side and its right side, and the lane beyond: hands off, the runner settles on the nearest
          tx = cx > (R + BL.c) / 2 ? BL.c : cx > (BL.road + R) / 2 ? R : BL.road, was = this._bkT; this._bkT = tx; cx = was != null && Math.abs(was - cx) < 0.06 && Math.abs(tx - was) < 0.3 ? tx : cx + (tx - cx) * Math.min(1, dt * 5); p.vx = 0; } else this._bkT = null;      // (once settled it is carried along with its place, through the bends)
      const was = this.onLane; this.onLane = cx > BL.edge + 0.08; if (this.onLane !== was) { this.banner = { t: 1.4, text: this.onLane ? 'BIKE LANE' : 'BACK ON THE ROAD' }; this.emit('choose'); }
    } else if (this.onLane) { this.onLane = false; this.laneEase = 0.6; }                                                    // (the lane ends, or the runner got off the vehicle: back onto the road, eased by the clamp)
    // ease onto the chosen road at the start of the junction, hard clamp everywhere else
    if (pc.type === 'fork' && p.z < pc.z0 + 120) p.x += (cx - p.x) * Math.min(1, dt * 14); else if (this.laneEase > 0) { this.laneEase -= dt; p.x += (cx - p.x) * Math.min(1, dt * 8); } else p.x = cx;
  }

  // running dust on the road, drifting leaves in the forest (1px specks, a handful per second)
  dust(dt) {
    const p = this.p;
    this.dustT -= dt;
    if (this.dustT <= 0 && p.jy === 0) {
      this.dustT = p.slide > 0 ? 0.04 : 0.12;
      const leaf = this.canopy > 0.3, sxp = 160 + (p.x - this.camX) * LPX * S20;
      this.fx.push({ x: sxp - 3 + (Math.random() * 6 | 0), y: 157, vx: -10 + (Math.random() * 20 | 0), vy: leaf ? -16 : -10, gy: leaf ? 30 : 4, t: leaf ? 0.5 : 0.3,
                     col: leaf ? (Math.random() < 0.5 ? C.moss : C.amberD) : C.sandD, s: 1 });
    }
  }
  onCoin(it) {
    this.emit('coin');
    if (this.r.onCoin) this.r.onCoin(this, it);                  // 3D front end shows its own pickup effect
    const cxp = 160 + (it.x - this.camX) * LPX * S20;
    this.burst(cxp, 159 - it.h, [C.amberL, C.amber, C.bone], 6, 55, 0.35);
    this.fx.push({ x: cxp - 4, y: 150 - it.h, vx: 0, vy: -34, gy: 0, t: 0.55, col: C.amberL, txt: '+1' });
  }
  onDie() { if (this.r.onDie) this.r.onDie(this); this.burst(160 + (this.p.x - this.camX) * LPX * S20, 140, [C.earth, C.earthD, C.amberL, C.burgL, C.bone], 12, 90, 0.6); }

  // die(hit): `hit` = the hazard that ended the run (kept in `killer`; the 3D build shows a crate (the VORTEX) absorbing the runner instead of a crash: Renderer3D.supportsAbsorb)
  die(hit) {
    const bn = hit ? this.world.bandNear(hit.z, hit.x) : null;                       // (a cheese cart on the upper circuit of Utrecht is a plain crash: the vortex only takes you on the ground and on the water)
    this.killer = hit ? { kind: hit.kind, x: hit.x, z: hit.z, it: hit, street: !!(bn && bn.quay) } : null; const absorb = !!(this.killer && this.killer.kind === 'crate' && !this.killer.street && this.r.supportsAbsorb);
    this.releaseTouch();
    if (this.touch && navigator.vibrate) navigator.vibrate(60);
    if (this.pk) this.pk.onDie();
    this.state = 'over'; this.flash = 0.25; this.shake = absorb ? 0.12 : 0.35; this.overT = 0; this.overDelay = absorb ? 0.85 : 0.5; this.jumpBuf = 0;      // (the panel and the restart wait for the vortex to finish absorbing the runner)
    this.emit('crash', absorb ? 'vortex' : undefined); this.onDie();
    const s = this.score();
    if (s > this.best) { this.best = s; try { localStorage.setItem('wayfarer.best', s); } catch (e) {} }
  }
}

