/* Wariant 2: PSNEJK. Park, kamera za psem, sznurek szczeniąt jak w Snake'u. */
{
  const { $, rnd, pick, lerp, clamp, DIRS, audio, buzz, Mover } = Core, V3 = THREE.Vector3, M4 = new THREE.Matrix4();
  const PUPS = 'Fafik,Tosia,Bruno,Luna,Boki,Figa,Rufus,Kluska,Gacek,Pestka,Dżeki,Mufka,Bajtel,Nuka,Ciapek,Zuzia,Borys,Chrupka,Tofik,Szyszka,Maks,Iskra,Pączek,Hera'.split(','), CO = Object.keys(Models.COATS), COL = ['#e23d3d', '#2d7ff0', '#ff9d2e', '#9b5de5', '#13b5a6', '#ff6fa8'], GE = [null, null, 'bandana', 'kwiaty', 'czapka', null, 'okulary'];
  const mkPup = (i, lite = true) => { const d = Models.boxer({ lite, puppy: 1, coat: CO[i % CO.length], collar: COL[(i * 5 + (i / 6 | 0)) % 6] }); if (GE[i % 7]) d.gear(GE[i % 7]); return d; };
  const PARKS = [
    { n: 'Park Miejski', sky: '#8fd3ea', grass: ['#93d169', '#87c75e'], path: '#f2dcae', hedge: ['#2f9147', '#3aa653', '#27803d'], fl: ['#fff', '#ff7aa8', '#ffd23e'], sun: '#fff3df' },
    { n: 'Jesienna aleja', sky: '#f6c98f', grass: ['#d9b457', '#cfa74b'], path: '#f6e6c8', hedge: ['#cf5a26', '#e07a2c', '#b9441f'], fl: ['#ffd23e', '#ffe9a8', '#8f2f1a'], sun: '#ffdcae' },
    { n: 'Zimowy skwer', sky: '#bfe0f2', grass: ['#f2f8fb', '#e4eff6'], path: '#c6dbe8', hedge: ['#2c7a6b', '#e9f6fa', '#35907d'], fl: ['#ff4d5e', '#fff', '#ff4d5e'], sun: '#ffffff' },
    { n: 'Lawendowy ogród', sky: '#d9c7f2', grass: ['#a9d183', '#9dc777'], path: '#fbe8d8', hedge: ['#7d5bc4', '#9474da', '#6a49b0'], fl: ['#fff', '#ffc7e2', '#ffd23e'], sun: '#ffe9d9' }
  ];
  const save = Core.store('w2', { album: [], level: 1, best: 0 }), S = save.v;
  const e = Core.engine({ bg: '#8fd3ea', fov: 40, shadow: 11 }), fx = Core.particles(e.scene), shot = Core.portraits(e), pics = {};
  const pic = i => pics[i] || (pics[i] = shot(mkPup(i, false), 200));
  const G = { mode: 'menu', level: S.level, score: 0, lives: 3, bark: 0, inv: 0, cats: [], pups: [], line: [], done: 0 };
  const dog = Models.boxer({ coat: 'plowy' }), dogG = Models.grp(e.scene); dogG.add(dog.g); dog.g.position.z = -.25; dog.gear('bandana');
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, .06, 8, 48), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true })); ring.rotation.x = Math.PI / 2; ring.visible = false; e.scene.add(ring);
  const STAGE = 3.6; // w menu psy pozują na trawie przed parkiem
  let world, grid, ox, oz, mv, home, trail = [], bones, bonesM, park, houseM, beam, field, mapT = 0; const wx = x => x - ox, wz = y => y - oz;

  function house() {
    const s = new THREE.Shape(); s.moveTo(-.95, 0); s.lineTo(-.95, 1.05); s.lineTo(0, 1.85); s.lineTo(.95, 1.05); s.lineTo(.95, 0); s.lineTo(.5, 0); s.lineTo(.5, .62); s.absarc(0, .62, .5, 0, Math.PI, false); s.lineTo(-.5, 0);
    const wall = new THREE.ExtrudeGeometry(s, { depth: .14, bevelSize: .03, bevelThickness: .03 }), b = (w, h, d, c, p, r) => [Models.rbox(w, h, d, .06), c, p, r];
    return Models.mesh(Models.memo('house', () => Models.bake([[wall, '#ffb84d', [0, 0, .45]], [wall, '#ffb84d', [0, 0, -.75]], b(.14, 1.1, 1.3, '#f0a233', [-.9, .55, -.1]), b(.14, 1.1, 1.3, '#f0a233', [.9, .55, -.1]), b(1.5, .16, 1.75, '#e2455a', [-.55, 1.56, -.05], [0, 0, .7]), b(1.5, .16, 1.75, '#e2455a', [.55, 1.56, -.05], [0, 0, -.7]), b(1.7, .06, 1.2, '#4a2a1c', [0, .03, -.1]), [Models.bone(), '#fff8ec', [0, 1.32, .68], [Math.PI / 2, 0, 0], .95]])), Models.PLASTIC);
  }
  function build() {
    if (world) { e.scene.remove(world); world.traverse(o => o.userData.own && (o.geometry.dispose(), o.material.map?.dispose())); }
    G.cats.forEach(c => c.m.g.removeFromParent()); G.pups.forEach(p => p.g.removeFromParent());
    park = PARKS[(G.level - 1) % PARKS.length]; e.scene.background.set(park.sky); e.scene.fog = new THREE.Fog(park.sky, 17, 34); e.sun.color.set(park.sun);
    const big = Math.min(3, G.level - 1); grid = Core.maze(7 + (big > 1 ? 2 : 0), 8 + big, { sym: false, loops: .3 }); ox = (grid.W - 1) / 2; oz = (grid.H - 1) / 2; world = Models.grp(e.scene);
    const T = Core.tex(256, (c, s) => { c.fillStyle = park.path; c.fillRect(0, 0, s, s); c.fillStyle = 'rgba(120,80,30,.13)'; for (let i = 0; i < 90; i++) { c.beginPath(); c.arc(rnd(s), rnd(s), rnd(3, 1), 0, 7); c.fill(); } }, grid.W / 5, grid.H / 5);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(grid.W, grid.H), new THREE.MeshStandardMaterial({ map: T, roughness: 1 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; fl.userData.own = 1; world.add(fl);
    const gr = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshStandardMaterial({ map: Core.tex(64, (c, s) => { c.fillStyle = park.grass[0]; c.fillRect(0, 0, s, s); c.fillStyle = park.grass[1]; c.fillRect(0, 0, s, s / 2); }, 1, 22), roughness: 1 })); gr.rotation.x = -Math.PI / 2; gr.position.y = -.02; gr.receiveShadow = true; gr.userData.own = 1; world.add(gr);
    home = { x: (grid.W >> 2) * 2 + 1, y: grid.H - 2 };
    // żywopłoty: zaokrąglony rdzeń i kępki liści
    const hw = new THREE.Mesh(Core.wallGeo(grid, .62, .62, park.hedge[0], .2), Models.FUR); hw.castShadow = hw.receiveShadow = true; hw.userData.own = 1; world.add(hw);
    const cells = []; for (let y = 0; y < grid.H; y++) for (let x = 0; x < grid.W; x++) if (grid.wall(x, y)) cells.push([x, y]);
    const N = cells.length * 5, leaf = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.24, 1), new THREE.MeshStandardMaterial({ roughness: .9 }), N), c = new THREE.Color(), q = new THREE.Quaternion(), s = new V3(), p = new V3(); leaf.castShadow = true; leaf.receiveShadow = true;
    const fw = []; let k = 0; for (const [x, y] of cells) { const L = grid.wall(x + 1, y) && x + 1 < grid.W || grid.wall(x - 1, y) && x > 0; const V = grid.wall(x, y + 1) && y + 1 < grid.H || grid.wall(x, y - 1) && y > 0; for (let i = 0; i < 5; i++) { const a = rnd(.5, -.5), b = rnd(.2, -.2), X = wx(x) + (L && (!V || i % 2) ? a : b), Z = wz(y) + (V && (!L || i % 2 === 0) ? a : b), z = rnd(1.25, .75); leaf.setMatrixAt(k, M4.compose(p.set(X, rnd(.66, .5), Z), q.setFromAxisAngle(s.set(0, 1, 0), rnd(6)), s.set(z, z * .8, z))); leaf.setColorAt(k++, c.set(pick(park.hedge))); if (Math.random() < .13) fw.push([X, .8, Z]); } } world.add(leaf);
    const fm = new THREE.InstancedMesh(Models.memo('fl', () => { const l = []; for (let j = 0; j < 5; j++) l.push([Models.sph(.055, 6), '#fff', [Math.cos(j * 1.257) * .07, 0, Math.sin(j * 1.257) * .07], [0, 0, 0], [1, .5, 1]]); l.push([Models.sph(.045, 6), '#ffb400', [0, .025, 0]]); return Models.bake(l); }), Models.PLASTIC, fw.length); fw.forEach((f, i) => { fm.setMatrixAt(i, M4.makeRotationY(rnd(6)).setPosition(...f)); fm.setColorAt(i, c.set(pick(park.fl))); }); world.add(fm);
    // drzewa dookoła parku
    const tr = new THREE.InstancedMesh(Models.memo('tree', () => Models.bake([[new THREE.CylinderGeometry(.16, .24, 1.3, 8), '#7a4a2a', [0, .65, 0]], [Models.sph(.9, 14), '#fff', [0, 1.8, 0]], [Models.sph(.65, 12), '#eee', [.5, 2.3, .2]], [Models.sph(.6, 12), '#ddd', [-.5, 2.2, -.1]]])), Models.FUR, 46); for (let i = 0; i < 46; i++) { const sd = i % 3, u = rnd(1.15, -1.15), o = rnd(5, 1.6), X = sd < 2 ? (sd ? 1 : -1) * (ox + o) : u * ox, Z = sd < 2 ? u * oz : -oz - o, z = rnd(1.4, .8); tr.setMatrixAt(i, M4.compose(p.set(X, 0, Z), q.setFromAxisAngle(s.set(0, 1, 0), rnd(6)), s.set(z, z, z))); tr.setColorAt(i, c.set(pick(park.hedge))); } tr.castShadow = true; world.add(tr);
    houseM = house(); houseM.position.set(wx(home.x), 0, wz(home.y) + 2.45); houseM.rotation.y = Math.PI; houseM.scale.setScalar(1.0); world.add(houseM);
    beam = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, .06, 32), new THREE.MeshBasicMaterial({ color: '#ffd23e', transparent: true, opacity: .75 })); beam.position.set(wx(home.x), .04, wz(home.y)); beam.userData.own = 1; world.add(beam);
    // rozmieszczenie
    const hf = grid.field(home.x, home.y), free = grid.free().filter(([x, y]) => hf[y * grid.W + x] > 3).sort(() => Math.random() - .5), far = free.filter(([x, y]) => hf[y * grid.W + x] > 7 && x % 2 && y % 2), used = [];
    const take = () => { let b = far.find(f => used.every(u => Math.abs(u[0] - f[0]) + Math.abs(u[1] - f[1]) > 5)) || pick(far); used.push(b); return b; };
    const n = Math.min(7, 2 + G.level), left = PUPS.map((_, i) => i).filter(i => !S.album.includes(i)), all = [...left, ...PUPS.map((_, i) => i).sort(() => Math.random() - .5)]; G.got = [];
    G.pups = [...new Set(all)].slice(0, n).map((id, i) => { const [x, y] = take(), d = mkPup(id), g = Models.grp(e.scene); g.add(d.g); g.scale.setScalar(.5); d.g.position.z = -.2; g.position.set(wx(x), 0, wz(y)); return { id, d, g, st: 'lost', x, y, face: rnd(6), t: rnd(5) }; });
    bones = new Map(); free.slice(0, 26 + G.level * 4).forEach(([x, y]) => bones.set(x + ',' + y, [x, y])); bonesM = new THREE.InstancedMesh(Models.bone(), Models.PLASTIC, bones.size); bonesM.castShadow = true; bonesM.frustumCulled = false; world.add(bonesM);
    G.cats = [['#8c8fa3', '#565a70'], ['#f08a34', '#c2601a'], ['#3d3f4d', '#23242e'], ['#e8d3b4', '#a67c52'], ['#7b8d5a', '#53633a']].slice(0, Math.min(5, 1 + G.level)).map((k, i) => { const m = Models.cat(...k), [x, y] = take(); m.g.scale.setScalar(1.15); e.scene.add(m.g); const c = { m, i, scared: 0, nap: 0, mv: new Mover(grid.open, x, y, 1.8) }; c.mv.choose = v => catBrain(c, v); return c; });
    mv = new Mover(grid.open, home.x, home.y, 3.9); mv.cell = onCell; mv.face = 0; trail = []; G.line = []; G.done = 0; G.bark = .34; field = hf; G.total = n;
  }
  function catBrain(c, m) {
    const o = DIRS.filter(([a, b]) => grid.open(m.x + a, m.y + b)), f = o.filter(([a, b]) => !(a === -m.dx && b === -m.dy)), ops = f.length ? f : o, at = d => field[(m.y + d[1]) * grid.W + m.x + d[0]];
    if (c.scared > 0) return o.sort((a, b) => at(b) - at(a))[0];
    const d = field[m.y * grid.W + m.x], see = d >= 0 && d < 4 + Math.min(4, G.level * .5); c.hunt = see && !G.inv && d > 0; return see && Math.random() < .82 ? ops.sort((a, b) => at(a) - at(b))[0] : pick(ops);
  }
  const V = (y = 1.2) => new V3(dogG.position.x, y, dogG.position.z);
  function hud() { $('#score').textContent = G.score; $('#lives').innerHTML = Core.hearts(G.lives); $('#quest').innerHTML = `<b>${G.done}/${G.total}</b><br>w budzie${G.line.length ? `<br>prowadzisz ${G.line.length}` : ''}`; $('#bark').style.setProperty('--p', clamp(G.bark) * 100 + '%'); $('#bark').classList.toggle('rdy', G.bark >= .33); }
  function onCell(x, y) {
    field = grid.field(x, y); const k = x + ',' + y;
    if (bones.delete(k)) { G.bark = Math.min(1, G.bark + .085); G.score += 10; G.cn = (G.cn || 0) + 1; audio.play('eat', G.cn % 6); fx.burst(wx(x), .35, wz(y), ['#fff3dc', '#ffd23e'], 5, 1.8, .06); hud(); }
    if (x === home.x && y === home.y && G.line.length) deliver();
  }
  function deliver() {
    const n = G.line.length; G.line.forEach((p, i) => { p.st = 'home'; p.t = -i * .22; }); G.line = []; G.done += n; const pts = 100 * n * n; G.score += pts; audio.play('level'); buzz([30, 30, 60]); Core.pop(e, V(1.8), '+' + pts, 'big'); fx.burst(dogG.position.x, 1, dogG.position.z, park.fl.concat('#ffd23e'), 40, 5, .1);
    if (n > 1) Core.banner(n + (n < 5 ? ' szczeniaki naraz!' : ' szczeniaków naraz!'), 'Bonus ' + n + '×' + n, 1700); hud();
    if (G.done === G.total) { G.mode = 'won'; G.t = 0; audio.play('win'); S.level = G.level + 1; S.best = Math.max(S.best, G.score); save.save(); }
  }
  function doBark() {
    if (G.mode !== 'play' || G.bark < .33) return; G.bark -= .33; audio.play('bark'); buzz(50); e.shake = .35; G.ring = 0; G.woof = .3; Core.pop(e, V(1.9), 'HAU!', 'big');
    G.cats.forEach(c => { if (Math.hypot(c.mv.px - mv.px, c.mv.py - mv.py) < 5) { c.scared = 4.5; c.nap = 0; c.m.scare(true); const m = c.mv; if (m.moving) { const a = field[m.y * grid.W + m.x], b = field[(m.y + m.dy) * grid.W + m.x + m.dx]; if (b < a) { m.x += m.dx; m.y += m.dy; m.dx *= -1; m.dy *= -1; m.t = 1 - m.t; } } G.score += 25; } }); hud();
  }
  function scatter(i, c) { const lost = G.line.splice(i); lost.forEach(p => { p.st = 'run'; const [x, y] = nearest(p.g.position); const F = grid.free().filter(([a, b]) => { const d = Math.abs(a - x) + Math.abs(b - y); return d > 3 && d < 9; }); p.path = route(x, y, ...pick(F)); }); c.nap = 2.2; audio.play('ouch'); buzz([60, 40, 60]); e.shake = .4; Core.pop(e, lost[0].g.position.clone().setY(1), 'Uciekają!'); hud(); }
  const nearest = p => { const x = Math.round(p.x + ox), y = Math.round(p.z + oz); if (grid.open(x, y)) return [x, y]; return DIRS.map(([a, b]) => [x + a, y + b]).find(([a, b]) => grid.open(a, b)) || [mv.x, mv.y]; };
  function route(x, y, tx, ty) { const F = grid.field(tx, ty), o = []; let n = 0; while (F[y * grid.W + x] > 0 && n++ < 60) { const [a, b] = DIRS.find(([a, b]) => grid.open(x + a, y + b) && F[(y + b) * grid.W + x + a] < F[y * grid.W + x]); x += a; y += b; o.push([x, y]); } return o.length ? o : [[x, y]]; }
  function hurt() { G.lives--; G.inv = 2.6; e.shake = .7; e.slow = .1; audio.play('ouch'); buzz([80, 40, 120]); fx.burst(dogG.position.x, .7, dogG.position.z, ['#ff4d6d', '#fff'], 18, 4); Core.pop(e, V(1.7), 'Auć!', 'big'); hud(); if (G.lives <= 0) { G.mode = 'over'; G.t = 0; S.best = Math.max(S.best, G.score); save.save(); audio.play('lose'); setTimeout(over, 700); } }

  const faces = a => `<div class="found">${a.map(i => `<figure><img src="${pic(i)}" alt="">${PUPS[i]}</figure>`).join('')}</div>`;
  const over = () => { if (G.mode !== 'over') return; Core.panel(`<div class="card"><h2>Koty górą!</h2><div class="big">${G.score}</div><p>Rekord ${S.best}. W albumie masz ${S.album.length} z ${PUPS.length} szczeniąt.</p><button class="go" id="again">Jeszcze raz</button><div class="row"><button class="alt" id="home">Menu</button></div></div>`, 'shade'); $('#again').onclick = start; $('#home').onclick = menu; };
  const won = () => { const nw = G.got, l = PUPS.length; Core.panel(`<div class="card"><h2>${nw.length ? 'Nowe w albumie' : 'Wszystkie w domu!'}</h2>${faces(nw.length ? nw : G.pups.map(p => p.id))}<div class="big">${G.score}</div><div class="bar"><i style="width:${S.album.length / l * 100}%"></i></div><p>Album: ${S.album.length} z ${l}</p><button class="go" id="next">Dalej: ${PARKS[G.level % PARKS.length].n}</button></div>`); $('#next').onclick = () => { G.level++; Core.hide(); build(); begin(); }; };
  function begin() { G.mode = 'play'; G.inv = 1.5; document.body.className = ''; hud(); Core.banner(park.n, `Znajdź ${G.total} ${G.total < 5 ? 'szczeniaki' : 'szczeniąt'}`); }
  function start() { G.score = 0; G.lives = 3; Core.hide(); build(); begin(); audio.music({ bpm: 112, chords: [[60, 0], [65, 0], [57, 1], [67, 0]], bass: 'x.....x.x...x...', lead: '0...2.1...4...2.5...4.2...1.....' }); }
  function menu() {
    G.mode = 'menu'; G.level = S.level; G.lives = 3; document.body.className = 'menu'; audio.music(null); build(); G.cats.forEach(c => c.m.g.visible = false); G.pups.slice(0, 3).forEach((p, i) => { p.st = 'pose'; p.g.position.set(wx(home.x) + [-1.0, 1.05, -.1][i], 0, wz(home.y) + STAGE + [.55, .5, 1.3][i]); p.face = [.5, -.5, .1][i]; });
    Core.panel(`<div class="top"><h1>Psnejk</h1><p>Znajdź zagubione szczeniaki i zaprowadź je sznurkiem do budy. Uważaj na koty, a w razie czego: hau!</p></div><button class="go" id="play">Graj, park ${G.level}</button><div class="row"><button class="alt" id="alb">Album ${S.album.length}/${PUPS.length}</button><button class="alt" id="back">Inne warianty</button></div>`);
    $('#play').onclick = start; $('#back').onclick = Core.back; $('#alb').onclick = album;
  }
  function album() { Core.panel(`<h2>Album szczeniąt</h2><p style="margin:0 0 10px">Uratowane: ${S.album.length} z ${PUPS.length}</p><div class="album scrolls">${PUPS.map((n, i) => S.album.includes(i) ? `<div><img src="${pic(i)}" alt="">${n}</div>` : `<div class="no"><img src="${pic(i)}" alt="">?</div>`).join('')}</div><button class="go" id="bk" style="margin-top:12px">Wróć</button>`, 'book'); $('#bk').onclick = menu; }
  function pause(force) { if (G.mode === 'paused') { if (force === true) return; G.mode = 'play'; Core.hide(); return; } if (G.mode !== 'play') return; G.mode = 'paused'; Core.panel(`<div class="card"><h2>Pauza</h2><p>Kości ładują szczekanie. Im więcej szczeniaków przyprowadzisz naraz, tym większy bonus.</p><button class="go" id="res">Wracam do gry</button><div class="row"><button class="alt" id="home">Menu</button></div></div>`, 'shade'); $('#res').onclick = () => pause(); $('#home').onclick = menu; }
  function drawMap() { const c = $('#map'), x = c.getContext('2d'), s = 184 / grid.W, h = Math.round(grid.H * s); if (c.height !== h) c.height = h; x.clearRect(0, 0, 184, h); x.fillStyle = 'rgba(255,255,255,.26)'; for (let j = 0; j < grid.H; j++) for (let i = 0; i < grid.W; i++) if (grid.open(i, j)) x.fillRect(i * s, j * s, s + .5, s + .5); const dot = (X, Y, r, f) => { x.fillStyle = f; x.beginPath(); x.arc((X + .5) * s, (Y + .5) * s, r, 0, 7); x.fill(); }; dot(home.x, home.y, 11, '#ffd23e'); G.pups.forEach(p => p.st !== 'home' && dot(p.g.position.x + ox, p.g.position.z + oz, 7 + (p.st === 'lost' ? Math.sin(performance.now() / 160) * 2 : 0), '#fff')); G.cats.forEach(k => dot(k.mv.px, k.mv.py, 6, k.scared > 0 ? '#8fb6ff' : '#ff4d5e')); dot(mv.px, mv.py, 9, '#1c120c'); dot(mv.px, mv.py, 6.500, '#f0a050'); }

  const tp = new V3(), tl = new V3(); let zoom = 1;
  const face = (o, a, dt, k = 10) => { const d = Core.mod(a - o.face + Math.PI, Math.PI * 2) - Math.PI; o.face += d * Math.min(1, dt * k); };
  e.run((dt, now) => {
    if (G.mode === 'paused') return; const play = G.mode === 'play';
    if (play) {
      G.inv = Math.max(0, G.inv - dt); mv.speed = 3.9; mv.step(dt); const x = wx(mv.px), z = wz(mv.py), l = trail[0]; if (!l || Math.hypot(l[0] - x, l[1] - z) > .06) { trail.unshift([x, z]); if (trail.length > 260) trail.pop(); }
      for (const c of G.cats) {
        if (c.scared > 0 && (c.scared -= dt) <= 0) c.m.scare(false); if (c.nap > 0) c.nap -= dt; else { c.mv.speed = c.scared > 0 ? 3.4 : c.hunt ? 2.1 + Math.min(1.2, G.level * .15) : 1.6; c.mv.step(dt); }
        c.m.g.position.set(wx(c.mv.px), 0, wz(c.mv.py)); c.m.g.rotation.y = c.mv.face; c.m.update(dt, c.nap > 0 ? 0 : 1, c.scared > 0 ? 20 : 12);
        if (c.scared > 0 || c.nap > 0) continue; const p = c.m.g.position;
        if (!G.inv && Math.hypot(p.x - dogG.position.x, p.z - dogG.position.z) < .75) { hurt(); c.nap = 1.6; if (G.mode !== 'play') break; continue; }
        const i = G.line.findIndex(q => Math.hypot(q.g.position.x - p.x, q.g.position.z - p.z) < .6); if (i >= 0) scatter(i, c);
      }
    } else if (G.mode === 'menu') G.cats.forEach(c => c.m.g.visible = false);
    dogG.scale.setScalar(.82); dogG.position.set(wx(mv.px), G.mode === 'won' ? Math.abs(Math.sin(now * 7)) * .3 : 0, wz(mv.py) + (G.mode === 'menu' ? STAGE : 0)); dogG.rotation.y = G.mode === 'menu' ? .25 + Math.sin(now * .6) * .25 : G.mode === 'won' ? .4 : mv.face; dog.lean = mv.turn; dog.happy = G.line.length || !play ? 1 : .5;
    dogG.visible = !(play && G.inv > 0 && Math.sin(now * 30) > .4); G.woof = Math.max(0, (G.woof || 0) - dt); dog.mouth = lerp(dog.mouth, G.woof > 0 ? 1 : 0, .4); dog.update(dt, play && mv.moving ? 1 : 0, 14);
    if (G.ring != null) { G.ring += dt * 2.6; ring.visible = G.ring < 1; ring.position.set(dogG.position.x, .5, dogG.position.z); ring.scale.setScalar(.3 + G.ring * 5); ring.material.opacity = 1 - G.ring; if (G.ring > 1) G.ring = null; }
    // szczenięta: czekają, idą sznurkiem, uciekają, wskakują do budy
    for (const p of G.pups) {
      const g = p.g; p.t += dt; let sp = 0; p.d.happy = .6;
      if (p.st === 'lost') { g.position.y = Math.max(0, Math.sin(p.t * 3)) * .18; p.d.mouth = Math.max(0, Math.sin(p.t * 3)) * .5; face(p, Math.atan2(dogG.position.x - g.position.x, dogG.position.z - g.position.z), dt, 4);
        if (play && Math.hypot(g.position.x - dogG.position.x, g.position.z - dogG.position.z) < .85) { p.st = 'line'; G.line.push(p); p.d.mouth = 0; G.score += 50; audio.play('yip'); buzz(25); Core.pop(e, V(1.7), PUPS[p.id] + '!', 'big'); fx.burst(g.position.x, .7, g.position.z, ['#ff6fa8', '#ff4d6d', '#fff'], 14, 3, .09); if (!S.album.includes(p.id)) p.fresh = 1; hud(); } }
      if (p.st === 'line') { const i = G.line.indexOf(p), a = trail[Math.min(trail.length - 1, 15 + i * 12)]; if (a) { const dx = a[0] - g.position.x, dz = a[1] - g.position.z, d = Math.hypot(dx, dz), m = Math.min(d, dt * 7); if (d > .02) { g.position.x += dx / d * m; g.position.z += dz / d * m; face(p, Math.atan2(dx, dz), dt); sp = mv.moving ? 1 : 0; } } g.position.y = sp * Math.abs(Math.sin(now * 11 + i)) * .1; p.d.happy = 1; }
      if (p.st === 'run') { const w = p.path[0], dx = wx(w[0]) - g.position.x, dz = wz(w[1]) - g.position.z, d = Math.hypot(dx, dz); if (d < .1) { p.path.shift(); if (!p.path.length) { p.st = 'lost'; } } else { const m = Math.min(d, dt * 4.4); g.position.x += dx / d * m; g.position.z += dz / d * m; face(p, Math.atan2(dx, dz), dt); sp = 1.2; } g.position.y = 0; }
      if (p.st === 'home' && g.visible) { if (p.t > 0) { const k = clamp(p.t * 2); if (!p.from) p.from = g.position.clone(); g.position.set(lerp(p.from.x, wx(home.x), k), Math.sin(k * Math.PI) * .9, lerp(p.from.z, wz(home.y) + 2.2, k)); g.scale.setScalar(.5 * (1 - k * .5)); if (k >= 1) { g.visible = false; audio.play('coin'); if (!S.album.includes(p.id)) { S.album.push(p.id); G.got.push(p.id); save.save(); } } } sp = 1; }
      g.rotation.y = p.face; if (g.visible) p.d.update(dt, sp, 17);
    }
    if (G.mode === 'won') { G.t += dt; if (Math.random() < dt * 8) fx.burst(dogG.position.x + rnd(3, -3), 1.5, dogG.position.z + rnd(2, -2), park.fl.concat('#ff7aa8', '#ffd23e'), 14, 4, .1); if (G.t > 2 && !G.shown) { G.shown = 1; won(); } } else G.shown = 0;
    bonesM.count = bones.size; let n = 0; for (const [x, y] of bones.values()) bonesM.setMatrixAt(n++, M4.makeRotationY(now * 1.5 + x).setPosition(wx(x), .28 + Math.sin(now * 3 + x + y) * .06, wz(y))); bonesM.instanceMatrix.needsUpdate = true;
    beam.scale.setScalar(1 + Math.sin(now * 5) * .1 * (G.line.length ? 1.6 : .5)); beam.material.opacity = G.line.length ? .9 : .4; houseM.scale.y = lerp(houseM.scale.y, G.pups.some(p => p.st === 'home' && p.g.visible) ? 1 + Math.sin(now * 20) * .07 : 1, .3);
    fx.update(dt); if (play && (mapT -= dt) < 0) { mapT = .1; drawMap(); }
    // kamera podąża i lekko wyprzedza ruch; oddala się, gdy sznurek rośnie
    const port = innerHeight / innerWidth, X = dogG.position.x, Z = dogG.position.z; zoom = lerp(zoom, 1 + G.line.length * .045, Math.min(1, dt * 2));
    if (play || G.mode === 'over') { const d = (port > 1.2 ? 1.08 : .86) * zoom; tp.set(X * .92 + mv.dx * .7, 9.4 * d, Z + 7.4 * d); tl.set(X * .92 + mv.dx * .7, 0, Z - .1 + mv.dy * .7); } else { tp.set(X, 2.7, Z - (-8.2)); tl.set(X, G.mode === 'menu' ? .5 : -.7, Z); }
    if (G.mode === 'menu' || G.mode === 'won') { houseM.position.z = wz(home.y) - 1.3 + (G.mode === 'menu' ? STAGE : 0); houseM.rotation.y = 0; } else { houseM.position.z = wz(home.y) + 2.45; houseM.rotation.y = Math.PI; }
    const k = 1 - Math.exp(-dt * 4.5); e.pos.lerp(tp, k); e.look.lerp(tl, k); e.sunAt(e.look.x, e.look.z);
  });
  Core.input(d => { if (G.mode === 'play') mv.want = d; }, c => { if (c === 'Escape' || c === 'KeyP') pause(); else if (c === 'Space' && G.mode === 'play') doBark(); else if (c === 'Enter' || c === 'Space') $('#panel .go')?.click(); });
  $('#bark').addEventListener('pointerdown', ev => { ev.preventDefault(); audio.unlock(); doBark(); });
  Core.chrome({ pause }); menu(); e.pos.set(0, 4, 18); window.G = G; window.DBG = { S, e, mv: () => mv, home: () => home, grid: () => grid, ox: () => [ox, oz], doBark, album };
}
