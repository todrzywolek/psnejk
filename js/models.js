/* Modele 3D rzeźbione w kodzie: bokser (rasa psa), kot, odkurzacz, kaczka, rekwizyty.
   Kształty powstają z pól odległości (SDF) zamienianych na gładką siatkę. */
const Models = (() => {
  const T = THREE, { sin, cos, abs, max, min, hypot, PI } = Math;
  const ss = (a, b, x) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

  // ---- prymitywy ----
  const E = (cx, cy, cz, rx, ry, rz) => (x, y, z) => {
    x -= cx; y -= cy; z -= cz;
    const a = hypot(x / rx, y / ry, z / rz), b = hypot(x / rx / rx, y / ry / ry, z / rz / rz);
    return b < 1e-6 ? -min(rx, ry, rz) : a * (a - 1) / b;
  };
  const C = (ax, ay, az, bx, by, bz, r1, r2 = r1) => {
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = dx * dx + dy * dy + dz * dz;
    return (x, y, z) => {
      x -= ax; y -= ay; z -= az;
      const t = min(1, max(0, (x * dx + y * dy + z * dz) / L));
      return hypot(x - dx * t, y - dy * t, z - dz * t) - (r1 + (r2 - r1) * t);
    };
  };
  const B = (cx, cy, cz, hx, hy, hz, r) => (x, y, z) => {
    const a = abs(x - cx) - hx + r, b = abs(y - cy) - hy + r, c = abs(z - cz) - hz + r;
    return hypot(max(a, 0), max(b, 0), max(c, 0)) + min(max(a, b, c), 0) - r;
  };
  const sm = f => (x, y, z) => f(abs(x), y, z);            // symetria lewo/prawo
  const U = (k, ...p) => (x, y, z) => {                     // gładka suma
    let d = p[0](x, y, z);
    for (let i = 1; i < p.length; i++) {
      const e = p[i](x, y, z), h = max(k - abs(d - e), 0) / k;
      d = min(d, e) - h * h * k / 4;
    }
    return d;
  };

  // ---- SDF -> siatka (surface nets) ----
  function sculpt(f, lo, hi, h) {
    const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1;
    const V = new Float32Array(nx * ny * nz), I = new Int32Array(nx * ny * nz).fill(-1);
    const id = (i, j, k) => i + nx * (j + ny * k), pos = [], nor = [], idx = [];
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
      V[id(i, j, k)] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
    const ED = [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
    const c = new Float32Array(8);
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let m = 0;
      for (let q = 0; q < 8; q++) { c[q] = V[id(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (c[q] < 0) m |= 1 << q; }
      if (!m || m === 255) continue;
      let x = 0, y = 0, z = 0, n = 0;
      for (const [a, b] of ED) if ((c[a] < 0) !== (c[b] < 0)) {
        const t = c[a] / (c[a] - c[b]);
        x += (a & 1) + ((b & 1) - (a & 1)) * t; y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++;
      }
      x = lo[0] + (i + x / n) * h; y = lo[1] + (j + y / n) * h; z = lo[2] + (k + z / n) * h;
      I[id(i, j, k)] = pos.length / 3; pos.push(x, y, z);
      const e = h * .5, gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), l = hypot(gx, gy, gz) || 1;
      nor.push(gx / l, gy / l, gz / l);
    }
    const quad = (a, b, c, d, flip) => flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d);
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const s = V[id(i, j, k)] < 0;
      if (s !== V[id(i + 1, j, k)] < 0) quad(I[id(i, j-1, k-1)], I[id(i, j, k-1)], I[id(i, j, k)], I[id(i, j-1, k)], !s);
      if (s !== V[id(i, j + 1, k)] < 0) quad(I[id(i-1, j, k-1)], I[id(i-1, j, k)], I[id(i, j, k)], I[id(i, j, k-1)], !s);
      if (s !== V[id(i, j, k + 1)] < 0) quad(I[id(i-1, j-1, k)], I[id(i, j-1, k)], I[id(i, j, k)], I[id(i-1, j, k)], !s);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    return g;
  }
  // kopia geometrii z kolorem liczonym dla każdego wierzchołka
  function paint(g, fn) {
    const p = g.attributes.position, a = new Float32Array(p.count * 3), c = new T.Color();
    for (let i = 0; i < p.count; i++) { fn(p.getX(i), p.getY(i), p.getZ(i), c); a[i*3] = c.r; a[i*3+1] = c.g; a[i*3+2] = c.b; }
    const o = new T.BufferGeometry();
    o.setAttribute('position', p); o.setAttribute('normal', g.attributes.normal); o.setIndex(g.index);
    o.setAttribute('color', new T.BufferAttribute(a, 3));
    return o;
  }
  // scala proste bryły w jedną siatkę: [geometria, kolor, [x,y,z], [rx,ry,rz], skala]
  function bake(list) {
    const P = [], N = [], K = [], m = new T.Matrix4(), nm = new T.Matrix3(), v = new T.Vector3(), c = new T.Color();
    for (const [g0, col, p = [0,0,0], r = [0,0,0], s = 1] of list) {
      const g = g0.index ? g0.toNonIndexed() : g0, S = Array.isArray(s) ? s : [s, s, s];
      m.compose(v.set(...p), new T.Quaternion().setFromEuler(new T.Euler(...r)), new T.Vector3(...S)); nm.getNormalMatrix(m);
      const gp = g.attributes.position, gn = g.attributes.normal, gc = col == null && g.attributes.color; if (!gc) c.set(col);
      for (let i = 0; i < gp.count; i++) {
        v.fromBufferAttribute(gp, i).applyMatrix4(m); P.push(v.x, v.y, v.z);
        v.fromBufferAttribute(gn, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z);
        gc ? K.push(gc.getX(i), gc.getY(i), gc.getZ(i)) : K.push(c.r, c.g, c.b);
      }
    }
    const o = new T.BufferGeometry();
    o.setAttribute('position', new T.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); o.setAttribute('color', new T.Float32BufferAttribute(K, 3));
    return o;
  }
  // materiał z delikatnym światłem krawędziowym, żeby postacie odcinały się od tła
  function mat(o = {}, rim = .35, rimCol = '#ffe2bd') {
    const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: .72, ...o });
    if (rim) m.onBeforeCompile = s => {
      s.uniforms.rimC = { value: new T.Color(rimCol).multiplyScalar(rim) };
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 rimC;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += rimC*pow(1.-clamp(dot(normalize(vNormal),normalize(vViewPosition)),0.,1.),3.);');
    };
    return m;
  }
  const FUR = mat(), GLOSS = mat({ roughness: .18 }, 0), PLASTIC = mat({ roughness: .35 }, .25, '#ffffff'), GLOW = new T.MeshBasicMaterial({ vertexColors: true });
  const sph = (r = 1, n = 16) => new T.SphereGeometry(r, n, Math.ceil(n * .7));
  const mesh = (g, m = FUR, sh = true) => { const o = new T.Mesh(g, m); o.castShadow = sh; return o; };
  const grp = (p, x = 0, y = 0, z = 0) => { const g = new T.Group(); g.position.set(x, y, z); p && p.add(g); return g; };

  // ================= BOKSER =================
  const COATS = {
    plowy:     { name: 'Płowy',         base: '#d08a42', dark: '#a9642a', mask: '#231815', white: '#fff7ea', ear: '#8d5026' },
    pregowany: { name: 'Pręgowany',     base: '#a5672f', dark: '#7c4820', mask: '#1d1412', white: '#fff7ea', ear: '#4b2c1a', stripe: '#2c1a12' },
    mahon:     { name: 'Mahoniowy',     base: '#a9501f', dark: '#7d3613', mask: '#211512', white: '#fff7ea', ear: '#67290f' },
    bialy:     { name: 'Biały',         base: '#fdf4e6', dark: '#efdfca', mask: '#f2ded0', white: '#fffaf2', ear: '#eccfb4', patch: '#3b2820' },
    zloty:     { name: 'Złocisty',      base: '#eab660', dark: '#c98a3a', mask: '#2a1b15', white: '#fffaf0', ear: '#b5762f' },
    ciemny:    { name: 'Ciemna pręga',  base: '#5b3a25', dark: '#3b2417', mask: '#171010', white: '#fff7ea', ear: '#22150f', stripe: '#1c110d' }
  };
  const shapes = {}, coats = {};
  function boxerShapes(q) {
    if (shapes[q]) return shapes[q];
    const h = q ? .05 : .032, S = {};
    S.body = sculpt(U(.14,
      E(0, .84, .30, .285, .345, .38), E(0, .93, -.12, .215, .215, .42), E(0, .93, -.46, .235, .235, .26),
      sm(E(.17, .80, .36, .13, .24, .19)), C(0, 1.0, .46, 0, 1.36, .70, .215, .175), E(0, .74, .52, .15, .2, .16)),
      [-.45, .38, -.85], [.45, 1.66, 1.02], h);
    S.head = sculpt(U(.075,
      E(0, .13, .06, .245, .225, .25), sm(E(.15, .02, .10, .12, .15, .17)),
      B(0, .005, .36, .165, .105, .15, .085), sm(E(.095, -.055, .385, .095, .125, .135)),
      sm(E(.095, .215, .215, .085, .055, .06)), E(0, .075, .46, .09, .05, .06), C(0, 0, -.05, 0, -.12, -.12, .17)),
      [-.36, -.38, -.36], [.36, .46, .66], h * .8);
    S.jaw = sculpt(U(.05, E(0, -.02, .20, .125, .06, .165), E(0, .015, .30, .10, .05, .07)), [-.2, -.13, -.02], [.2, .12, .42], h * .75);
    S.ear = sculpt((x, y, z) => { const b = x - .05 * sin(max(0, -y) * 6); return U(.03, E(0, -.12, .02, .034, .165, .115), E(0, -.01, 0, .045, .06, .085))(b, y, z); }, [-.09, -.33, -.15], [.15, .09, .18], h * .6);
    S.fu = sculpt(U(.06, C(0, .02, 0, 0, -.34, 0, .105, .072)), [-.17, -.46, -.17], [.17, .17, .17], h * .85);
    S.paw = sculpt(U(.05, C(0, 0, 0, 0, -.29, .01, .072, .062), E(0, -.345, .055, .095, .06, .125), sm(E(.045, -.345, .135, .042, .048, .05))), [-.16, -.45, -.15], [.16, .13, .26], h * .75);
    S.bu = sculpt(U(.08, E(0, -.08, .01, .125, .22, .185), C(0, -.15, .03, 0, -.36, .08, .11, .075)), [-.19, -.5, -.26], [.19, .2, .26], h * .85);
    S.bl = sculpt(U(.05, C(0, 0, 0, 0, -.19, -.15, .074, .054), C(0, -.19, -.15, 0, -.40, -.11, .054, .056), E(0, -.435, -.05, .09, .058, .12), sm(E(.043, -.435, .03, .04, .046, .048))), [-.16, -.54, -.28], [.16, .13, .16], h * .75);
    S.tail = sculpt(U(.04, C(0, 0, 0, 0, .14, -.11, .062, .05), C(0, .14, -.11, 0, .32, -.13, .05, .036), C(0, .32, -.13, 0, .45, -.06, .036, .024)), [-.12, -.1, -.24], [.12, .54, .1], h * .7);
    S.tongue = sculpt(U(.03, E(0, 0, .15, .068, .022, .15), E(0, -.02, .28, .064, .024, .07)), [-.12, -.08, -.05], [.12, .06, .4], h * .7);
    return shapes[q] = S;
  }
  function boxerCoat(q, name) {
    const key = q + name; if (coats[key]) return coats[key];
    const S = boxerShapes(q), c = COATS[name], O = {}, k = {};
    for (const n in c) if (c[n][0] === '#') k[n] = new T.Color(c[n]);
    const fur = (x, y, z, o, off = 0) => {
      o.copy(k.base);
      if (k.stripe) o.lerp(k.stripe, .85 * ss(.15, .55, sin((z + off) * 34 + sin(y * 11 + off * 5) * 1.4 + abs(x) * 9)));
      if (k.patch) { const d = hypot(x - .2, y - 1.0, z + .3); o.lerp(k.patch, 1 - ss(.17, .2, d + .02 * sin(z * 30))); }
      return o;
    };
    O.body = paint(S.body, (x, y, z, o) => {
      fur(x, y, z, o).lerp(k.dark, .45 * ss(1.02, 1.14, y) * (1 - ss(.2, .5, z)));
      const ax = abs(x), w = .17 + .015 * sin(y * 25);
      o.lerp(k.white, max((1 - ss(w - .03, w + .02, ax)) * ss(.42, .5, z - (y - 1) * .25) * (1 - ss(1.2, 1.28, y)), (1 - ss(.10, .2, ax)) * (1 - ss(.62, .7, y))));
    });
    O.head = paint(S.head, (x, y, z, o) => {
      fur(x, y, z, o, .3);
      const ax = abs(x);
      if (k.patch) o.lerp(k.patch, 1 - ss(.135, .16, hypot(x - .15, y - .15, z - .2)));
      const eye = 1 - ss(.075, .125, hypot(ax - .118, y - .125, (z - .24) * .6));
      const muz = ss(.19, .27, z - max(0, y - .02) * .55 + ax * .12);
      if (!k.patch) o.lerp(k.mask, max(muz, eye * .92)); else o.lerp(k.mask, muz * .8);
      // strzałka na czole, biały grzbiet i przód kufy
      const blaze = (1 - ss(.022, .04, ax - max(0, y - .2) * .1)) * ss(.03, .07, y) * (1 - ss(.31, .36, y));
      const lip = (1 - ss(.05, .075, ax)) * ss(.40, .46, z) * (1 - ss(-.02, .02, y));
      o.lerp(k.white, max(blaze, lip));
      // zmarszczki
      const wr = ss(.6, 1, sin(y * 62 + ax * 16)) * ss(.21, .24, y) * (1 - ss(.31, .34, y)) * ss(.05, .15, z) * ss(.03, .06, ax);
      o.lerp(k.dark, wr * .55);
    });
    O.jaw = paint(S.jaw, (x, y, z, o) => o.copy(k.mask).lerp(k.white, ss(.2, .3, z)));
    O.ear = paint(S.ear, (x, y, z, o) => o.copy(k.ear).lerp(k.mask, .5 * (1 - ss(-.28, -.08, y))));
    const sock = (geo, y0, off) => paint(geo, (x, y, z, o) => fur(x, y, z, o, off).lerp(k.white, 1 - ss(y0 - .03, y0 + .02, y + .02 * sin(x * 40))));
    O.fu = sock(S.fu, -9, .1); O.paw = sock(S.paw, -.13, .1); O.bu = sock(S.bu, -9, .4); O.bl = sock(S.bl, -.27, .4);
    O.tail = paint(S.tail, (x, y, z, o) => fur(x, y, z, o, .2).lerp(k.white, ss(.4, .43, y)));
    O.tongue = paint(S.tongue, (x, y, z, o) => o.set('#ff7d8c').lerp(new T.Color('#d9485f'), .7 * (1 - ss(.006, .014, abs(x)))));
    return coats[key] = O;
  }
  const once = {}; const memo = (k, f) => once[k] || (once[k] = f());

  function boxer(o = {}) {
    const root = grp(), G = boxerCoat(o.lite ? 1 : 0, o.coat || 'plowy'), P = {}, puppy = o.puppy ?? 0;
    const bodyG = P.bodyG = grp(root);
    P.body = mesh(G.body); bodyG.add(P.body);
    const neck = P.neck = grp(bodyG, 0, 1.36, .70), head = P.head = grp(neck, 0, .10, .06);
    P.skull = mesh(G.head); head.add(P.skull);
    P.jawG = grp(head, 0, -.115, .13); P.jaw = mesh(G.jaw, FUR, false); P.jawG.add(P.jaw);
    P.tongue = mesh(memo('tongue' + !!o.lite, () => G.tongue), FUR, false); P.tongue.position.set(0, .045, .03); P.jawG.add(P.tongue);
    head.add(mesh(memo('nose', () => bake([[sph(), '#0c0a0b', [0, .098, .515], [0,0,0], [.082, .055, .048]], [sph(1, 8), '#4a4346', [0, .128, .54], [0,0,0], [.035, .012, .014]]])), GLOSS, false));
    // oczy: ciemnobrązowe, z żywym błyskiem
    P.eyes = [-1, 1].map(s => {
      const e = grp(head, s * .118, .125, .262); e.rotation.y = s * .3;
      e.add(mesh(memo('eye', () => bake([[sph(1, 20), '#fff8ee', [0, 0, 0], [0,0,0], [.066, .066, .045]], [sph(1, 20), '#5a2d12', [0, 0, .014], [0,0,0], [.057, .06, .041]], [sph(1, 16), '#0b0706', [0, 0, .024], [0,0,0], [.038, .042, .035]]])), GLOSS, false));
      const hl = mesh(memo('hl', () => bake([[sph(1, 10), '#ffffff', [.02, .025, .055], [0,0,0], .0145], [sph(1, 8), '#ffffff', [-.016, -.018, .054], [0,0,0], .007]])), GLOW, false); e.add(hl);
      return e;
    });
    P.ears = [-1, 1].map(s => { const e = grp(head, s * .2, .27, .02); const m = mesh(G.ear); m.scale.x = s; e.add(m); e.userData.s = s; return e; });
    P.tail = grp(bodyG, 0, 1.03, -.64); P.tail.add(mesh(G.tail));
    P.legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, f]) => {
      const u = grp(bodyG, sx * (f > 0 ? .175 : .165), f > 0 ? .74 : .86, f > 0 ? .37 : -.48);
      u.add(mesh(f > 0 ? G.fu : G.bu));
      const l = grp(u, 0, f > 0 ? -.34 : -.36, f > 0 ? 0 : .08); l.add(mesh(f > 0 ? G.paw : G.bl));
      return { u, l, f, sx };
    });
    // obroża z adresówką
    const collar = P.collar = grp(bodyG, 0, 1.2, .59); collar.rotation.x = .98;
    const setCollar = c => { collar.clear(); if (!c) return; collar.add(mesh(bake([[new T.TorusGeometry(.2, .036, 8, 28), c, [0,0,0], [0,0,0], [1, 1, 1.5]], [new T.CylinderGeometry(.06, .06, .02, 16), '#ffcf4a', [0, -.27, .03], [PI / 2 - .5, 0, 0]]]), PLASTIC, false)); };
    setCollar(o.collar === undefined ? '#e23d3d' : o.collar);

    // proporcje: szczeniak ma dużą głowę i krótkie łapy
    const setPuppy = p => {
      P.hs = 1.2 + p * .42; head.scale.setScalar(P.hs);
      P.legS = 1 - p * .26; P.legs.forEach(l => l.u.scale.set(1 + p * .16, P.legS, 1 + p * .16));
      P.drop = -(1 - P.legS) * .74; P.body.scale.set(1 + p * .06, 1, 1 - p * .1);
      P.ears.forEach(e => e.scale.setScalar(1 + p * .15));
    };
    setPuppy(puppy);

    const gear = {};
    const api = {
      g: root, P, setPuppy, setCollar, mouth: 0, run: 0, happy: .5, ph: Math.random() * 6, t: Math.random() * 9, blink: 2, lean: 0,
      setCoat(n) { const c = boxerCoat(o.lite ? 1 : 0, n); P.body.geometry = c.body; P.skull.geometry = c.head; P.jaw.geometry = c.jaw; P.ears.forEach(e => e.children[0].geometry = c.ear); P.tail.children[0].geometry = c.tail; P.legs.forEach(l => { l.u.children[0].geometry = l.f > 0 ? c.fu : c.bu; l.l.children[0].geometry = l.f > 0 ? c.paw : c.bl; }); },
      gear(n, on = true) {
        if (!on) { gear[n]?.removeFromParent(); delete gear[n]; return; }
        if (gear[n]) return; const [par, m] = GEAR[n](P); par.add(m); gear[n] = m;
      },
      clearGear() { Object.keys(gear).forEach(n => api.gear(n, false)); },
      // speed: prędkość względna 0..1.5, freq: tempo kroków
      update(dt, speed = 0, freq = 11) {
        const a = api; a.t += dt; a.run += (min(1.3, speed) - a.run) * min(1, dt * 10); a.ph += dt * freq * (speed > .02 ? 1 : 0);
        const r = a.run, i = 1 - min(1, r), t = a.t, p = a.ph;
        bodyG.position.y = P.drop + abs(sin(p)) * .07 * r + sin(t * 2.6) * .008 * i;
        bodyG.rotation.x = sin(p * 2) * .045 * r; bodyG.rotation.z = -a.lean * .25;
        for (const L of P.legs) {
          const q = p + (L.f > 0 ? (L.sx > 0 ? 0 : 2.6) : (L.sx > 0 ? 3.5 : .6));
          L.u.rotation.x = -sin(q) * .72 * r; L.l.rotation.x = L.f > 0 ? max(0, cos(q)) * 1.05 * r : (max(0, cos(q)) * .75 - .12) * r;
        }
        neck.rotation.x = .04 + sin(p * 2 + .8) * .06 * r + sin(t * 2.6) * .012 * i; neck.rotation.y = a.lean * .5 + sin(t * .9) * .14 * i; neck.rotation.z = sin(t * .55) * sin(t * .55) * .16 * i * sin(t * .23);
        for (const e of P.ears) { const s = e.userData.s; e.rotation.z = s * (.38 + r * (.32 + sin(p * 2 - .6) * .34)); e.rotation.x = -.05 - r * .3; e.rotation.y = -s * .12; }
        const w = a.happy; P.tail.rotation.y = sin(t * (9 + w * 9)) * (.25 + w * .55); P.tail.rotation.x = -.25 + r * .1;
        const pant = .16 + sin(t * 9) * .05; P.jawG.rotation.x = max(pant * (r > .2 ? 1 : .8), a.mouth * .75);
        P.tongue.rotation.x = .1 + sin(t * 9) * .06 + r * .1; P.tongue.position.z = .05 + .02 * sin(t * 9);
        a.blink -= dt; if (a.blink < 0) a.blink = 1.6 + Math.random() * 3; const b = a.blink < .12 ? .1 : 1; P.eyes.forEach(e => e.scale.y = b);
      }
    };
    return api;
  }
  // dodatki noszone przez psa
  const GEAR = {
    bandana: P => { const m = mesh(memo('g-band', () => bake([[new T.TorusGeometry(.215, .045, 8, 28), '#2d7ff0', [0, 0, 0], [0,0,0], [1, 1, 1.3]], [new T.ConeGeometry(.2, .3, 3), '#2d7ff0', [0, -.32, .02], [PI + .0, PI, 0], [1, 1, .3]], ...[-.07, .07, 0].map((x, i) => [sph(.022, 8), '#ffffff', [x, -.27 - (i > 1 ? .1 : 0), .075]])])), PLASTIC); return [P.collar, m]; },
    czapka: P => { const m = mesh(memo('g-cap', () => bake([[new T.SphereGeometry(.235, 24, 12, 0, PI * 2, 0, PI / 2), '#f0483e'], [new T.CylinderGeometry(.24, .24, .025, 24), '#c93228'], [new T.CylinderGeometry(.17, .17, .025, 24), '#c93228', [0, .0, .2], [.12, 0, 0], [1, 1, .9]], [sph(.03, 8), '#fff', [0, .235, 0]]])), PLASTIC); m.position.set(0, .275, .0); m.rotation.x = -.14; m.scale.setScalar(.86); return [P.head, m]; },
    okulary: P => { const m = mesh(memo('g-sun', () => bake([[new T.CapsuleGeometry(.062, .05, 6, 14), '#15161c', [-.115, 0, 0], [0, 0, PI / 2], [1, 1, .35]], [new T.CapsuleGeometry(.062, .05, 6, 14), '#15161c', [.115, 0, 0], [0, 0, PI / 2], [1, 1, .35]], [new T.BoxGeometry(.4, .022, .03), '#ff9d2e', [0, .05, 0]], [new T.BoxGeometry(.015, .02, .3), '#ff9d2e', [-.215, .04, -.14]], [new T.BoxGeometry(.015, .02, .3), '#ff9d2e', [.215, .04, -.14]]])), GLOSS); m.position.set(0, .13, .335); return [P.head, m]; },
    kwiaty: P => { const cs = ['#ff7aa8', '#fff3d6', '#ffb52e', '#ff5d5d', '#c58bff', '#ff7aa8', '#fff3d6', '#ffb52e'], l = [[new T.TorusGeometry(.2, .022, 6, 24), '#4fae4a', [0, 0, 0], [PI / 2, 0, 0]]]; cs.forEach((c, i) => { const a = i / 8 * PI * 2, x = cos(a) * .21, z = sin(a) * .21; for (let j = 0; j < 5; j++) l.push([sph(.03, 6), c, [x + cos(j * 1.257) * .035, .02 + sin(j * 1.257) * .035, z * 1.12]]); l.push([sph(.024, 6), '#ffd84a', [x * 1.08, .025, z * 1.2]]); }); const m = mesh(memo('g-flow', () => bake(l)), PLASTIC); m.position.set(0, .315, .03); return [P.head, m]; },
    peleryna: P => { const g = memo('g-cape', () => { const g = new T.PlaneGeometry(.66, .95, 12, 14); g.rotateX(-PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = (z + .475) / .95; p.setXYZ(i, x * (1.25 - k * .3), .02 - x * x * 1.7 + (1 - k) * .05, z); } g.computeVertexNormals(); return paint(g, (x, y, z, c) => c.set(z < -.4 ? '#ffd24a' : '#e0304a')); }); const m = mesh(g, memo('capeM', () => mat({ side: T.DoubleSide, roughness: .6 }, .2))); m.position.set(0, 1.225, -.1); return [P.bodyG, m]; },
    korona: P => { const l = [[new T.CylinderGeometry(.16, .145, .08, 20, 1), '#ffc933']]; for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; l.push([new T.ConeGeometry(.05, .13, 6), '#ffc933', [sin(a) * .13, .09, cos(a) * .13]], [sph(.024, 8), i % 2 ? '#ff4d6d' : '#4dc3ff', [sin(a) * .155, .005, cos(a) * .155]]); } const m = mesh(memo('g-crown', () => bake(l)), memo('gold', () => mat({ roughness: .25, metalness: .35 }, .4))); m.position.set(0, .375, -.01); m.rotation.x = -.08; return [P.head, m]; },
    rozeta: P => { const l = [[new T.CylinderGeometry(.055, .055, .03, 20), '#ffd24a', [0, 0, .015], [PI / 2, 0, 0]], [new T.BoxGeometry(.045, .2, .012), '#2d62e0', [-.035, -.14, 0], [0, 0, -.18]], [new T.BoxGeometry(.045, .2, .012), '#2d62e0', [.035, -.14, 0], [0, 0, .18]]]; for (let i = 0; i < 12; i++) l.push([sph(.034, 8), i % 2 ? '#2d62e0' : '#5f8dff', [sin(i / 12 * PI * 2) * .075, cos(i / 12 * PI * 2) * .075, 0], [0,0,0], [1, 1, .5]]); const m = mesh(memo('g-ros', () => bake(l)), PLASTIC); m.position.set(.27, 1.0, .5); m.rotation.y = .95; m.scale.setScalar(1.25); return [P.bodyG, m]; }
  };

  // ================= KOT =================
  function cat(color = '#8c8fa3', dark = '#5c5f73') {
    const S = memo('catS', () => ({
      body: sculpt(U(.12, E(0, .5, .12, .2, .2, .3), E(0, .52, -.25, .22, .23, .28)), [-.35, .15, -.65], [.35, .85, .55], .045),
      head: sculpt(U(.05, E(0, .05, .02, .27, .23, .23), sm(E(.08, -.04, .2, .08, .06, .06)), sm(C(.16, .2, 0, .21, .34, 0, .075, .02))), [-.36, -.25, -.3], [.36, .44, .36], .036),
      leg: sculpt(U(.04, C(0, 0, 0, 0, -.32, 0, .075, .055), E(0, -.35, .04, .07, .045, .09)), [-.13, -.45, -.13], [.13, .12, .18], .036),
      tail: sculpt(U(.03, C(0, 0, 0, 0, .3, -.18, .05), C(0, .3, -.18, 0, .58, -.12, .05, .045), C(0, .58, -.12, 0, .7, .04, .045, .035)), [-.1, -.08, -.28], [.1, .8, .12], .036)
    }));
    const a = new T.Color(color), b = new T.Color(dark), w = new T.Color('#fff4e6');
    const st = (x, y, z, c, f = 24) => c.copy(a).lerp(b, ss(.2, .6, sin(z * f + abs(x) * 5)));
    const root = grp(), bg = grp(root);
    bg.add(mesh(paint(S.body, (x, y, z, c) => st(x, y, z, c).lerp(w, 1 - ss(.32, .4, y)))));
    const h = grp(bg, 0, .74, .42);
    h.add(mesh(paint(S.head, (x, y, z, c) => { c.copy(a).lerp(b, ss(.3, .7, sin(x * 38)) * ss(.12, .18, y)); c.lerp(w, (1 - ss(-.02, .03, y)) * ss(.1, .16, z)); if (y > .27 && z > .025 && abs(x) > .1) c.lerp(new T.Color('#ff9fae'), .6); })));
    const eg = memo('catE', () => bake([-1, 1].flatMap(s => [[sph(1, 16), '#d9ff4f', [s * .115, .07, .205], [0, s * .35, 0], [.068, .062, .04]], [sph(1, 12), '#101010', [s * .117, .07, .238], [0, s * .35, 0], [.017, .05, .02]], [new T.BoxGeometry(.16, .035, .03), dark, [s * .115, .145, .235], [0, s * .35, s * .38]]]).concat([[sph(1, 10), '#ff8ea0', [0, -.005, .262], [0,0,0], [.03, .02, .02]]])));
    const sg = memo('catS2', () => bake([-1, 1].flatMap(s => [[sph(1, 16), '#ffffff', [s * .115, .07, .205], [0, s * .35, 0], [.085, .09, .045]], [sph(1, 12), '#101010', [s * .117, .07, .248], [0, s * .35, 0], [.026, .03, .02]]]).concat([[sph(1, 10), '#401820', [0, -.07, .26], [0,0,0], [.035, .045, .02]]])));
    const eyes = mesh(eg, GLOSS, false); h.add(eyes);
    const tail = grp(bg, 0, .62, -.45); tail.add(mesh(paint(S.tail, (x, y, z, c) => c.copy(a).lerp(b, ss(.2, .5, sin(y * 34))))));
    const lm = paint(S.leg, (x, y, z, c) => c.copy(a).lerp(w, 1 - ss(-.28, -.22, y)));
    const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, f]) => { const l = grp(bg, sx * .13, .4, f > 0 ? .22 : -.34); l.add(mesh(lm, FUR, false)); return l; });
    let t = Math.random() * 9;
    return { g: root, scare(v) { eyes.geometry = v ? sg : eg; }, update(dt, sp, freq = 12) { t += dt; const r = min(1, sp); legs.forEach((l, i) => l.rotation.x = sin(t * freq + (i % 3 ? PI : 0)) * .7 * r); bg.position.y = abs(sin(t * freq)) * .04 * r; tail.rotation.z = sin(t * 3) * .35; tail.rotation.x = -.35 * r; h.rotation.z = sin(t * 1.7) * .08; } };
  }

  // ================= ROBOT ODKURZAJĄCY =================
  function vacuum(color = '#ff5470') {
    const root = grp(), b = grp(root), V = (r, y) => new T.Vector2(r, y), lat = memo('vacL', () => new T.LatheGeometry([V(0, .06), V(.46, .06), V(.5, .1), V(.5, .24), V(.47, .31), V(.4, .35), V(0, .37)], 40));
    b.add(mesh(bake([[lat, color], [new T.TorusGeometry(.5, .035, 8, 40), '#23252f', [0, .15, 0], [PI / 2, 0, 0]], [new T.CylinderGeometry(.27, .3, .07, 32), '#ffffff', [0, .39, -.06]], [new T.CylinderGeometry(.14, .16, .09, 24), '#23252f', [0, .45, -.12]], [new T.SphereGeometry(.515, 32, 10, PI / 2 - .85, 1.7, PI / 2 - .3, .42), '#14151d', [0, .19, 0]]]), PLASTIC));
    const L = c => bake([-1, 1].flatMap(s => [[sph(1, 14), c, [s * .15, .255, .487], [0, s * .3, 0], [.066, .068, .035]], [sph(1, 10), '#ffffff', [s * .15 + .02, .275, .52], [0,0,0], .016]]));
    const A = memo('vA', () => bake([[L('#fff06a'), null]].concat([-1, 1].map(s => [new T.BoxGeometry(.17, .05, .05), '#14151d', [s * .15, .325, .5], [0, s * .3, s * .42]])))), Bx = memo('vB', () => bake([[L('#7fe6ff'), null]].concat([-1, 1].map(s => [new T.BoxGeometry(.13, .022, .03), '#7fe6ff', [s * .15, .35, .49], [0, s * .3, -s * .35]]))));
    const eyes = mesh(A, GLOW, false); b.add(eyes);
    const lamp = new T.Mesh(sph(.05, 10), new T.MeshBasicMaterial({ color: '#ff3b3b' })); lamp.position.set(0, .53, -.12); b.add(lamp);
    const br = [-1, 1].map(s => { const x = mesh(memo('brush', () => bake([0, 1, 2].map(i => [new T.BoxGeometry(.03, .015, .3), '#fff', [sin(i * 2.09) * .13, 0, cos(i * 2.09) * .13], [0, i * 2.09, 0]]))), PLASTIC, false); x.position.set(s * .36, .04, .36); b.add(x); return x; });
    let t = Math.random() * 9;
    return { g: root, scare(v) { eyes.geometry = v ? Bx : A; }, update(dt, sp) { t += dt; br.forEach((x, i) => x.rotation.y += dt * 14 * (i ? 1 : -1)); b.position.y = abs(sin(t * 16)) * .012 * sp; b.rotation.z = sin(t * 5) * .03; lamp.material.color.set(sin(t * 10) > 0 ? '#ff3b3b' : '#5a1010'); } };
  }

  // ================= KACZKA KĄPIELOWA =================
  function duck(color = '#ffd21f') {
    const root = grp(), b = grp(root);
    const S = memo('duckS', () => sculpt(U(.07, E(0, .28, -.02, .31, .24, .38), E(0, .66, .14, .235, .225, .225), C(0, .42, -.32, 0, .56, -.45, .1, .03), sm(E(.28, .33, -.06, .07, .13, .2))), [-.42, -.02, -.56], [.42, .95, .46], .045));
    b.add(mesh(paint(S, (x, y, z, c) => c.set(color).lerp(new T.Color('#f08a00'), .35 * (1 - ss(.08, .22, y)))), PLASTIC));
    b.add(mesh(memo('duckF', () => bake([[sph(1, 16), '#ff7a1a', [0, .61, .39], [.1, 0, 0], [.125, .038, .12]], [sph(1, 16), '#e35d0c', [0, .575, .37], [.25, 0, 0], [.1, .03, .1]]].concat([-1, 1].flatMap(s => [[sph(1, 14), '#ffffff', [s * .1, .73, .315], [0, s * .4, 0], [.062, .066, .04]], [sph(1, 10), '#111', [s * .095, .725, .352], [0,0,0], [.028, .032, .02]], [new T.BoxGeometry(.13, .03, .03), '#8a4a00', [s * .1, .805, .335], [0, s * .35, s * .4]]])))), GLOSS, false));
    let t = Math.random() * 9;
    return { g: root, scare() {}, update(dt) { t += dt; b.rotation.z = sin(t * 7) * .13; b.position.y = abs(sin(t * 7)) * .06; } };
  }

  // ---- rekwizyty ----
  const bone = () => memo('bone', () => paint(sculpt(U(.05, C(-.2, 0, 0, .2, 0, 0, .062), E(-.24, 0, .075, .085, .07, .085), E(-.24, 0, -.075, .085, .07, .085), E(.24, 0, .075, .085, .07, .085), E(.24, 0, -.075, .085, .07, .085)), [-.38, -.12, -.2], [.38, .12, .2], .05), (x, y, z, c) => c.set('#fff3dc')));
  const kibble = c => memo('kib' + c, () => bake([[sph(1, 10), c, [0, 0, .05], [0,0,0], [.085, .05, .07]], ...[-1, 0, 1].map(i => [sph(1, 8), c, [i * .085, 0, -.05 - (i ? 0 : .035)], [0,0,0], [.04, .04, .048]])]));
  const ball = () => memo('ball', () => { const g = new T.SphereGeometry(.27, 32, 22); return paint(g, (x, y, z, c) => { x /= .27; y /= .27; z /= .27; const d = abs(z * .9 - (x * x - y * y) * .75); c.set('#d6f53a').lerp(new T.Color('#ffffff'), 1 - ss(.06, .1, d)); }); });
  const heart = () => memo('heart', () => { const s = new T.Shape(); s.moveTo(0, -.25); s.bezierCurveTo(-.5, .1, -.25, .42, 0, .18); s.bezierCurveTo(.25, .42, .5, .1, 0, -.25); const g = new T.ExtrudeGeometry(s, { depth: .08, bevelSize: .04, bevelThickness: .04, bevelSegments: 3 }); return bake([[g, '#ff4d6d', [0, 0, -.04]]]); });
  function rbox(w, h, d, r = .12, n = 3) {
    const g = new T.BoxGeometry(w, h, d, n * 2, n * 2, n * 2), p = g.attributes.position, no = g.attributes.normal, v = new T.Vector3(), c = new T.Vector3(); r = min(r, w / 2, h / 2, d / 2);
    const rm = (u, s) => { const t = (u / s + .5) * n * 2, sg = Math.sign(t - n), k = abs(t - n) / n; return sg * (k < 1e-3 ? 0 : s / 2 - r + r * (n > 1 ? (k * n - 1) / (n - 1) : 1)); };
    for (let i = 0; i < p.count; i++) {
      v.set(rm(p.getX(i), w), rm(p.getY(i), h), rm(p.getZ(i), d));
      c.set(max(-w/2+r, min(w/2-r, v.x)), max(-h/2+r, min(h/2-r, v.y)), max(-d/2+r, min(d/2-r, v.z)));
      v.sub(c); if (v.lengthSq() < 1e-9) v.fromBufferAttribute(no, i); v.normalize(); no.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(r).add(c); p.setXYZ(i, v.x, v.y, v.z);
    }
    return g;
  }
  return { boxer, cat, vacuum, duck, bone, kibble, ball, heart, rbox, bake, paint, sculpt, mat, mesh, grp, sph, memo, COATS, GEAR, FUR, GLOSS, PLASTIC, GLOW, ss, SDF: { E, C, B, U, sm } };
})();
