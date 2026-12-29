/* Wariant 1: GŁUPAWKA. Klasyczny labirynt w pokojach, bokser dorasta w trakcie gry. */
{
  const { $, rnd, pick, lerp, clamp, DIRS, audio, buzz, Mover } = Core, V3 = THREE.Vector3;
  const ROOMS = [
    { n: 'Salon', floor: ['#bfe6de', '#aedcd3'], wall: '#ec6a50', bg: '#1f6a70', kib: '#8d4a25', pat: 'dots' },
    { n: 'Kuchnia', floor: ['#fbf6ea', '#dce9f0'], wall: '#2f86d8', bg: '#164a80', kib: '#c2542d', pat: 'check' },
    { n: 'Ogród', floor: ['#a5dc78', '#97d269'], wall: '#2f9a55', bg: '#1b6140', kib: '#8d4a25', pat: 'stripe' },
    { n: 'Sypialnia', floor: ['#d9caf5', '#cdbcf0'], wall: '#7450c9', bg: '#3b2580', kib: '#a03b63', pat: 'dots' },
    { n: 'Plaża', floor: ['#ffe7ab', '#fbdc94'], wall: '#17a9ba', bg: '#0b7488', kib: '#b0522a', pat: 'stripe' }
  ];
  const STAGES = [
    { n: 'Szczeniak', xp: 0, pup: 1, s: .86, gear: [] },
    { n: 'Podrostek', xp: 50, pup: .65, s: .93, gear: ['bandana'] },
    { n: 'Młody bokser', xp: 200, pup: .3, s: 1.0, gear: ['bandana', 'czapka'] },
    { n: 'Dorosły', xp: 480, pup: 0, s: 1.06, gear: ['okulary', 'bandana'] },
    { n: 'Champion', xp: 950, pup: 0, s: 1.1, gear: ['rozeta', 'peleryna', 'korona'] }
  ];
  const save = Core.store('w1', { xp: 0, best: 0, level: 1 }), S = save.v;
  const e = Core.engine({ bg: ROOMS[0].bg, fov: 32, shadow: 12 }), fx = Core.particles(e.scene);
  const G = { mode: 'menu', level: S.level, score: 0, lives: 3, combo: 0, power: 0, inv: 0, foes: [], time: 0, eaten: 0, cine: 0 };
  const stageOf = xp => { let i = 0; STAGES.forEach((s, k) => { if (xp >= s.xp) i = k; }); return i; };
  const dog = Models.boxer({ coat: 'plowy' }), dogG = Models.grp(e.scene); dogG.add(dog.g); dog.g.position.z = -.22;
  let stage = stageOf(S.xp), dogS = STAGES[stage].s;
  const dress = i => { const s = STAGES[i]; dog.clearGear(); s.gear.forEach(g => dog.gear(g)); dog.setPuppy(s.pup); };
  dress(stage);

  let world, grid, kibM, kib, balls, view, ox, oz, boneM, field;
  const K = new V3(1.55, 1.55, 1.55), M4 = new THREE.Matrix4(), wx = x => x - ox, wz = y => y - oz, P = Object.create(null);
  function floorTex(r) { return Core.tex(128, (c, s) => { c.fillStyle = r.floor[0]; c.fillRect(0, 0, s, s); c.fillStyle = r.floor[1]; if (r.pat === 'check') { c.fillRect(0, 0, s / 2, s / 2); c.fillRect(s / 2, s / 2, s / 2, s / 2); } else if (r.pat === 'stripe') c.fillRect(0, 0, s, s / 2); else for (const [x, y] of [[.25, .25], [.75, .75]]) { c.beginPath(); c.arc(x * s, y * s, s * .1, 0, 7); c.fill(); } }, grid.W / 2, grid.H / 2); }

  function build() {
    if (world) { e.scene.remove(world); world.traverse(o => { if (o.userData.own) { o.geometry.dispose(); o.material.map?.dispose(); } }); G.foes.forEach(f => f.m.g.removeFromParent()); }
    const R = ROOMS[(G.level - 1) % ROOMS.length]; G.room = R; e.scene.background.set(R.bg); document.documentElement.style.setProperty('--deep', R.bg);
    grid = Core.maze(5, 9, { loops: .1 + Math.min(.12, G.level * .015), tunnel: true }); ox = (grid.W - 1) / 2; oz = (grid.H - 1) / 2;
    world = Models.grp(e.scene);
    const fl = new THREE.Mesh(new THREE.BoxGeometry(grid.W, .6, grid.H), new THREE.MeshStandardMaterial({ map: floorTex(R), roughness: .9 })); fl.position.y = -.3; fl.receiveShadow = true; fl.userData.own = 1; world.add(fl);
    const wg = Core.wallGeo(grid, .62, .5, R.wall, .2); G.walls = new THREE.Mesh(wg, Models.memo('w' + R.n, () => Models.mat({ roughness: .55 }, .15, '#fff'))); G.walls.castShadow = G.walls.receiveShadow = true; G.walls.userData.own = 1; G.walls.scale.y = .01; world.add(G.walls);
    // start psa na dole, odkurzacze przy stacji dokującej w środku
    P.sx = 5; P.sy = grid.H - 2; P.bx = 5; P.by = 9;
    const free = grid.free().filter(([x, y]) => x > 0 && x < grid.W - 1), corners = [[1, 1], [9, 1], [1, grid.H - 4 | 1], [9, grid.H - 4 | 1]];
    balls = corners.map(([x, y]) => { const m = Models.mesh(Models.ball()); m.position.set(wx(x), .35, wz(y)); m.scale.setScalar(1.3); world.add(m); return { x, y, m }; });
    kib = new Map(); const list = free.filter(([x, y]) => !(x === P.sx && y === P.sy) && !corners.some(c => c[0] === x && c[1] === y) && !(x === P.bx && y === P.by));
    kibM = new THREE.InstancedMesh(Models.kibble(R.kib), Models.PLASTIC, list.length); kibM.castShadow = true; kibM.frustumCulled = false; list.forEach(([x, y], i) => { kib.set(x + ',' + y, { i, x, y, a: rnd(6) }); }); world.add(kibM);
    const dock = Models.mesh(Models.memo('dock', () => Models.bake([[new THREE.CylinderGeometry(.62, .68, .08, 32), '#2b2d3a', [0, .04, 0]], [new THREE.TorusGeometry(.5, .03, 6, 32), '#6df0c2', [0, .09, 0], [Math.PI / 2, 0, 0]]])), Models.PLASTIC); dock.position.set(wx(P.bx), 0, wz(P.by)); world.add(dock); G.dock = dock;
    G.total = list.length; G.eaten = 0; G.bonus = null; boneM = null; G.lostHere = 0;
    const cols = ['#ff5470', '#35c4ff', '#ffb52e', '#b06bff']; G.foes = cols.slice(0, G.level < 2 ? 2 : G.level < 4 ? 3 : 4).map((c, i) => { const m = Models.vacuum(c); m.g.scale.setScalar(1.18); e.scene.add(m.g); return { m, i, ai: i }; });
    place(); layout();
  }
  function place() {
    P.mv = new Mover(grid.open, P.sx, P.sy, 4.1, [grid.W, grid.H]); P.mv.cell = onCell; G.power = 0; G.inv = 1.2; G.combo = 0; dog.g.rotation.set(0, 0, 0); dog.g.position.set(0, 0, -.22);
    G.foes.forEach((f, i) => { f.mv = new Mover(grid.open, P.bx, P.by, 0, [grid.W, grid.H]); f.mv.choose = m => brain(f, m); f.wait = 1 + i * 2.6; f.dead = 0; f.fly = null; f.m.scare(false); f.m.g.rotation.set(0, 0, 0); });
    field = grid.field(P.sx, P.sy);
  }
  function brain(f, m) {
    const o = DIRS.filter(([a, b]) => grid.open(m.x + a, m.y + b) && !(a === -m.dx && b === -m.dy && m.moving)); if (!o.length) return [-m.dx, -m.dy];
    const at = (d, F = field) => F[Core.mod(m.y + d[1], grid.H) * grid.W + Core.mod(m.x + d[0], grid.W)];
    if (G.power > 0) return o.sort((a, b) => at(b) - at(a))[0];
    let F = field; // różne charaktery: ścigacz, zasadzka, gapa, tchórz
    if (f.ai === 1) { let x = P.mv.x, y = P.mv.y; for (let k = 0; k < 4 && grid.open(x + P.mv.dx, y + P.mv.dy); k++) { x += P.mv.dx; y += P.mv.dy; } F = grid.field(x, y); }
    if (f.ai === 2 && Math.random() < .45 || f.ai === 0 && Math.random() < (G.level < 3 ? .3 : .1)) return pick(o);
    if (f.ai === 3 && field[m.y * grid.W + m.x] < 5 && Math.random() < .6) return pick(o);
    return o.sort((a, b) => at(a, F) - at(b, F))[0];
  }
  function layout() { const x = grid.W / 2, z = grid.H / 2, pts = [[-x, -z], [x, -z], [-x, z], [x, z]].map(([a, b]) => new V3(a, .2, b)); view = Core.fit(e, new V3(0, 1, .62), pts, 100, 18) || { pos: new V3(0, 30, 14), look: new V3() }; }
  e.onresize = () => grid && layout();

  // ---------- zdarzenia ----------
  const hud = () => { $('#score').textContent = G.score; $('#lives').innerHTML = Core.hearts(G.lives); $('#lvl').textContent = 'Poziom ' + G.level; $('#stage').textContent = STAGES[stage].n; const a = STAGES[stage].xp, b = STAGES[stage + 1]?.xp; $('#xp').style.width = (b ? clamp((S.xp - a) / (b - a)) * 100 : 100) + '%'; };
  const dogV = (y = .9) => new V3(dogG.position.x, y, dogG.position.z);
  function gain(xp) { S.xp += xp; if (stage < STAGES.length - 1 && S.xp >= STAGES[stage + 1].xp && !G.cine) evolve(); }
  function evolve() { stage++; G.cine = 2.4; G.cineDone = false; audio.play('level'); buzz([40, 60, 40]); Core.banner(STAGES[stage].n + '!', 'Twój bokser urósł', 2300); }
  function onCell(x, y) {
    field = grid.field(x, y); const k = x + ',' + y, b = kib.get(k), px = wx(x), pz = wz(y);
    if (b) { kib.delete(k); G.eaten++; G.combo++; G.comboT = .7; G.score += 10 * (G.power > 0 ? 2 : 1); audio.play('eat', G.combo); fx.burst(px, .3, pz, [G.room.kib, '#ffe2a8'], 4, 1.6, .06); gain(1);
      if (G.eaten === (G.total / 2 | 0)) { const c = pick(grid.free().filter(([a, c]) => field[c * grid.W + a] > 5)) || [5, 7]; boneM = Models.mesh(G.lives < 3 ? Models.heart() : Models.bone(), G.lives < 3 ? Models.PLASTIC : Models.memo('goldB', () => new THREE.MeshStandardMaterial({ color: '#ffc21f', roughness: .25, metalness: .3 }))); boneM.position.set(wx(c[0]), .5, wz(c[1])); boneM.scale.setScalar(1.35); world.add(boneM); G.bonus = { x: c[0], y: c[1], t: 12, heart: G.lives < 3 }; } }
    const bi = balls.findIndex(q => q.x === x && q.y === y);
    if (bi >= 0) { balls[bi].m.removeFromParent(); balls.splice(bi, 1); G.power = Math.max(4.5, 7.5 - G.level * .25); G.chain = 0; audio.play('power'); audio.play('bark'); buzz(60); e.shake = .35; Core.pop(e, dogV(1.4), 'GŁUPAWKA!', 'big'); fx.burst(px, .4, pz, ['#d6f53a', '#fff', '#ffc933'], 26, 5, .11); G.foes.forEach(f => !f.dead && f.m.scare(true)); gain(5); }
    if (G.bonus && G.bonus.x === x && G.bonus.y === y) { if (G.bonus.heart) { G.lives++; Core.pop(e, dogV(1.3), '+1 życie', 'big'); } else { G.score += 500; Core.pop(e, dogV(1.3), '+500', 'big'); } audio.play('coin'); fx.burst(px, .5, pz, ['#ffd24a', '#fff'], 18, 4); boneM.removeFromParent(); G.bonus = null; gain(12); }
    hud(); if (!kib.size) win();
  }
  function bust(f) { G.chain = (G.chain || 0) + 1; const v = 100 * 2 ** G.chain; G.score += v; f.dead = 4.2; const a = P.mv.face; f.fly = { vx: Math.sin(a) * 7, vz: Math.cos(a) * 7, vy: 9 }; e.slow = .09; e.shake = .6; buzz(70); audio.play('hit'); const p = f.m.g.position; fx.burst(p.x, .4, p.z, ['#fff', '#ff5470', '#ffd24a', '#35c4ff'], 24, 5, .11); Core.pop(e, dogV(1.4), '+' + v, 'big'); gain(8); hud(); }
  function die() { G.mode = 'dying'; G.t = 0; G.lives--; G.lostHere++; e.shake = .8; e.slow = .12; audio.play('ouch'); buzz([80, 40, 120]); fx.burst(dogG.position.x, .6, dogG.position.z, ['#cfd3da', '#fff'], 24, 4, .13); hud(); }
  function win() { G.mode = 'won'; G.t = 0; G.power = 0; audio.play('win'); buzz([30, 40, 30, 40, 80]); gain(15); G.foes.forEach(f => { if (!f.dead) { const p = f.m.g.position; fx.burst(p.x, .3, p.z, ['#fff', '#aab'], 12, 3); f.m.g.visible = false; } }); S.level = G.level + 1; S.best = Math.max(S.best, G.score); save.save(); }
  const wonPanel = () => { document.body.className = 'menu'; const st = 3 - Math.min(2, G.lostHere), n = STAGES[stage + 1]; Core.panel(`<div class="card"><h2>${G.room.n}: czysto!</h2><div class="stars">${[0, 1, 2].map(i => `<i class="${i < st ? 'y' : ''}">${Core.I.star}</i>`).join('')}</div><div class="big">${G.score}</div><div class="bar"><i style="width:${n ? clamp((S.xp - STAGES[stage].xp) / (n.xp - STAGES[stage].xp)) * 100 : 100}%"></i></div><p>${n ? `Do etapu „${n.n}” brakuje ${Math.max(1, n.xp - S.xp)} pkt doświadczenia` : 'Najwyższy etap: Champion'}</p><button class="go" id="next">Dalej: ${ROOMS[G.level % ROOMS.length].n}</button></div>`); $('#next').onclick = () => { G.level++; Core.hide(); build(); begin(); }; };
  const overPanel = () => { const rec = G.score > S.best; S.best = Math.max(S.best, G.score); save.save(); audio.play('lose'); Core.panel(`<div class="card"><h2>${rec ? 'Nowy rekord!' : 'Wciągnęło mnie!'}</h2><div class="big">${G.score}</div><p>Rekord ${S.best}. Etap psa zostaje: ${STAGES[stage].n}.</p><button class="go" id="again">Jeszcze raz</button><div class="row"><button class="alt" id="home">Menu</button></div></div>`); $('#again').onclick = () => start(); $('#home').onclick = menu; };
  function begin() { G.mode = 'ready'; G.t = 0; document.body.className = ''; hud(); Core.banner(G.room.n, 'Poziom ' + G.level); }
  function start() { G.score = 0; G.lives = 3; Core.hide(); build(); begin(); audio.music({ bpm: 132, chords: [[60, 0], [57, 1], [65, 0], [67, 0]], bass: 'x..x..x.x..x..x.', lead: '0.1.2.1.4.2.1...0.1.2.4.5.4.2...' }); }
  function menu() { G.mode = 'menu'; G.lives = 3; document.body.className = 'menu'; audio.music(null); build(); G.foes.forEach(f => f.m.g.visible = false); G.walls.scale.y = 1;
    Core.panel(`<div class="top"><h1>Głupawka</h1><p>Zjedz wszystkie chrupki i nie daj się wciągnąć. Piłka włącza głupawkę: wtedy to odkurzacze uciekają.</p></div><div class="steps">${STAGES.map((s, i) => `<div class="${i <= stage ? 'ok' : ''}">${s.n}</div>`).join('')}</div><button class="go" id="play">Graj, poziom ${G.level}</button><div class="row"><button class="alt" id="back">Inne warianty</button>${S.xp ? '<button class="alt" id="zero">Zacznij od szczeniaka</button>' : ''}</div>`);
    $('#play').onclick = start; $('#back').onclick = Core.back; if ($('#zero')) $('#zero').onclick = () => { S.xp = 0; S.level = G.level = 1; stage = 0; dogS = STAGES[0].s; dress(0); save.save(); menu(); }; }
  function pause(force) { if (G.mode === 'paused') { if (force === true) return; G.mode = G.was; Core.hide(); return; } if (!['play', 'ready'].includes(G.mode)) return; G.was = G.mode; G.mode = 'paused'; Core.panel(`<div class="card"><h2>Pauza</h2><p>Przeciągaj palcem po ekranie, żeby skręcać. Nie musisz go odrywać.</p><button class="go" id="res">Wracam do gry</button><div class="row"><button class="alt" id="home">Menu</button></div></div>`, 'shade'); $('#res').onclick = () => pause(); $('#home').onclick = menu; }

  // ---------- pętla ----------
  const target = new V3(), tl = new V3();
  e.run((dt, now) => {
    if (G.mode === 'paused') return;
    const mv = P.mv, cine = G.cine > 0;
    if (G.walls.scale.y < 1) G.walls.scale.y = Math.min(1, G.walls.scale.y + dt * 2.2);
    if (G.mode === 'ready' && (G.t += dt) > 1.1) G.mode = 'play';
    if (cine) { G.cine -= dt; if (G.cine < 1.5 && !G.cineDone) { G.cineDone = true; dress(stage); fx.burst(dogG.position.x, .8, dogG.position.z, ['#ffd24a', '#fff', '#ff7aa8', '#6df0c2'], 60, 6, .12); hud(); save.save(); } dogG.rotation.y += dt * 5; }
    if (G.mode === 'play' && !cine) {
      G.power = Math.max(0, G.power - dt); G.inv = Math.max(0, G.inv - dt); if ((G.comboT -= dt) < 0) G.combo = 0;
      if (G.wasP && !G.power) G.foes.forEach(f => f.m.scare(false)); G.wasP = G.power > 0;
      mv.speed = G.power > 0 ? 5.5 : 4.1; mv.step(dt);
      if (G.power > 0 && mv.moving && Math.random() < dt * 40) fx.burst(dogG.position.x, .15, dogG.position.z, ['#fff', '#ffe08a', '#d6f53a'], 1, 1.2, .1, 2);
      if (G.bonus && (G.bonus.t -= dt) < 0) { boneM.removeFromParent(); G.bonus = null; }
      for (const f of G.foes) {
        const g = f.m.g;
        if (f.dead) { f.dead -= dt; if (f.fly) { g.position.x += f.fly.vx * dt; g.position.z += f.fly.vz * dt; f.fly.vy -= 16 * dt; g.position.y += f.fly.vy * dt; g.rotation.x += dt * 11; g.rotation.z += dt * 8; if (g.position.y < -6) { f.fly = null; g.visible = false; } } if (f.dead <= 0) { f.dead = 0; f.fly = null; g.visible = true; g.rotation.set(0, 0, 0); g.position.y = 0; f.wait = 1; f.mv.x = P.bx; f.mv.y = P.by; f.mv.t = f.mv.dx = f.mv.dy = 0; f.m.scare(G.power > 0); fx.burst(wx(P.bx), .3, wz(P.by), ['#6df0c2', '#fff'], 12, 3); } continue; }
        if (f.wait > 0) f.wait -= dt; else { f.mv.speed = G.power > 0 ? 1.9 : Math.min(3.9, 1.95 + Math.min(G.level, 9) * .2 + (kib.size < 15 ? .35 : 0)); f.mv.step(dt); }
        g.position.set(wx(f.mv.px), f.wait > 0 ? .08 : 0, wz(f.mv.py)); g.rotation.y = f.mv.face; f.m.update(dt, f.wait > 0 ? 0 : 1);
        if (G.power > 0 && G.power < 2) f.m.scare(Math.sin(now * 18) > 0);
        if (Math.hypot(f.mv.px - mv.px, f.mv.py - mv.py) < .72) { if (G.power > 0) bust(f); else if (!G.inv && f.wait <= 0) { die(); break; } }
      }
    }
    if (G.mode === 'dying') { G.t += dt; dog.g.rotation.y += dt * 13; const k = Math.max(.05, 1 - G.t * .75); dogG.scale.setScalar(dogS * k); if (G.t > 1.25) { if (G.lives > 0) { place(); G.mode = 'ready'; G.t = .4; } else { G.mode = 'over'; document.body.className = 'menu'; place(); G.foes.forEach(f => f.m.g.visible = false); overPanel(); } } }
    if (G.mode === 'won' && !cine) { G.t += dt; if (Math.random() < dt * 9) fx.burst(rnd(5, -5), 1, rnd(7, -7), ['#ffd24a', '#ff7aa8', '#6df0c2', '#fff', '#35c4ff'], 14, 5, .1); if (G.t > .9 && !G.shown) { G.shown = true; wonPanel(); } } else if (G.mode !== 'won') G.shown = false;
    // pies
    dogS = lerp(dogS, STAGES[stage].s * (cine && !G.cineDone ? .75 : 1), Math.min(1, dt * 7));
    if (G.mode !== 'dying') dogG.scale.setScalar(dogS * (G.power > 0 ? 1.12 : 1));
    const party = G.mode === 'won' || G.mode === 'menu' || G.mode === 'over';
    dogG.position.set(wx(mv.px), cine ? Math.sin(Math.min(1, (2.4 - G.cine) / 2.4) * Math.PI) * .6 : G.mode === 'won' ? Math.abs(Math.sin(now * 7)) * .35 : 0, wz(mv.py));
    if (!cine) dogG.rotation.y = party ? .35 + Math.sin(now * .7) * .35 : mv.face;
    dog.lean = mv.turn; dog.happy = party || G.power > 0 ? 1 : .45; const near = mv.moving && G.combo > 0; dog.mouth = lerp(dog.mouth, G.power > 0 ? .75 : near ? .4 + .4 * Math.sin(now * 24) : party ? .3 : 0, .4);
    G.walls.visible = kibM.visible = !(G.mode === 'menu' || G.mode === 'over' || G.mode === 'won' && G.t > .5 && !cine); balls.forEach(b => b.m.visible = G.walls.visible); G.dock.visible = G.walls.visible;
    dogG.visible = !(G.inv > 0 && G.mode === 'play' && Math.sin(now * 30) > .4);
    dog.update(dt, G.mode === 'play' && mv.moving && !cine ? (G.power > 0 ? 1.3 : 1) : 0, G.power > 0 ? 21 : 16);
    // chrupki i piłki lekko podskakują
    kibM.count = kib.size; let n = 0; for (const k of kib.values()) { const b = Math.sin(now * 3 + k.x * .7 + k.y * .5) * .05; kibM.setMatrixAt(n++, M4.makeRotationY(k.a + now * .6).scale(K).setPosition(wx(k.x), .16 + b, wz(k.y))); } kibM.instanceMatrix.needsUpdate = true;
    balls.forEach(b => { b.m.position.y = .32 + Math.abs(Math.sin(now * 4 + b.x)) * .3; b.m.rotation.x = now * 3; }); if (boneM) boneM.rotation.y = now * 2.5;
    fx.update(dt);
    // kamera: zbliżenie w menu i przy dorastaniu, cała plansza w grze
    if (party && G.mode !== 'won' || cine || G.mode === 'won' && G.t > .5) { const d = cine ? 10 : 9; target.set(dogG.position.x, .36 * d, dogG.position.z + d); tl.set(dogG.position.x, cine ? .8 : G.mode === 'menu' ? .45 : -.35, dogG.position.z); } else { target.copy(view.pos); tl.copy(view.look); }
    const k = 1 - Math.exp(-dt * 4.5); e.pos.lerp(target, k); e.look.lerp(tl, k); e.scene.background.lerp(new THREE.Color(G.power > 0 ? '#e0a100' : G.room.bg), Math.min(1, dt * 5));
  });
  Core.input(d => { if (['play', 'ready'].includes(G.mode)) P.mv.want = d; }, c => { if (c === 'Escape' || c === 'KeyP') pause(); else if (c === 'Enter' || c === 'Space') $('#panel .go')?.click(); });
  Core.chrome({ pause }); menu(); e.pos.copy(target.set(0, 3, 14)); window.G = G; window.DBG = { P, S, dog, kib: () => kib, field: (x, y) => grid.field(x, y), grid: () => grid, e };
}
