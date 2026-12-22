// Un coupé sport modelé par sections, comme une coque de bateau : lignes, vitres et joints dessinés dans la peinture.
import { mergeGeometries } from "../../vendor/three/utils/BufferGeometryUtils.js";
import { THREE, V, mesh, lathe, extrude, rounded, canvasTex, souffle, lerp, clamp, smooth } from "./stage.js";

const L = 4.35,
  AX = [0.205, 0.785],
  RW = 0.335,
  RA = 0.392;
const curve = (T) => (s) => {
  let i = 1;
  while (i < T.length - 1 && T[i][0] < s) i++;
  const a = T[Math.max(0, i - 2)],
    b = T[i - 1],
    c = T[i],
    d = T[Math.min(T.length - 1, i + 1)],
    k = clamp((s - b[0]) / (c[0] - b[0])),
    m0 = ((c[1] - a[1]) / Math.max(1e-4, c[0] - a[0])) * (c[0] - b[0]),
    m1 = ((d[1] - b[1]) / Math.max(1e-4, d[0] - b[0])) * (c[0] - b[0]),
    q = k * k,
    r = q * k;
  return (2 * r - 3 * q + 1) * b[1] + (r - 2 * q + k) * m0 + (-2 * r + 3 * q) * c[1] + (r - q) * m1;
};
const top = curve([
  [0, 0.5],
  [0.02, 0.57],
  [0.06, 0.64],
  [0.14, 0.71],
  [0.25, 0.79],
  [0.36, 0.87],
  [0.5, 0.9],
  [0.65, 0.92],
  [0.78, 0.93],
  [0.88, 0.9],
  [0.95, 0.85],
  [0.985, 0.8],
  [1, 0.74],
]);
const sh = curve([
  [0, 0.45],
  [0.02, 0.52],
  [0.06, 0.62],
  [0.13, 0.73],
  [0.2, 0.775],
  [0.3, 0.765],
  [0.45, 0.78],
  [0.62, 0.82],
  [0.76, 0.875],
  [0.86, 0.855],
  [0.95, 0.78],
  [0.985, 0.73],
  [1, 0.68],
]);
const wid = curve([
  [0, 0.6],
  [0.02, 0.7],
  [0.06, 0.8],
  [0.13, 0.875],
  [0.2, 0.9],
  [0.32, 0.875],
  [0.5, 0.87],
  [0.64, 0.905],
  [0.78, 0.955],
  [0.9, 0.925],
  [0.96, 0.87],
  [0.985, 0.82],
  [1, 0.76],
]);
const low = curve([
  [0, 0.3],
  [0.03, 0.22],
  [0.1, 0.18],
  [0.9, 0.2],
  [0.97, 0.27],
  [1, 0.34],
]);
const roof = curve([
  [0.33, 0.84],
  [0.4, 1.0],
  [0.47, 1.16],
  [0.54, 1.255],
  [0.61, 1.275],
  [0.69, 1.24],
  [0.78, 1.13],
  [0.87, 0.99],
  [0.95, 0.83],
]);

