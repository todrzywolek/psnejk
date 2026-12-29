/* Wspólny silnik prototypów: scena, sterowanie dotykiem, dźwięk, labirynty, efekty. */
const Core = (() => {
  const T = THREE, $ = s => document.querySelector(s), rnd = (a = 1, b = 0) => b + Math.random() * (a - b), pick = a => a[Math.random() * a.length | 0];
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mod = (a, n) => ((a % n) + n) % n;
  const DIRS = [[0, -1], [-1, 0], [0, 1], [1, 0]];
  const store = (id, def) => { const k = 'psnejk-' + id; let v = def; try { v = { ...def, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch {} return { v, save() { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } }; };
  const buzz = p => { try { navigator.vibrate?.(p); } catch {} };
  const back = () => parent !== window ? parent.postMessage('psnejk-back', '*') : location.href = 'index.html';

  // ---------- scena ----------
  function engine({ bg = '#88ccdd', fov = 38, shadow = 14 } = {}) {
    const canvas = $('#c'), renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    let pr = Math.min(devicePixelRatio || 1, 2);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    const scene = new T.Scene(); scene.background = new T.Color(bg);
    const cam = new T.PerspectiveCamera(fov, 1, .1, 200), hemi = new T.HemisphereLight('#ffffff', '#c9b39a', 1.75), sun = new T.DirectionalLight('#fff3df', 2.15);
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -shadow, right: shadow, top: shadow, bottom: -shadow, near: 1, far: 60 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;
    scene.add(hemi, sun, sun.target);
    const e = { scene, cam, hemi, sun, renderer, pos: new T.Vector3(0, 10, 10), look: new T.Vector3(), shake: 0, slow: 0, onresize: null, w: 1, h: 1,
      sunAt(x, z) { sun.position.set(x - 7, 18, z + 6); sun.target.position.set(x, 0, z); },
      project(v) { const p = v.clone().project(cam); return [(p.x + 1) / 2 * e.w, (1 - p.y) / 2 * e.h]; },
      run(fn) {
        let last = performance.now(), acc = 0, n = 0;
        const loop = now => {
          requestAnimationFrame(loop);
          const raw = (now - last) / 1000; last = now; let dt = Math.min(.04, raw);
          // na słabszym telefonie zmniejszamy rozdzielczość zamiast gubić klatki
          if (raw < .2) { acc += raw; if (++n === 90) { if (acc / n > .024 && pr > 1) { pr = Math.max(1, pr - .35); size(); } acc = n = 0; } }
          if (e.slow > 0) { e.slow -= dt; dt *= .12; }
          fn(dt, now / 1000);
          cam.position.copy(e.pos); if (e.shake > 0) { e.shake = Math.max(0, e.shake - raw * 1.6); const k = e.shake * .5; cam.position.x += rnd(k, -k); cam.position.y += rnd(k, -k); }
          cam.lookAt(e.look); renderer.render(scene, cam);
        };
        requestAnimationFrame(loop);
        // do testów: przewija grę bez rysowania
        e.sim = (sec, each) => { for (let i = 0, t = performance.now() / 1000; i < sec * 60; i++) { if (each?.() === false) return i / 60; fn(1 / 60, t + i / 60); } return sec; };
      } };
    const size = () => { e.w = innerWidth; e.h = innerHeight; renderer.setPixelRatio(pr); renderer.setSize(e.w, e.h, false); cam.aspect = e.w / e.h; cam.updateProjectionMatrix(); e.onresize?.(); };
    addEventListener('resize', size); size(); e.size = size; e.sunAt(0, 0);
    return e;
  }
  // najmniejsza odległość kamery, przy której wszystkie punkty mieszczą się między górnym a dolnym paskiem
  function fit(e, dir, pts, top, bot) {
    const d = dir.clone().normalize(), c = new T.Vector3(); pts.forEach(p => c.add(p)); c.divideScalar(pts.length);
    const cam = e.cam.clone(), yT = 1 - 2 * top / e.h, yB = -1 + 2 * bot / e.h, v = new T.Vector3(); let best;
    for (let dist = 6; dist < 90; dist += .25) {
      let lo = Infinity, hi = -Infinity, x = 0;
      cam.position.copy(c).addScaledVector(d, dist); cam.lookAt(c); cam.updateMatrixWorld();
      for (const p of pts) { v.copy(p).project(cam); lo = Math.min(lo, v.y); hi = Math.max(hi, v.y); x = Math.max(x, Math.abs(v.x)); }
      if (x < .985 && hi - lo < yT - yB) {
        const mid = (yT + yB) / 2 - (hi + lo) / 2, up = new T.Vector3(0, 1, 0).applyQuaternion(cam.quaternion), sh = -mid * dist * Math.tan(cam.fov * Math.PI / 360);
        best = { pos: cam.position.clone().addScaledVector(up, sh), look: c.clone().addScaledVector(up, sh) }; break;
      }
    }
    return best;
  }

  // ---------- sterowanie: przeciągnięcie palcem albo strzałki ----------
  function input(onDir, onKey) {
    let id = null, x = 0, y = 0;
    const el = $('#c'), G = 18;
    el.addEventListener('pointerdown', e => { id = e.pointerId; x = e.clientX; y = e.clientY; audio.unlock(); });
    addEventListener('pointermove', e => {
      if (e.pointerId !== id) return; const dx = e.clientX - x, dy = e.clientY - y;
      if (Math.hypot(dx, dy) < G) return;
      onDir(Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]); x = e.clientX; y = e.clientY;
    });
    const up = e => { if (e.pointerId === id) id = null; }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
    const K = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
    addEventListener('keydown', e => { if (K[e.code]) { e.preventDefault(); audio.unlock(); onDir(K[e.code]); } else onKey?.(e.code, e); });
    addEventListener('touchmove', e => { if (!e.target.closest?.('.scrolls')) e.preventDefault(); }, { passive: false });
    addEventListener('contextmenu', e => e.preventDefault());
  }

  // ---------- dźwięk: wszystko syntezowane ----------
  const audio = (() => {
    let ctx, out, mus, noiseB, timer, step = 0, next = 0, song = null; const st = store('dzwiek', { on: true });
    const f = m => 440 * 2 ** ((m - 69) / 12);
    const osc = (type, f0, f1, t, d, v, dst = out) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(dst); o.start(t); o.stop(t + d + .02); };
    const noise = (t, d, v, fr, type = 'bandpass', dst = out) => { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseB; b.type = type; b.frequency.value = fr; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(b).connect(g).connect(dst); s.start(t, Math.random()); s.stop(t + d); };
    const S = {
      eat: (t, n = 0) => { osc('triangle', f(72 + [0, 2, 4, 7, 9, 12][n % 6] + (n > 5 ? 5 : 0)), f(76), t, .07, .16); noise(t, .03, .12, 2600); },
      power: t => [60, 64, 67, 72, 76, 79].forEach((m, i) => osc('square', f(m), f(m + .2), t + i * .055, .14, .09)),
      hit: t => { osc('sine', 260, 60, t, .22, .5); noise(t, .16, .4, 900); osc('square', 900, 1600, t + .06, .12, .06); },
      ouch: t => { osc('sawtooth', 760, 330, t, .16, .16); osc('sawtooth', 700, 240, t + .18, .3, .16); },
      win: t => [60, 64, 67, 72, 67, 72, 76, 84].forEach((m, i) => { osc('triangle', f(m), f(m), t + i * .1, .28, .2); osc('square', f(m - 12), f(m - 12), t + i * .1, .15, .05); }),
      level: t => [67, 71, 74, 79, 83, 86].forEach((m, i) => osc('triangle', f(m), f(m), t + i * .07, .4, .16)),
      coin: t => { osc('square', f(83), f(83), t, .06, .07); osc('square', f(88), f(88), t + .06, .2, .07); },
      lose: t => [64, 62, 60, 55].forEach((m, i) => osc('triangle', f(m), f(m - 1), t + i * .17, .3, .22)),
      bark: t => [0, .17].forEach(d => { osc('sawtooth', 330, 120, t + d, .12, .35); osc('square', 210, 90, t + d, .13, .22); noise(t + d, .09, .5, 750); }),
      yip: t => { osc('sawtooth', 620, 950, t, .07, .14); osc('sawtooth', 900, 500, t + .07, .08, .12); },
      splash: t => { noise(t, .6, .5, 700, 'lowpass'); noise(t + .1, .5, .25, 2600); },
      tap: t => osc('triangle', 520, 700, t, .06, .15)
    };
    const tick = () => {
      if (!song || !ctx || ctx.state !== 'running') return;
      if (next < ctx.currentTime) next = ctx.currentTime + .05;
      const sp = 60 / song.bpm / 4;
      while (next < ctx.currentTime + .25) {
        const bar = Math.floor(step / 16) % song.chords.length, s = step % 16, [root, q] = song.chords[bar], tr = q ? [0, 3, 7, 10] : [0, 4, 7, 9];
        if (song.bass[s] === 'x') osc('triangle', f(root - 24), f(root - 24), next, sp * 1.8, .22, mus);
        const l = song.lead[(Math.floor(step / 16) % 2) * 16 + s]; if (l && l !== '.') osc('square', f(root + tr[+l % 4] + (l > 3 ? 12 : 0)), f(root + tr[+l % 4] + (l > 3 ? 12 : 0)), next, sp * 1.4, .035, mus);
        if (s % 8 === 0) osc('sine', 130, 45, next, .12, .3, mus); if (s % 8 === 4) noise(next, .08, .1, 1900, 'bandpass', mus); if (s % 2 === 0) noise(next, .025, .045, 8000, 'highpass', mus);
        step++; next += sp;
      }
    };
    return {
      st, unlock() {
        if (!ctx) { try { ctx = new (window.AudioContext || webkitAudioContext)(); } catch { return; } out = ctx.createGain(); out.gain.value = st.v.on ? .8 : 0; const cp = ctx.createDynamicsCompressor(); out.connect(cp).connect(ctx.destination); mus = ctx.createGain(); mus.gain.value = .55; mus.connect(out); noiseB = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; timer = setInterval(tick, 80); }
        if (ctx.state === 'suspended') ctx.resume()?.catch?.(() => {});
      },
      play(n, a) { if (ctx && st.v.on && ctx.state === 'running') S[n](ctx.currentTime, a); },
      music(s) { song = s; step = 0; }, toggle() { st.v.on = !st.v.on; st.save(); if (out) out.gain.value = st.v.on ? .8 : 0; return st.v.on; }, sleep(v) { if (ctx) (v ? ctx.suspend() : ctx.resume())?.catch?.(() => {}); }
    };
  })();

  // ---------- labirynt bez ślepych uliczek ----------
  function gridOf(W, H, cells) {
    const g = { W, H, cells, wall: (x, y) => { x = mod(x, W); y = mod(y, H); return cells[y * W + x]; }, open: (x, y) => !g.wall(x, y),
      field(tx, ty) { const d = new Int16Array(W * H).fill(-1), q = [[mod(tx, W), mod(ty, H)]]; d[q[0][1] * W + q[0][0]] = 0; for (let i = 0; i < q.length; i++) { const [x, y] = q[i]; for (const [a, b] of DIRS) { const X = mod(x + a, W), Y = mod(y + b, H); if (!cells[Y * W + X] && d[Y * W + X] < 0) { d[Y * W + X] = d[y * W + x] + 1; q.push([X, Y]); } } } return d; },
      free() { const o = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!cells[y * W + x]) o.push([x, y]); return o; } };
    return g;
  }
  function maze(C, R, { sym = true, loops = .12, tunnel = false } = {}) {
    const W = C * 2 + 1, H = R * 2 + 1, w = new Uint8Array(W * H).fill(1), half = sym ? (C + 1) / 2 : C, seen = new Set();
    const cut = (x, y) => { w[y * W + x] = 0; if (sym) w[y * W + W - 1 - x] = 0; };
    const edge = (c, r, a, b) => cut(c * 2 + 1 + a, r * 2 + 1 + b);
    const nb = (c, r) => DIRS.filter(([a, b]) => c + a >= 0 && c + a < half && r + b >= 0 && r + b < R);
    const st = [[rnd(half) | 0, rnd(R) | 0]]; seen.add(st[0] + ''); cut(st[0][0] * 2 + 1, st[0][1] * 2 + 1);
    while (st.length) { const [c, r] = st[st.length - 1], o = nb(c, r).filter(([a, b]) => !seen.has([c + a, r + b] + '')); if (!o.length) { st.pop(); continue; } const [a, b] = pick(o); edge(c, r, a, b); cut((c + a) * 2 + 1, (r + b) * 2 + 1); seen.add([c + a, r + b] + ''); st.push([c + a, r + b]); }
    const deg = (c, r) => DIRS.filter(([a, b]) => !w[(r * 2 + 1 + b) * W + c * 2 + 1 + a]).length;
    for (let r = 0; r < R; r++) for (let c = 0; c < half; c++) { const cl = () => nb(c, r).filter(([a, b]) => w[(r * 2 + 1 + b) * W + c * 2 + 1 + a]); if (deg(c, r) < 2 && cl().length) edge(c, r, ...pick(cl())); if (Math.random() < loops && cl().length) edge(c, r, ...pick(cl())); }
    if (tunnel) { const r = (R >> 1) * 2 + 1; w[r * W] = 0; w[r * W + W - 1] = 0; }
    return gridOf(W, H, w);
  }
  // odcinki ścian scalone w jedną siatkę
  function wallGeo(g, h, th, col, r = .2) {
    const L = [], ox = (g.W - 1) / 2, oz = (g.H - 1) / 2, W = (x, y) => x >= 0 && y >= 0 && x < g.W && y < g.H && g.cells[y * g.W + x];
    const add = (x0, y0, x1, y1) => L.push([Models.rbox(x1 - x0 + th, h, y1 - y0 + th, r), col, [(x0 + x1) / 2 - ox, h / 2, (y0 + y1) / 2 - oz]]);
    for (let y = 0; y < g.H; y++) for (let x = 0; x < g.W; x++) {
      if (!W(x, y)) continue; let n;
      if (!W(x - 1, y) && W(x + 1, y)) { n = x; while (W(n + 1, y)) n++; add(x, y, n, y); }
      if (!W(x, y - 1) && W(x, y + 1)) { n = y; while (W(x, n + 1)) n++; add(x, y, x, n); }
      if (!W(x - 1, y) && !W(x + 1, y) && !W(x, y - 1) && !W(x, y + 1)) add(x, y, x, y);
    }
    return Models.bake(L);
  }

  // ---------- ruch po kratkach z zapamiętanym skrętem ----------
  class Mover {
    constructor(open, x, y, speed, wrap) { Object.assign(this, { open, x, y, speed, wrap, dx: 0, dy: 0, t: 0, want: null, face: 0, turn: 0, cell: null, choose: null }); }
    get px() { return this.x + this.dx * this.t; } get py() { return this.y + this.dy * this.t; }
    get moving() { return this.dx || this.dy; }
    norm() { if (this.wrap) { this.x = mod(this.x, this.wrap[0]); this.y = mod(this.y, this.wrap[1]); } }
    decide() { if (this.choose) this.want = this.choose(this) || this.want; const w = this.want; if (w && this.open(this.x + w[0], this.y + w[1])) [this.dx, this.dy] = w; else if (!this.open(this.x + this.dx, this.y + this.dy)) { this.dx = this.dy = 0; } }
    step(dt) {
      const w = this.want;
      if (w && this.moving && w[0] === -this.dx && w[1] === -this.dy && !this.choose) { this.x += this.dx; this.y += this.dy; this.norm(); this.dx = w[0]; this.dy = w[1]; this.t = 1 - this.t; }
      if (!this.moving) { this.t = 0; this.decide(); }
      if (this.moving) { this.t += dt * this.speed; let n = 0; while (this.t >= 1 && n++ < 4) { this.x += this.dx; this.y += this.dy; this.norm(); this.t -= 1; this.cell?.(this.x, this.y); this.decide(); if (!this.moving) this.t = 0; } const a = Math.atan2(this.dx, this.dy); let d = mod(a - this.face + Math.PI, Math.PI * 2) - Math.PI; this.turn = lerp(this.turn, clamp(d, -1, 1), Math.min(1, dt * 14)); this.face += d * Math.min(1, dt * 15); } else this.turn = lerp(this.turn, 0, Math.min(1, dt * 8));
    }
  }

  // ---------- cząsteczki i napisy ----------
  function particles(scene, N = 220, geo = new T.IcosahedronGeometry(1, 0)) {
    const m = new T.InstancedMesh(geo, new T.MeshStandardMaterial({ roughness: .6, emissive: '#fff', emissiveIntensity: .12 }), N), P = Array.from({ length: N }, () => ({ l: 0 })), M = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3(), c = new T.Color(); let k = 0;
    m.frustumCulled = false; for (let i = 0; i < N; i++) { m.setMatrixAt(i, M.makeScale(0, 0, 0)); m.setColorAt(i, c); } scene.add(m);
    return {
      burst(x, y, z, cols, n = 10, v = 3, size = .09, g = 9) { for (let i = 0; i < n; i++) { const o = P[k], a = rnd(6.28), u = rnd(1, .25) * v; Object.assign(o, { x, y, z, vx: Math.cos(a) * u, vz: Math.sin(a) * u, vy: rnd(1.3, .4) * v, l: 1, d: rnd(2.6, 1.2), s: rnd(1.3, .6) * size, g }); m.setColorAt(k, c.set(pick(cols))); k = (k + 1) % N; } m.instanceColor.needsUpdate = true; },
      update(dt) { for (let i = 0; i < N; i++) { const o = P[i]; if (o.l <= 0) continue; o.l -= dt * o.d; o.vy -= o.g * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; if (o.y < .05 && o.g > 0) { o.y = .05; o.vy *= -.4; } q.setFromAxisAngle(p.set(.6, .64, .48), o.l * 9); const z = Math.max(0, o.l) ** .5 * o.s; m.setMatrixAt(i, M.compose(p.set(o.x, o.y, o.z), q, s.set(z, z, z))); } m.instanceMatrix.needsUpdate = true; }
    };
  }
  function pop(e, v, text, cls = '') { const [x, y] = e.project(v), d = document.createElement('b'); d.className = 'pop ' + cls; d.textContent = text; d.style.left = clamp(x, cls ? 105 : 50, e.w - (cls ? 105 : 50)) + 'px'; d.style.top = y + 'px'; $('#fx').append(d); setTimeout(() => d.remove(), 900); }
  function banner(big, small = '', ms = 1700) { const d = document.createElement('div'); d.className = 'banner'; const b = document.createElement('strong'), s = document.createElement('span'); b.textContent = big; s.textContent = small; d.append(b, s); $('#fx').querySelectorAll('.banner').forEach(x => x.remove()); $('#fx').append(d); setTimeout(() => d.remove(), ms); }
  const panel = (html, cls = '') => { const p = $('#panel'); p.className = 'on ' + cls; p.innerHTML = html; p.scrollTop = 0; }, hide = () => { $('#panel').className = ''; $('#panel').innerHTML = ''; };
  const I = {
    heart: '<svg viewBox="0 0 24 24"><path d="M12 21C5 15 2 11.500 2 7.800A5.300 5.300 0 0 1 12 5a5.300 5.300 0 0 1 10 2.800C22 11.500 19 15 12 21z"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><rect x="5" y="4" width="5" height="16" rx="2"/><rect x="14" y="4" width="5" height="16" rx="2"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="M12 1.800l3.100 6.500 7.100.900-5.200 4.900 1.300 7.100L12 17.700l-6.300 3.500L7 14.100 1.800 9.200l7.100-.900z"/></svg>',
    bone: '<svg viewBox="0 0 24 24"><path d="M7.500 13.800l6.300-6.300a3.200 3.200 0 1 1 5-2.300 3.200 3.200 0 1 1-2.300 5l-6.300 6.300a3.200 3.200 0 1 1-5 2.300 3.200 3.200 0 1 1 2.300-5z"/></svg>'
  };
  const hearts = (n, max = 3) => Array.from({ length: max }, (_, i) => `<i class="h ${i < n ? '' : 'off'}">${I.heart}</i>`).join('');
  // portret psa jako obrazek (album, garderoba)
  function portraits(e) {
    const s = new T.Scene(), c = new T.PerspectiveCamera(24, 1, .1, 30); s.add(new T.HemisphereLight('#fff', '#cbb', 2.4)); const d = new T.DirectionalLight('#fff', 2.2); d.position.set(-2, 4, 5); s.add(d);
    return (dog, sz = 220) => { const old = new T.Vector2(); e.renderer.getSize(old); const rt = new T.WebGLRenderTarget(sz, sz, { samples: 4 }); rt.texture.colorSpace = T.SRGBColorSpace; s.add(dog.g); dog.g.rotation.y = -.45; dog.update(.01, 0); dog.g.updateMatrixWorld(true); const h = new T.Vector3(); dog.P.head.getWorldPosition(h); c.position.set(0, h.y + .35, h.z + 4.1); c.lookAt(h.x * .7, h.y - .06, h.z); e.renderer.setRenderTarget(rt); e.renderer.setClearColor(0, 0); e.renderer.clear(); e.renderer.render(s, c); const b = new Uint8Array(sz * sz * 4); e.renderer.readRenderTargetPixels(rt, 0, 0, sz, sz, b); e.renderer.setRenderTarget(null); rt.dispose(); s.remove(dog.g); const cv = document.createElement('canvas'); cv.width = cv.height = sz; const x = cv.getContext('2d'), im = x.createImageData(sz, sz); for (let y = 0; y < sz; y++) im.data.set(b.subarray((sz - 1 - y) * sz * 4, (sz - y) * sz * 4), y * sz * 4); x.putImageData(im, 0, 0); return cv.toDataURL(); };
  }
  function tex(sz, draw, rx = 1, ry = 1) { const c = document.createElement('canvas'); c.width = c.height = sz; draw(c.getContext('2d'), sz); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; return t; }
  // przyciski dźwięku / pauzy wspólne dla gier
  function chrome({ pause }) { const m = $('#mute'); const s = () => { m.classList.toggle('off', !audio.st.v.on); m.setAttribute('aria-label', audio.st.v.on ? 'Wyłącz dźwięk' : 'Włącz dźwięk'); }; s(); m.onclick = () => { audio.unlock(); audio.toggle(); s(); }; $('#pause').onclick = pause; document.addEventListener('visibilitychange', () => { audio.sleep(document.hidden); if (document.hidden) pause(true); }); document.addEventListener('click', e => { if (e.target.closest('button')) { audio.unlock(); audio.play('tap'); } }); }
  return { $, rnd, pick, lerp, clamp, mod, DIRS, store, buzz, back, engine, fit, input, audio, gridOf, maze, wallGeo, Mover, particles, pop, banner, panel, hide, I, hearts, portraits, tex, chrome };
})();
