/* Wariant 3: TYLKO NIE KĄPIEL! Niekończąca się ucieczka w górę labiryntu przed pianą. */
{
  const { $, rnd, pick, lerp, clamp, DIRS, audio, buzz, Mover } = Core, V3 = THREE.Vector3, M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), U = new V3(0, 1, 0), VV = new V3(), SS = new V3(), CC = new THREE.Color();
  const ZONES = [
    { n: 'Łazienka', bg: '#24145c', floor: '#3b2a8c', wall: '#ff5d9e', wall2: '#ff86b8' }, { n: 'Nocny ogród', bg: '#07383f', floor: '#0f5b5a', wall: '#7fe05a', wall2: '#b4f27c' },
    { n: 'Miasto', bg: '#101c4a', floor: '#1f3480', wall: '#ffb52e', wall2: '#ffd36b' }, { n: 'Plaża', bg: '#0a4a86', floor: '#1669b5', wall: '#ffe08a', wall2: '#fff2c4' },
    { n: 'Wulkan', bg: '#3d0a2a', floor: '#6a1638', wall: '#ff6a2b', wall2: '#ffa04f' }, { n: 'Kosmos', bg: '#0b0724', floor: '#221650', wall: '#4de3ff', wall2: '#a5f3ff' }
  ], ZL = 60;
  const SHOP = [
    ['c', 'plowy', 'Płowy', 0], ['c', 'pregowany', 'Pręgowany', 120], ['g', 'bandana', 'Bandana', 80], ['g', 'czapka', 'Czapka', 160], ['c', 'bialy', 'Biały', 250], ['g', 'okulary', 'Okulary', 300], ['c', 'mahon', 'Mahoniowy', 350], ['g', 'kwiaty', 'Wianek', 420], ['c', 'ciemny', 'Ciemna pręga', 500], ['g', 'peleryna', 'Peleryna', 650], ['g', 'korona', 'Korona', 1000]
  ];
  const MIS = [['dist', 'Jeden bieg: %n m', [60, 120, 200, 320, 480]], ['food', 'Zebrane chrupki: %n', [80, 250, 600, 1200, 2500]], ['duck', 'Przegonione kaczki: %n', [3, 10, 25, 60, 120]]];
  const save = Core.store('w3', { best: 0, cash: 0, own: ['plowy'], coat: 'plowy', gear: [], dist: 0, food: 0, duck: 0, lv: [0, 0, 0] }), S = save.v;
  const W = 11, ox = 5, e = Core.engine({ bg: ZONES[0].bg, fov: 40, shadow: 11 }), fx = Core.particles(e.scene), shot = Core.portraits(e), pics = {};
  e.hemi.intensity = 1.9; e.hemi.color.set('#e8e2ff'); e.hemi.groundColor.set('#8a6fb0'); e.scene.fog = new THREE.Fog(ZONES[0].bg, 16, 30);
  const G = { mode: 'menu', lives: 3, dist: 0, foam: 0, pw: null, inv: 0, ducks: [], got: 0, busted: 0 };
  let dog, dogG = Models.grp(e.scene), rows, food, items, mv, top, minY, foamRow;
  const dress = () => { dogG.clear(); dog = Models.boxer({ coat: S.coat }); dog.g.position.z = -.25; S.gear.forEach(g => dog.gear(g)); dogG.add(dog.g); }; dress();
  // --- instancje ścian i podłogi, przestawiane w miarę biegu ---
  const inst = (g, m, n, sh = true, tint = true) => { const o = new THREE.InstancedMesh(g, m, n); o.castShadow = sh; o.receiveShadow = true; o.frustumCulled = false; if (tint) o.setColorAt(0, CC); e.scene.add(o); return o; };
  const wm = new THREE.MeshStandardMaterial({ roughness: .35, emissive: '#fff', emissiveIntensity: 0 }), seg = inst(Models.rbox(2.52, .55, .52, .2), wm, 420), post = inst(Models.rbox(.6, .66, .6, .22), wm, 260);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, 60), new THREE.MeshStandardMaterial({ color: ZONES[0].floor, roughness: .8 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; e.scene.add(floor);
  const out = new THREE.Mesh(new THREE.PlaneGeometry(80, 60), new THREE.MeshBasicMaterial({ color: ZONES[0].bg })); out.rotation.x = -Math.PI / 2; out.position.y = -.4; e.scene.add(out);
  const foodM = inst(Models.kibble('#ffcf5e'), Models.mat({ roughness: .4, emissive: '#ff9a1f', emissiveIntensity: .35 }, 0), 420, false, false);
  // piana
  const FN = 210, foamM = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshStandardMaterial({ roughness: .12, color: '#ffffff', emissive: '#9fdcff', emissiveIntensity: .1 }), FN), FP = Array.from({ length: FN }, (_, i) => ({ x: rnd(7, -7), z: (i / FN) ** 1.3 * 9, r: rnd(.85, .35), p: rnd(6) })); foamM.frustumCulled = false; foamM.castShadow = true; e.scene.add(foamM);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), new THREE.MeshStandardMaterial({ color: '#58c4f5', roughness: .1 })); water.rotation.x = -Math.PI / 2; e.scene.add(water);
  const mug = Models.duck(); mug.g.scale.setScalar(1.7); e.scene.add(mug.g); // wielka kaczka płynąca na pianie
  const line = new THREE.Mesh(new THREE.BoxGeometry(W, .05, .22), new THREE.MeshBasicMaterial({ color: '#ffd23e' })); e.scene.add(line);
  const POW = {
    ball: { n: 'Głupawka', t: 5, m: () => Models.mesh(Models.ball()) },
    mag: { n: 'Magnes', t: 8, m: () => Models.mesh(Models.memo('mag', () => Models.bake([[new THREE.TorusGeometry(.22, .08, 10, 20, Math.PI), '#ff3d5e'], [new THREE.CylinderGeometry(.08, .08, .16, 14), '#ff3d5e', [-.22, -.08, 0]], [new THREE.CylinderGeometry(.08, .08, .16, 14), '#ff3d5e', [.22, -.08, 0]], [new THREE.CylinderGeometry(.082, .082, .1, 14), '#fff', [-.22, -.2, 0]], [new THREE.CylinderGeometry(.082, .082, .1, 14), '#fff', [.22, -.2, 0]]])), Models.PLASTIC) },
    plug: { n: 'Korek od wanny', t: 5, m: () => Models.mesh(Models.memo('plug', () => Models.bake([[new THREE.CylinderGeometry(.28, .22, .16, 24), '#39d0ff'], [new THREE.CylinderGeometry(.3, .3, .05, 24), '#e8fbff', [0, .1, 0]], [new THREE.TorusGeometry(.1, .03, 8, 18), '#ffd23e', [0, .24, 0]]])), Models.PLASTIC) },
    heart: { n: 'Życie', t: 0, m: () => Models.mesh(Models.heart(), Models.PLASTIC) }
  };
  const key = (x, y) => x + ',' + y, open = (x, y) => { const r = rows.get(y); return !!r && x > 0 && x < W - 1 && r[x] === 1; };
  // wiersz = 2 kratki; każdy ciąg korytarza ma co najmniej jedno wyjście w górę, więc nie ma pułapek
  function addRow(first) {
    const y = top - 2, a = new Uint8Array(W), b = new Uint8Array(W); let run = []; const d = -y;
    const end = () => { let up = run.filter(() => Math.random() < .36); if (!up.length) up = [pick(run)]; up.forEach(c => b[c] = 1); run = []; };
    for (let c = 0; c < 5; c++) { const x = c * 2 + 1; a[x] = 1; run.push(x); if (c < 4 && (first || Math.random() < .66)) a[x + 1] = 1; else end(); }
    rows.set(y, a); rows.set(y - 1, b); top = y;
    const lane = pick([1, 3, 5, 7, 9]); for (let x = 1; x < W - 1; x++) { if (a[x] && !first && Math.random() < .62) food.set(key(x, y), [x, y]); if (b[x] && Math.random() < .8) food.set(key(x, y - 1), [x, y - 1]); }
    if (!first && d % 22 < 2 && d > 8) { const t = G.lives < 3 && Math.random() < .4 ? 'heart' : pick(['ball', 'ball', 'mag', 'plug']), m = POW[t].m(); m.scale.setScalar(1.35); e.scene.add(m); food.delete(key(lane, y)); items.push({ t, m, x: lane, y }); }
    if (d > 16 && Math.random() < Math.min(.42, .16 + d / 900)) { const m = Models.duck(); m.g.scale.setScalar(.88); e.scene.add(m.g); const k = { m, mv: new Mover(open, lane, y, 1.25 + Math.min(1.1, d / 400)) }; k.mv.choose = v => { const o = DIRS.filter(([p, q]) => open(v.x + p, v.y + q)), f = o.filter(([p, q]) => !(p === -v.dx && q === -v.dy)); return pick(f.length ? f : o); }; G.ducks.push(k); }
  }
  function redraw() {
    let i = 0, j = 0; const zc = y => { const z = -y / ZL, a = Math.floor(z); return ZONES[Core.mod(a, ZONES.length)]; };
    for (const [y, r] of rows) {
      if (Core.mod(y, 2)) { for (let x = 0; x < W; x += 2) if (x === 0 || x === W - 1 || !r[x]) { if (i < 420) { seg.setMatrixAt(i, M4.compose(VV.set(x - ox, .27, y), Q.setFromAxisAngle(U, Math.PI / 2), SS.set(1, 1, 1))); seg.setColorAt(i++, CC.set(zc(y).wall)); } } }
      else { for (let x = 0; x < W; x += 2) if (j < 260) { post.setMatrixAt(j, M4.compose(VV.set(x - ox, .3, y), Q.identity(), SS.set(1, 1, 1))); post.setColorAt(j++, CC.set(zc(y).wall2)); } for (let x = 1; x < W; x += 2) if (!r[x] && i < 420) { seg.setMatrixAt(i, M4.compose(VV.set(x - ox, .27, y), Q.identity(), SS.set(1, 1, 1))); seg.setColorAt(i++, CC.set(zc(y).wall)); } }
    }
    seg.count = i; post.count = j; for (const m of [seg, post]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }
  function reset() {
    items?.forEach(i => i.m.removeFromParent()); G.ducks.forEach(d => d.m.g.removeFromParent()); items = []; G.ducks = []; rows = new Map(); food = new Map(); top = 3; rows.set(2, new Uint8Array(W)); G.lives = 3; addRow(true); for (let i = 0; i < 13; i++) addRow(); redraw(); const sy = 1;
    mv = new Mover(open, 5, sy, 4.4); mv.cell = onCell; mv.face = Math.PI; minY = sy; foamRow = sy + 6; Object.assign(G, { dist: 0, pw: null, inv: 1, got: 0, busted: 0, zone: 0, combo: 0, rec: false, head: false }); line.position.set(0, .03, -S.best); line.visible = S.best > 15;
  }
  const V = (y = 1.3) => new V3(dogG.position.x, y, dogG.position.z);
  const hud = () => { $('#score').textContent = G.dist + ' m'; $('#cash').textContent = G.mode === 'menu' ? S.cash : G.got; $('#lives').innerHTML = Core.hearts(G.lives); };
  function eat(k, x, y) { food.delete(k); G.got++; G.combo = G.ct > 0 ? G.combo + 1 : 0; G.ct = .55; audio.play('eat', G.combo); fx.burst(x - ox, .35, y, ['#ffcf5e', '#fff'], 4, 1.8, .06); if (G.combo && G.combo % 15 === 0) { G.got += 5; Core.pop(e, V(), 'Seria ' + G.combo + '! +5', 'big'); audio.play('coin'); } }
  function onCell(x, y) {
    const k = key(x, y); if (food.has(k)) eat(k, x, y);
    const i = items.findIndex(q => q.x === x && q.y === y); if (i >= 0) { const q = items[i]; q.m.removeFromParent(); items.splice(i, 1); fx.burst(x - ox, .5, y, ['#fff', '#ffd23e', '#ff3d81', '#4de3ff'], 24, 5, .1); Core.pop(e, V(1.6), POW[q.t].n + '!', 'big'); audio.play('power'); buzz(50); if (q.t === 'heart') G.lives = Math.min(3, G.lives + 1); else { G.pw = { k: q.t, t: POW[q.t].t }; if (q.t === 'ball') { audio.play('bark'); e.shake = .3; } } }
    if (y < minY) { minY = y; G.dist = Math.max(0, 1 - y); while (top > y - 24) addRow(); for (const r of rows.keys()) if (r > foamRow + 6) rows.delete(r); for (const [f, [, fy]] of food) if (fy > foamRow + 1) food.delete(f); redraw();
      const z = Math.floor(G.dist / ZL); if (z > G.zone) { G.zone = z; const t = ZONES[z % ZONES.length]; Core.banner(t.n, G.dist + ' m'); audio.play('level'); G.got += 10; }
      if (!G.rec && S.best > 15 && G.dist > S.best) { G.rec = true; Core.pop(e, V(1.8), 'NOWY REKORD!', 'big'); audio.play('win'); fx.burst(dogG.position.x, 1, dogG.position.z, ['#ffd23e', '#fff', '#ff3d81'], 50, 6, .11); } }
    hud();
  }
  function hurt() { G.lives--; G.inv = 2; e.shake = .6; e.slow = .08; audio.play('ouch'); buzz([70, 40, 90]); fx.burst(dogG.position.x, .7, dogG.position.z, ['#ffd21f', '#fff'], 18, 4); hud(); if (G.lives <= 0) end('Kaczki górą!'); }
  function end(why) {
    G.mode = 'over'; G.t = 0; G.why = why; audio.play('splash'); setTimeout(() => audio.play('lose'), 400); buzz(200); e.shake = .8; fx.burst(dogG.position.x, .8, dogG.position.z, ['#fff', '#bfeaff', '#58c4f5'], 70, 6, .2); G.pw = null; $('#pw').className = '';
    // czapa z piany na głowie
    const f = Models.mesh(Models.memo('foamhat', () => Models.bake([[0, .3, .02, .16], [.13, .27, .04, .11], [-.13, .28, .02, .12], [.03, .43, 0, .11], [-.06, .4, .1, .08], [.1, .37, -.09, .09]].map(([x, y, z, r]) => [Models.sph(r, 12), '#f4fcff', [x, y, z]]))), Models.PLASTIC); dog.P.head.add(f);
    const rec = G.dist > S.best; S.best = Math.max(S.best, G.dist); S.cash += G.got; S.dist = Math.max(S.dist, G.dist); S.food += G.got; S.duck += G.busted; G.isRec = rec; G.done = [];
    MIS.forEach(([k, t, L], i) => { while (S.lv[i] < L.length && S[k] >= L[S.lv[i]]) { const pr = 40 + S.lv[i] * 40; S.cash += pr; G.done.push([t.replace('%n', L[S.lv[i]]), pr]); S.lv[i]++; } }); save.save();
  }
  const missions = () => `<div class="miss">${MIS.map(([k, t, L], i) => { const g = L[S.lv[i]]; return g ? `<div><span>${t.replace('%n', g)}</span><div class="bar"><i style="width:${clamp(S[k] / g) * 100}%"></i></div><em>+${40 + S.lv[i] * 40}</em></div>` : ''; }).join('')}</div>`;
  const overP = () => { const nx = SHOP.find(s => !S.own.includes(s[1])); Core.panel(`<div class="card"><h2>${G.isRec ? 'Nowy rekord!' : G.why}</h2><div class="big">${G.dist} m</div><p>Rekord ${S.best} m, zebrane chrupki: ${G.got}</p>${G.done.map(d => `<p style="margin:0 0 6px"><b>Misja: ${d[0]}, +${d[1]}</b></p>`).join('')}${nx ? `<div class="bar"><i style="width:${clamp(S.cash / nx[3]) * 100}%"></i></div><p>${S.cash >= nx[3] ? `Stać cię na: ${nx[2]}` : `${nx[2]}: ${S.cash} z ${nx[3]} chrupek`}</p>` : ''}<button class="go" id="again">Jeszcze raz</button><div class="row"><button class="alt" id="home">Garderoba i misje</button></div></div>`); $('#again').onclick = start; $('#home').onclick = () => menu(); };
  function start() { dress(); Core.hide(); reset(); G.mode = 'play'; G.t = 0; document.body.className = ''; hud(); Core.banner('W nogi!', 'Piana się podnosi'); audio.music({ bpm: 148, chords: [[57, 1], [57, 1], [53, 0], [55, 0]], bass: 'x.xx..x.x.xx..x.', lead: '0..2..4.5..4..2.0..2..4.6..5..4.' }); }
  function picOf([t, id]) { return pics[id] || (pics[id] = (() => { const d = Models.boxer({ coat: t === 'c' ? id : 'plowy' }); if (t === 'g') d.gear(id); return shot(d, 180); })()); }
  function menu(keep) {
    G.mode = 'menu'; document.body.className = 'menu'; audio.music(null); dress(); if (!keep) reset(); G.ducks.forEach(d => d.m.g.visible = false); const sl = $('.shop')?.scrollLeft || 0;
    Core.panel(`<div class="top"><h1>Tylko nie kąpiel!</h1>${S.best ? `<p>Rekord ${S.best} m, chrupki: ${S.cash}</p>` : '<p>Piana goni cię od dołu. Biegnij w górę labiryntu, zbieraj chrupki i omijaj kaczki.</p>'}</div>${missions()}<div class="shop scrolls">${SHOP.map((s, i) => { const o = S.own.includes(s[1]), on = s[0] === 'c' ? S.coat === s[1] : S.gear.includes(s[1]); return `<button data-i="${i}" class="${on ? 'on' : ''}"><img src="${picOf(s)}" alt="">${s[2]}<em>${on ? 'na psie' : o ? 'masz' : s[3] + ' chrupek'}</em></button>`; }).join('')}</div><button class="go" id="play">Uciekaj!</button><div class="row"><button class="alt" id="back">Inne warianty</button></div>`);
    if (keep) { $('.shop').scrollLeft = sl; $('#panel').querySelectorAll(':scope>*').forEach(x => x.style.animation = 'none'); }
    $('#play').onclick = start; $('#back').onclick = Core.back;
    $('.shop').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; const [t, id, n, c] = SHOP[b.dataset.i]; if (!S.own.includes(id)) { if (S.cash < c) { b.querySelector('em').textContent = 'brakuje ' + (c - S.cash); return; } S.cash -= c; S.own.push(id); audio.play('level'); fx.burst(dogG.position.x, 1, dogG.position.z, ['#ffd23e', '#fff', '#ff3d81'], 40, 5, .1); } if (t === 'c') S.coat = id; else S.gear = S.gear.includes(id) ? S.gear.filter(g => g !== id) : [...S.gear.filter(g => g === 'peleryna' || g === 'bandana' || id === 'peleryna' || id === 'bandana' || (id === 'okulary') !== (g === 'okulary')), id]; save.save(); menu(true); };
  }
  function pause(force) { if (G.mode === 'paused') { if (force === true) return; G.mode = 'play'; Core.hide(); return; } if (G.mode !== 'play') return; G.mode = 'paused'; Core.panel(`<div class="card"><h2>Pauza</h2><p>Piłka: przeganiasz kaczki. Magnes: przyciąga chrupki. Korek: zatrzymuje pianę.</p><button class="go" id="res">Wracam do gry</button><div class="row"><button class="alt" id="home">Menu</button></div></div>`, 'shade'); $('#res').onclick = () => pause(); $('#home').onclick = () => menu(); }

  const tp = new V3(), tl = new V3(), c1 = new THREE.Color();
  e.run((dt, now) => {
    if (G.mode === 'paused') return; const play = G.mode === 'play', pw = G.pw?.k;
    if (play) {
      G.t += dt; G.ct = Math.max(0, (G.ct || 0) - dt); G.inv = Math.max(0, G.inv - dt); if (G.pw) { G.pw.t -= dt; $('#pw').className = 'on'; $('#pwn').textContent = POW[pw].n; $('#pwb').style.width = G.pw.t / POW[pw].t * 100 + '%'; if (G.pw.t <= 0) { G.pw = null; $('#pw').className = ''; G.inv = Math.max(G.inv, .6); } }
      mv.speed = Math.min(5.4, 4.3 + G.dist / 350) * (pw === 'ball' ? 1.45 : 1); mv.step(dt);
      if (pw === 'ball' && mv.moving && Math.random() < dt * 45) fx.burst(dogG.position.x, .2, dogG.position.z, ['#d6f53a', '#fff', '#ff3d81'], 1, 1.3, .1, 1);
      if (pw !== 'plug' && G.t > 1.5) { const gap = foamRow - mv.py, v = Math.min(2.55, .85 + G.dist / 200); foamRow -= dt * (gap > 8 ? v + (gap - 8) * 1.2 : v); }
      if (foamRow < mv.py + .3) end('Kąpiel!');
      if (pw === 'mag') for (const [k, [x, y]] of food) if (Math.hypot(x - mv.px, y - mv.py) < 2.7) { eat(k, x, y); hud(); }
      if (G.mode === 'play') for (let i = G.ducks.length - 1; i >= 0; i--) {
        const d = G.ducks[i], g = d.m.g; if (d.fly) { d.fly.y -= 18 * dt; g.position.addScaledVector(d.fly, dt); g.rotation.x += dt * 12; if (g.position.y < -5) { g.removeFromParent(); G.ducks.splice(i, 1); } continue; }
        if (d.mv.y > foamRow + 2) { g.removeFromParent(); G.ducks.splice(i, 1); continue; }
        if (d.mv.y > mv.y - 16) d.mv.step(dt); g.position.x = d.mv.px - ox; g.position.z = d.mv.py; g.rotation.y = d.mv.face; d.m.update(dt);
        if (Math.hypot(d.mv.px - mv.px, d.mv.py - mv.py) < .72) { if (pw === 'ball') { d.fly = new V3(Math.sin(mv.face) * 6, 9, Math.cos(mv.face) * 6); G.busted++; G.got += 5; Core.pop(e, V(1.6), 'Kwa! +5', 'big'); audio.play('hit'); buzz(60); e.slow = .07; e.shake = .5; fx.burst(g.position.x, .5, g.position.z, ['#ffd21f', '#fff', '#ff7a1a'], 22, 5, .1); hud(); } else if (!G.inv) { hurt(); if (G.mode !== 'play') break; } }
      }
    }
    const over = G.mode === 'over'; if (over) { G.t += dt; if (G.t > 1.5 && !G.shown) { G.shown = 1; overP(); } } else G.shown = 0;
    dogG.position.set(mv.px - ox, over ? .25 + Math.sin(now * 2.5) * .08 : 0, mv.py); dogG.scale.setScalar(pw === 'ball' ? 1 : .88); dogG.rotation.y = play ? mv.face : .3 + Math.sin(now * .7) * .35; dogG.rotation.z = over ? Math.sin(now * 2) * .05 : 0;
    dogG.visible = !(play && G.inv > 0 && G.t > 1.2 && Math.sin(now * 30) > .4); dog.lean = mv.turn; dog.happy = over ? 0 : pw ? 1 : .5; dog.mouth = lerp(dog.mouth, pw === 'ball' ? .8 : play && G.ct > 0 ? .4 + .4 * Math.sin(now * 26) : 0, .4); dog.update(dt, play && mv.moving ? 1.15 : 0, pw === 'ball' ? 23 : 18);
    // piana z bąbli
    const fr = G.mode === 'menu' ? mv.py + 60 : over ? Math.min(foamRow, mv.py + .9) : foamRow, still = pw === 'plug'; if (over) foamRow = lerp(foamRow, mv.py + .9, dt * 2);
    FP.forEach((b, i) => { const t = still ? 0 : now, r = b.r * (1 + Math.sin(t * 2.4 + b.p) * .14); foamM.setMatrixAt(i, M4.compose(VV.set(b.x + Math.sin(t + b.p) * .12, .1 + Math.sin(t * 1.8 + b.p) * .14 + Math.min(.5, b.z * .12), fr + b.z + .45 + Math.sin(b.x * 1.1 + t * 1.5) * .3), Q.identity(), SS.set(r, r * .9, r))); }); foamM.instanceMatrix.needsUpdate = true; water.position.set(0, .3, fr + 16); foamM.material.emissive.set(still ? '#7fb0ff' : '#9fdcff');
    mug.g.position.set(Math.sin(now * .5) * 2.6, .5 + Math.sin(now * 2) * .1, fr + 2.3); mug.g.rotation.y = Math.PI; mug.update(dt);
    // jedzenie i przedmioty
    let n = 0; const s = 1.65 + Math.sin(now * 5) * .1; for (const [x, y] of food.values()) if (n < 420) foodM.setMatrixAt(n++, M4.compose(VV.set(x - ox, .26 + Math.sin(now * 3 + x + y) * .05, y), Q.setFromAxisAngle(U, now + x), SS.set(s, s, s))); foodM.count = n; foodM.instanceMatrix.needsUpdate = true; items.forEach(i => { i.m.position.set(i.x - ox, .55 + Math.sin(now * 4) * .1, i.y); i.m.rotation.y = now * 2.5; });
    const show = G.mode !== 'menu'; foodM.visible = seg.visible = post.visible = foamM.visible = water.visible = mug.g.visible = show; items.forEach(i => i.m.visible = show); if (!show) line.visible = false;
    fx.update(dt);
    const z = ZONES[Math.floor(G.dist / ZL) % ZONES.length], kc = Math.min(1, dt * 1.6); floor.material.color.lerp(c1.set(z.floor), kc); e.scene.background.lerp(c1.set(z.bg), kc); out.material.color.copy(e.scene.background); e.scene.fog.color.copy(e.scene.background); floor.position.z = out.position.z = dogG.position.z - 12;
    const port = innerHeight / innerWidth, X = dogG.position.x, Z = dogG.position.z;
    if (play) { const d = port > 1.2 ? clamp(port * .63, 1, 1.42) : .82; tp.set(X * .42, 12.6 * d, Z + 6.2 * d); tl.set(X * .42, 0, Z - 2.2 * d); } else { const d = over ? 8.5 : 11; tp.set(X, d * .3, Z + d); tl.set(X, over ? -.75 : -.55, Z); }
    const k = 1 - Math.exp(-dt * 5); e.pos.lerp(tp, k); e.look.lerp(tl, k); e.sunAt(e.look.x, e.look.z);
  });
  Core.input(d => { if (G.mode === 'play') mv.want = d; }, c => { if (c === 'Escape' || c === 'KeyP') pause(); else if (c === 'Enter' || c === 'Space') $('#panel .go')?.click(); });
  Core.chrome({ pause }); reset(); menu(); e.pos.set(0, 4, 14); window.G = G; window.DBG = { S, e, mv: () => mv, open: (x, y) => open(x, y), menu, foam: () => foamRow, items: () => items, food: () => food, rows: () => rows, dress };
}