function loft(sect, s0, s1, ns, nj, cap) {
  const P = [],
    T = [],
    I = [];
  for (let i = 0; i <= ns; i++) {
    const s = lerp(s0, s1, i / ns),
      c = new THREE.SplineCurve(sect(s).map(([x, y]) => new THREE.Vector2(x, y))),
      h = c.getPoints(nj);
    const ring = [
      ...h,
      ...h
        .slice(0, -1)
        .reverse()
        .map((q) => new THREE.Vector2(-q.x, q.y)),
    ];
    ring.forEach((q, j) => {
      P.push(q.x, q.y, (s - 0.5) * L);
      T.push(i / ns, j / (ring.length - 1));
    });
    if (i)
      for (let j = 1; j < ring.length; j++) {
        const a = i * ring.length + j,
          b = a - ring.length;
        I.push(b - 1, b, a - 1, a - 1, b, a);
      }
  }
  if (cap) {
    const n = nj * 2 + 1;
    for (const i of [0, ns]) {
      const o = P.length / 3,
        z = (lerp(s0, s1, i / ns) - 0.5) * L;
      let y = 0;
      for (let j = 0; j < n; j++) y += P[(i * n + j) * 3 + 1];
      P.push(0, y / n, z);
      T.push(i / ns, 0.5);
      for (let j = 1; j <= n; j++) {
        const a = i * n + j - 1,
          b = i * n + (j % n);
        I.push(...(i ? [o, a, b] : [o, b, a]));
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(T, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
// Toutes les voitures partagent la même carrosserie et les mêmes textures : seule la teinte de la peinture change
const MODELES = new Map();
export async function voiture({ color = "#c4121c", fine = 1, lights = 1 } = {}) {
  if (!MODELES.has(fine)) MODELES.set(fine, modeler(fine, lights));
  const G = (await MODELES.get(fine)).clone(),
    teintes = new Map(),
    wheels = [];
  G.traverse((o) => {
    if (o.userData.s) wheels.push(o);
    if (!o.material?.userData.peinture) return;
    if (!teintes.has(o.material)) {
      const m = o.material.clone();
      m.color.set(color);
      teintes.set(o.material, m);
    }
    o.material = teintes.get(o.material);
  });
  G.userData.roll = (d) => wheels.forEach((w) => (w.rotation.x = (-d / RW) * w.userData.s));
  return G;
}
let textures = null;
async function peindre() {
  const line = (g, pts, w = 3, c = "rgba(0,0,0,.62)") => {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  };
  await souffle();
  const skin = canvasTex(2048, 1024, (g, w, h) => {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, w, h);
    for (const m of [0, 1]) {
      g.save();
      if (m) {
        g.translate(0, h);
        g.scale(1, -1);
      } // flancs : bas de caisse, porte, poignée, aile
      g.fillStyle = "rgba(8,8,10,.92)";
      g.fillRect(w * 0.3, 0, w * 0.39, 26);
      line(g, [
        [w * 0.375, 30],
        [w * 0.372, 300],
        [w * 0.385, 400],
      ]);
      line(g, [
        [w * 0.375, 34],
        [w * 0.625, 34],
        [w * 0.655, 200],
        [w * 0.645, 400],
      ]);
      g.fillStyle = "rgba(0,0,0,.55)";
      g.beginPath();
      g.roundRect(w * 0.59, 262, 74, 15, 7);
      g.fill();
      line(
        g,
        [
          [w * 0.055, 420],
          [w * 0.2, 440],
          [w * 0.36, 440],
        ],
        2.5,
      );
      g.restore();
    }
    line(
      g,
      [
        [w * 0.86, h * 0.36],
        [w * 0.955, h * 0.34],
        [w * 0.955, h * 0.66],
        [w * 0.86, h * 0.64],
      ],
      2.5,
    );
    g.fillStyle = "rgba(6,6,8,.85)";
    for (let i = 0; i < 6; i++) g.fillRect(w * 0.885 + i * 18, h * 0.42, 9, h * 0.16);
  });
  const vitres = canvasTex(2048, 1024, (g, w, h) => {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#07090c";
    const X = (s) => ((s - 0.33) / 0.62) * w;
    g.beginPath();
    g.moveTo(X(0.335), h * 0.2);
    g.quadraticCurveTo(X(0.35), h * 0.5, X(0.335), h * 0.8);
    g.lineTo(X(0.5), h * 0.71);
    g.quadraticCurveTo(X(0.515), h * 0.5, X(0.5), h * 0.29);
    g.fill(); // pare-brise
    g.beginPath();
    g.moveTo(X(0.7), h * 0.35);
    g.quadraticCurveTo(X(0.685), h * 0.5, X(0.7), h * 0.65);
    g.lineTo(X(0.875), h * 0.64);
    g.quadraticCurveTo(X(0.89), h * 0.5, X(0.875), h * 0.36);
    g.fill(); // lunette
    for (const m of [0, 1]) {
      g.save();
      if (m) {
        g.translate(0, h);
        g.scale(1, -1);
      }
      g.beginPath();
      g.moveTo(X(0.375), h * 0.06);
      g.lineTo(X(0.5), h * 0.255);
      g.quadraticCurveTo(X(0.6), h * 0.285, X(0.69), h * 0.25);
      g.quadraticCurveTo(X(0.775), h * 0.18, X(0.79), h * 0.09);
      g.lineTo(X(0.77), h * 0.055);
      g.closePath();
      g.fill();
      g.fillStyle = "#0b0b0d";
      g.fillRect(X(0.635), 0, 12, h * 0.3);
      g.fillStyle = "#07090c";
      g.restore();
    }
  });
  await souffle();
  const pt = canvasTex(520, 116, (g, w, h) => {
    g.fillStyle = "#f4f4f2";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#1c3fa8";
    g.fillRect(0, 0, 44, h);
    g.fillRect(w - 44, 0, 44, h);
    g.fillStyle = "#141518";
    g.font = "800 74px Overpass,sans-serif";
    g.textAlign = "center";
    g.fillText("EK-027-BUT", w / 2, 86, 410);
  });
  return { skin, vitres, pt };
}
async function modeler(fine, lights) {
  const G = new THREE.Group();
  textures ||= peindre();
  const { skin, vitres, pt } = await textures;
  await souffle();
  const body = loft(
    (s) => {
      const z = (s - 0.5) * L;
      let yb = low(s);
      for (const a of AX) {
        const d = z - (a - 0.5) * L;
        if (Math.abs(d) < RA) yb = Math.max(yb, RW + Math.sqrt(RA * RA - d * d));
      }
      const W = wid(s),
        S = Math.max(sh(s), yb + 0.05),
        t = Math.max(top(s), S + 0.02);
      return [
        [W * 0.95, yb],
        [W * 0.995, lerp(yb, S, 0.22)],
        [W, lerp(yb, S, 0.55)],
        [W * 0.985, lerp(yb, S, 0.86)],
        [W * 0.9, S + 0.012],
        [W * 0.68, lerp(S, t, 0.7)],
        [W * 0.34, t],
        [0, t + 0.012],
      ];
    },
    0,
    1,
    Math.round(170 * fine),
    Math.round(26 * fine),
    true,
  );
  const paint = new THREE.MeshPhysicalMaterial({
    map: skin,
    metalness: 0.12,
    roughness: 0.34,
    clearcoat: 1,
    clearcoatRoughness: 0.035,
    side: THREE.DoubleSide,
  });
  paint.userData.peinture = true;
  mesh(body, paint, null, null, G);
  await souffle();
  const cab = loft(
    (s) => {
      const r = roof(s),
        b = Math.min(sh(s) + 0.03, r - 0.01),
        k = clamp((r - b) / 0.42),
        wb = lerp(0.62, 0.755, smooth((s - 0.33) / 0.14)) * lerp(1, 0.78, smooth((s - 0.74) / 0.22)),
        wt = lerp(wb * 0.92, 0.545, smooth(k));
      return [
        [wb, b - 0.03],
        [lerp(wb, wt, 0.42), lerp(b, r, 0.42)],
        [lerp(wb, wt, 0.82), lerp(b, r, 0.78)],
        [wt * 0.86, lerp(b, r, 0.955)],
        [wt * 0.45, r],
        [0, r + 0.006],
      ];
    },
    0.33,
    0.95,
    Math.round(110 * fine),
    Math.round(22 * fine),
  );
  const cm = new THREE.MeshPhysicalMaterial({
    map: vitres,
    metalness: 0.12,
    roughness: 0.22,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    side: THREE.DoubleSide,
  });
  cm.userData.peinture = true;
  mesh(cab, cm, null, null, G);
  const black = new THREE.MeshPhysicalMaterial({ color: "#0a0a0c", roughness: 0.45, clearcoat: 0.4 }),
    rub = new THREE.MeshStandardMaterial({ color: "#101012", roughness: 0.85 }),
    rim = new THREE.MeshPhysicalMaterial({ color: "#d4d7db", metalness: 0.9, roughness: 0.28 }),
    in2 = new THREE.MeshStandardMaterial({ color: "#050506", roughness: 1 });
  mesh(new THREE.BoxGeometry(1.5, 0.4, L * 0.86), in2, [0, 0.42, 0], null, G);
  await souffle();
  // roues : pneu, jante à cinq branches, disque
  const tire = lathe(
      [
        [0.2, -0.12],
        [0.3, -0.125],
        [0.328, -0.1],
        [RW, -0.06],
        [RW, 0.06],
        [0.328, 0.1],
        [0.3, 0.125],
        [0.2, 0.12],
      ],
      44,
    ),
    barrel = lathe(
      [
        [0.235, -0.12],
        [0.225, 0],
        [0.235, 0.122],
        [0.222, 0.128],
        [0.21, 0.1],
        [0.2, -0.1],
      ],
      44,
    );
  const star = new THREE.Shape();
  star.absarc(0, 0, 0.225, 0, Math.PI * 2);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2,
      h = new THREE.Path(),
      q = 0.42;
    h.absarc(0, 0, 0.198, a - q, a + q, false);
    h.absarc(0, 0, 0.085, a + 0.18, a - 0.18, true);
    h.closePath();
    star.holes.push(h);
  }
  const spokes = extrude(star, 0.018, 0.008, 10),
    wheels = [];
  for (const [k, a] of AX.entries())
    for (const s of [-1, 1]) {
      const w = new THREE.Group(),
        z = (a - 0.5) * L;
      w.position.set(s * (k ? 0.83 : 0.785), RW, z);
      w.rotation.y = s > 0 ? 0 : Math.PI;
      G.add(w);
      const q = new THREE.Group();
      w.add(q);
      q.userData.s = s;
      wheels.push(q);
      mesh(tire, rub, null, [0, 0, -Math.PI / 2], q);
      mesh(barrel, rim, null, [0, 0, -Math.PI / 2], q);
      mesh(spokes, rim, [0.095, 0, 0], [0, Math.PI / 2, 0], q);
      mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.02, 32), rim, [0.04, 0, 0], [0, 0, Math.PI / 2], q);
    }
  await souffle();
  // feux, bouclier, rétroviseurs, plaque
  const glowW = new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff4dc").multiplyScalar(1 + lights * 2) }),
    glowR = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ff1510").multiplyScalar(0.8 + lights * 0.75) });
  const F = -L / 2,
    B = L / 2;
  for (const s of [-1, 1]) {
    const h = new THREE.Group();
    h.position.set(s * 0.6, 0.545, F + 0.2);
    h.rotation.set(0.3, s * -0.3, 0);
    G.add(h);
    mesh(new THREE.TorusGeometry(0.098, 0.016, 14, 36), paint, [0, 0, -0.05], null, h).scale.set(1, 1.1, 1);
    const e = mesh(new THREE.SphereGeometry(0.095, 28, 18), glowW, [0, 0, -0.022], null, h);
    e.scale.set(1, 1.1, 0.5);
    e.castShadow = false;
    mesh(new THREE.SphereGeometry(0.1, 24, 16), paint, [s * 0.94, 0.93, -0.42], null, G).scale.set(1, 0.62, 0.62);
    mesh(new THREE.BoxGeometry(0.16, 0.02, 0.05), black, [s * 0.84, 0.89, -0.42], [0, 0, s * 0.25], G);
    mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.1, 24), rim, [s * 0.42, 0.3, B - 0.02], [Math.PI / 2, 0, 0], G);
  }
  mesh(extrude(rounded(1.0, 0.13, 0.06), 0.05, 0.01), black, [0, 0.36, F - 0.02], null, G);
  const bar = mesh(extrude(rounded(1.42, 0.05, 0.024), 0.02, 0.006), glowR, [0, 0.665, B - 0.005], null, G);
  bar.castShadow = false;
  mesh(extrude(rounded(1.3, 0.13, 0.05), 0.04, 0.01), black, [0, 0.36, B - 0.03], null, G);
  const pm = new THREE.MeshStandardMaterial({ map: pt, roughness: 0.5 });
  mesh(new THREE.PlaneGeometry(0.52, 0.116), pm, [0, 0.505, B + 0.024], null, G);
  mesh(new THREE.PlaneGeometry(0.46, 0.1), pm, [0, 0.36, F - 0.035], [0, Math.PI, 0], G);
  // une carrosserie = quelques morceaux au lieu de quarante : bien moins de travail pour la carte graphique
  for (const w of wheels) {
    await souffle();
    fuse(w, []);
  }
  await souffle();
  fuse(G, wheels);
  return G;
}
function fuse(root, skip) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(),
    by = new Map(),
    all = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (let q = o; q && q !== root; q = q.parent) if (skip.includes(q)) return;
    all.push(o);
  });
  for (const o of all) {
    const k = o.material.uuid + o.castShadow;
    (by.get(k) || by.set(k, []).get(k)).push(o);
  }
  for (const l of by.values()) {
    if (l.length < 2) continue;
    const gs = l.map((o) => {
        const g = o.geometry.clone();
        if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
        for (const n in g.attributes) if (!["position", "normal", "uv"].includes(n)) g.deleteAttribute(n);
        g.clearGroups();
        return g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      }),
      g = mergeGeometries(gs);
    if (!g) continue;
    const m = new THREE.Mesh(g, l[0].material);
    m.castShadow = l[0].castShadow;
    m.receiveShadow = true;
    l.forEach((o) => o.removeFromParent());
    root.add(m);
  }
}
