// Petite bibliothèque d'objets à poser dans les scènes (toujours autour de l'origine, base à y = 0)
import { THREE, V, mergeVertices, lathe, extrude, rounded, taper, rng, lerp } from "./stage.js";
const S = (r, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h),
  C = (a, b, h, n = 20) => new THREE.CylinderGeometry(a, b, h, n),
  B = (x, y, z) => new THREE.BoxGeometry(x, y, z),
  T = (r, k, n = 40, a = Math.PI * 2) => new THREE.TorusGeometry(r, k, 12, n, a);
export { S, C, B, T };
const smoothProfile = (v, n = 60) =>
  new THREE.SplineCurve(v.map(([a, b]) => new THREE.Vector2(a, b))).getPoints(n).map((q) => [Math.max(0, q.x), q.y]);
const BASE = [
  [0, 0],
  [0.4, 0],
  [0.41, 0.03],
  [0.4, 0.08],
  [0.36, 0.1],
  [0.37, 0.13],
  [0.35, 0.17],
  [0.29, 0.2],
  [0.24, 0.26],
];
const PR = {
  r: [
    ...BASE,
    [0.21, 0.4],
    [0.2, 0.74],
    [0.27, 0.8],
    [0.28, 0.84],
    [0.24, 0.87],
    [0.29, 0.93],
    [0.3, 1.16],
    [0.21, 1.16],
    [0.21, 1.05],
    [0, 1.05],
  ],
  b: smoothProfile(
    [
      ...BASE,
      [0.16, 0.46],
      [0.12, 0.86],
      [0.23, 0.91],
      [0.23, 0.94],
      [0.13, 0.98],
      [0.2, 1.08],
      [0.21, 1.18],
      [0.16, 1.32],
      [0.07, 1.42],
      [0.055, 1.43],
      [0.07, 1.48],
      [0, 1.53],
    ],
    90,
  ),
  q: smoothProfile(
    [
      ...BASE,
      [0.18, 0.48],
      [0.12, 1.04],
      [0.25, 1.1],
      [0.25, 1.13],
      [0.14, 1.17],
      [0.17, 1.3],
      [0.25, 1.55],
      [0.23, 1.57],
      [0.17, 1.52],
      [0.1, 1.6],
      [0.06, 1.61],
      [0.075, 1.67],
      [0, 1.72],
    ],
    90,
  ),
  k: smoothProfile(
    [
      ...BASE,
      [0.19, 0.5],
      [0.13, 1.1],
      [0.26, 1.17],
      [0.26, 1.2],
      [0.15, 1.24],
      [0.18, 1.36],
      [0.25, 1.6],
      [0.2, 1.66],
      [0.08, 1.71],
      [0.05, 1.73],
      [0, 1.73],
    ],
    90,
  ),
  p: [
    ...BASE.map(([r, y]) => [r * 0.86, y]),
    [0.13, 0.42],
    [0.11, 0.58],
    [0.2, 0.62],
    [0.2, 0.66],
    ...Array.from({ length: 18 }, (_, i) => {
      const a = lerp(-0.95, Math.PI / 2, i / 17);
      return [Math.max(0, Math.cos(a) * 0.2), 0.85 + Math.sin(a) * 0.2];
    }),
  ],
};
let kn;
export function knightGeo() {
  if (kn) return kn;
  const s = new THREE.Shape();
  s.moveTo(-0.24, 0.2);
  s.bezierCurveTo(-0.3, 0.52, -0.02, 0.62, -0.08, 0.82);
  s.bezierCurveTo(-0.16, 0.8, -0.24, 0.72, -0.34, 0.74);
  s.bezierCurveTo(-0.44, 0.76, -0.44, 0.86, -0.38, 0.94);
  s.bezierCurveTo(-0.28, 1.08, -0.24, 1.2, -0.12, 1.28);
  s.lineTo(-0.08, 1.42);
  s.lineTo(0, 1.31);
  s.bezierCurveTo(0.24, 1.26, 0.36, 1, 0.33, 0.68);
  s.bezierCurveTo(0.31, 0.45, 0.24, 0.36, 0.25, 0.2);
  s.closePath();
  return (kn = extrude(s, 0.14, 0.075, 16).translate(0, 0, -0.07));
}
export function piece(b, type, color, p = [0, 0, 0], s = 1, ry = 0) {
  if (type === "n") {
    b.add(lathe([...BASE, [0.26, 0.27], [0, 0.27]], 36), color, p, [0, ry, 0], s);
    b.add(knightGeo(), color, p, [0, ry, 0], s);
    return;
  }
  b.add(lathe(PR[type], 36), color, p, [0, ry, 0], s);
  if (type === "k") {
    b.add(B(0.07, 0.24, 0.07), color, [p[0], p[1] + 1.84 * s, p[2]], [0, ry, 0], s);
    b.add(B(0.2, 0.07, 0.07), color, [p[0], p[1] + 1.86 * s, p[2]], [0, ry, 0], s);
  }
}
const blobCache = {};
export function blob(seed = 1, d = 3) {
  const k = seed + "-" + d;
  if (blobCache[k]) return blobCache[k];
  const r = rng(seed * 97),
    g0 = new THREE.IcosahedronGeometry(1, d);
  g0.deleteAttribute("uv");
  g0.deleteAttribute("normal");
  const g = mergeVertices(g0),
    P = g.attributes.position,
    a = r() * 9,
    b = r() * 9;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i),
      y = P.getY(i),
      z = P.getZ(i),
      n = 1 + Math.sin(x * 4 + a) * 0.07 + Math.sin(y * 5 + b) * 0.07 + Math.sin(z * 4.4 + a * b) * 0.07;
    P.setXYZ(i, x * n, y * n, z * n);
  }
  g.computeVertexNormals();
  return (blobCache[k] = g);
}
// arbre à plusieurs masses de feuilles ; d règle la finesse
export const arbre = (b, c, h = 1, seed = 1, d = 2) => {
  const r = rng(seed * 53);
  b.add(C(0.022 * h, 0.04 * h, h * 0.5, 6), "#7a4a2c", [0, h * 0.24, 0]);
  for (let i = 0; i < 4; i++) {
    const a = i * 2.1 + seed,
      q = i ? 0.13 * h : 0;
    b.add(
      blob(1 + ((seed + i) % 4), d),
      c,
      [Math.cos(a) * q, h * (i ? 0.58 + r() * 0.16 : 0.74), Math.sin(a) * q],
      [0, seed + i, 0],
      h * (i ? 0.17 + r() * 0.05 : 0.23),
    );
  }
};
export const sapin = (b, c, h = 1) => {
  b.add(C(0.02 * h, 0.032 * h, h * 0.3, 6), "#6b4129", [0, h * 0.12, 0]);
  for (let i = 0; i < 4; i++)
    b.add(new THREE.ConeGeometry(h * (0.2 - i * 0.042), h * 0.34, 9), c, [0, h * (0.32 + i * 0.19), 0], [0, i, 0]);
};
// barre entre deux points, et poutre en treillis
const _u = V(0, 1, 0),
  CY = new Map();
export function barre(b, p, q, r, c, n = 6) {
  const A = V(...p),
    D = V(...q).sub(A),
    l = D.length(),
    e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(_u, D.clone().normalize()));
  let g = CY.get(n);
  if (!g) CY.set(n, (g = C(1, 1, 1, n)));
  b.add(g, c, A.addScaledVector(D, 0.5).toArray(), [e.x, e.y, e.z], [r, l, r]);
}
export function treillis(b, p, q, w, n, c, r = 0.012) {
  const A = V(...p),
    D = V(...q).sub(A),
    u = Math.abs(D.y) > Math.abs(D.x) ? V(1, 0, 0) : V(0, 1, 0),
    v = V(0, 0, 1),
    P = (k, a, d) =>
      A.clone()
        .addScaledVector(D, k)
        .addScaledVector(u, a * w)
        .addScaledVector(v, d * w)
        .toArray(),
    K = [
      [1, 1],
      [1, -1],
      [-1, -1],
      [-1, 1],
    ];
  for (const [a, d] of K) barre(b, P(0, a, d), P(1, a, d), r, c);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < 4; j++) {
      const [a, d] = K[j],
        [e, f] = K[(j + 1) % 4];
      barre(b, i % 2 ? P(i / n, a, d) : P(i / n, e, f), i % 2 ? P((i + 1) / n, e, f) : P((i + 1) / n, a, d), r * 0.65, c, 4);
    }
}
export const tree = (b, c = "#3f8f4f", h = 1, seed = 1, bark = "#7a4a2c") => {
  b.add(C(0.05, 0.08, h * 0.5, 9), bark, [0, h * 0.22, 0]);
  b.add(blob(seed), c, [0, h * 0.72, 0], [0, seed, 0], [h * 0.3, h * 0.36, h * 0.3]);
};
export const pine = (b, c = "#2f6b52", h = 1, bark = "#6b4129") => {
  b.add(C(0.04, 0.06, h * 0.3, 8), bark, [0, h * 0.13, 0]);
  for (let i = 0; i < 3; i++) b.add(new THREE.ConeGeometry(h * (0.27 - i * 0.065), h * 0.42, 14), c, [0, h * (0.4 + i * 0.22), 0]);
};
export const cypress = (b, c = "#2f5d43", h = 1.3) => b.add(blob(4), c, [0, h * 0.5, 0], [0, 0, 0], [h * 0.13, h * 0.52, h * 0.13]);
export function palm(b, h = 1.2, seed = 1, leaf = "#3c9a5a", bark = "#9a6a3e") {
  const r = rng(seed * 31),
    lean = 0.2 + r() * 0.2;
  b.add(
    taper(
      [
        [0, 0, 0],
        [lean * 0.3, h * 0.5, 0],
        [lean, h, 0],
      ],
      [0.07, 0.045, 0.04],
      10,
      8,
    ),
    bark,
  );
  const L = leafGeo();
  for (let i = 0; i < 8; i++)
    b.add(L, i % 2 ? leaf : "#2f8450", [lean, h, 0], [0, (i / 8) * 6.283 + r() * 0.3, -0.05 - r() * 0.25], h * 0.55);
  b.add(S(0.05, 10, 8), "#6b4424", [lean + 0.05, h - 0.05, 0.03]);
}
let lg;
function leafGeo() {
  if (lg) return lg;
  const P = [],
    I = [],
    n = 9;
  for (let i = 0; i <= n; i++) {
    const k = i / n,
      x = k * 1.05,
      y = Math.sin(k * 2.5) * 0.26 - k * k * 0.42,
      w = Math.sin(Math.min(1, k * 1.15 + 0.08) * Math.PI) * 0.15;
    P.push(x, y - w * 0.5, -w, x, y + 0.02, 0, x, y - w * 0.5, w);
    if (i) {
      const a = i * 3,
        c = a - 3;
      for (const q of [0, 1]) {
        I.push(c + q, c + q + 1, a + q, a + q, c + q + 1, a + q + 1, c + q, a + q, c + q + 1, a + q, a + q + 1, c + q + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  const f = g.toNonIndexed();
  f.computeVertexNormals();
  return (lg = f);
}
// Diplodocus
export function dino(b, c = "#5aa36a", belly = "#cfe0a0", k = 1) {
  b.add(
    taper(
      [
        [-2.5, 0.42, 0.25],
        [-1.8, 0.5, 0.1],
        [-1.1, 0.85, 0],
        [-0.45, 1.05, 0],
        [0.25, 1.05, 0],
        [0.7, 1.25, 0],
        [1.0, 1.75, 0],
        [1.2, 2.3, 0],
        [1.42, 2.62, 0],
        [1.62, 2.66, 0],
      ],
      [0.02, 0.07, 0.17, 0.44, 0.5, 0.36, 0.19, 0.14, 0.12, 0.13],
      70,
      18,
    ),
    c,
    [0, 0, 0],
    [0, 0, 0],
    k,
  );
  b.add(blob(9), c, [1.68 * k, 2.68 * k, 0], [0, 0, -0.15], [0.24 * k, 0.15 * k, 0.15 * k]);
  for (const s of [-1, 1]) {
    b.add(S(0.035, 10, 8), "#14181a", [1.72 * k, 2.75 * k, s * 0.125 * k], [0, 0, 0], k);
    b.add(
      taper(
        [
          [-0.5, 0.95, s * 0.26],
          [-0.52, 0.5, s * 0.34],
          [-0.48, 0.02, s * 0.33],
        ],
        [0.23, 0.15, 0.16],
        10,
        12,
      ),
      c,
      [0, 0, 0],
      [0, 0, 0],
      k,
    );
    b.add(
      taper(
        [
          [0.42, 0.95, s * 0.26],
          [0.46, 0.5, s * 0.33],
          [0.42, 0.02, s * 0.32],
        ],
        [0.2, 0.13, 0.14],
        10,
        12,
      ),
      c,
      [0, 0, 0],
      [0, 0, 0],
      k,
    );
  }
  for (let i = 0; i < 9; i++)
    b.add(
      S(0.07, 8, 6),
      belly,
      [(-0.75 + i * 0.17) * k, (1.42 + Math.sin(i * 0.4) * 0.1) * k, (i % 2 ? 0.1 : -0.1) * k],
      [0, 0, 0],
      [k, k * 0.4, k],
    );
}
export function helix(
  b,
  h = 3,
  r = 0.45,
  turns = 2,
  c1 = "#f0603c",
  c2 = "#f7c548",
  rungs = ["#58b0a8", "#f3ead6", "#e58bb0", "#7a8fe0"],
  th = 0.075,
) {
  for (const o of [0, Math.PI]) {
    const P = Array.from({ length: 40 }, (_, i) => {
      const a = (i / 39) * turns * 6.283 + o;
      return V(Math.cos(a) * r, (i / 39) * h, Math.sin(a) * r);
    });
    b.add(taper(P, [th, th], 90, 10), o ? c2 : c1);
  }
  const n = Math.round(turns * 9);
  for (let i = 1; i < n; i++) {
    const a = (i / n) * turns * 6.283,
      y = (i / n) * h;
    for (const s of [0, 1])
      b.add(
        C(th * 0.5, th * 0.5, r, 8),
        rungs[(i + s) % 4],
        [Math.cos(a + s * Math.PI) * r * 0.5, y, Math.sin(a + s * Math.PI) * r * 0.5],
        [0, -a, Math.PI / 2],
      );
  }
}
export function flask(b, liquid = "#f2784b", s = 1, glass = "#dff1ee", vr = null) {
  const p = [
    [0, 0],
    [0.42, 0],
    [0.45, 0.05],
    [0.13, 0.62],
    [0.12, 0.88],
    [0.17, 0.9],
    [0.17, 0.94],
    [0, 0.94],
  ];
  b.add(
    lathe(
      [
        [0, 0],
        [0.42, 0],
        [0.46, 0.05],
        [0.235, 0.42],
        [0, 0.42],
      ],
      32,
    ),
    liquid,
    [0, 0, 0],
    [0, 0, 0],
    s,
  );
  (vr || b).add(
    lathe(
      [
        [0.236, 0.42],
        [0.13, 0.62],
        [0.12, 0.88],
        [0.17, 0.9],
        [0.17, 0.95],
        [0, 0.95],
      ],
      32,
    ),
    glass,
    [0, 0, 0],
    [0, 0, 0],
    s,
  );
}
export function padlock(b, c = "#f2b632", k = "#d9dee2", s = 1, open = 0) {
  b.add(extrude(rounded(1, 0.82, 0.16), 0.3, 0.05, 10), c, [0, 0.46 * s, -0.15 * s], [0, 0, 0], s);
  b.add(T(0.29, 0.075, 30, Math.PI), k, [0, (1.08 + open) * s, 0], [0, 0, 0], s);
  for (const x of [-1, 1]) b.add(C(0.075, 0.075, 0.26, 16), k, [0.29 * x * s, (0.97 + open) * s, 0], [0, 0, 0], s);
  b.add(C(0.09, 0.09, 0.04, 20), "#2a2230", [0, 0.52 * s, 0.215 * s], [Math.PI / 2, 0, 0], s);
  b.add(B(0.07, 0.22, 0.04), "#2a2230", [0, 0.38 * s, 0.215 * s], [0, 0, 0], s);
}
// tôle ondulée d'un vrai conteneur
let cg;
const ondule = () => {
  if (cg) return cg;
  const s = new THREE.Shape(),
    n = 15,
    W = 0.94,
    P = [];
  for (let i = 0; i < n; i++) {
    const x = -W / 2 + (i / n) * W,
      d = W / n;
    P.push([x, 0.215], [x + d * 0.36, 0.215], [x + d * 0.5, 0.196], [x + d * 0.86, 0.196]);
  }
  P.push([W / 2, 0.215]);
  s.moveTo(...P[0]);
  P.slice(1).forEach((p) => s.lineTo(...p));
  [...P].reverse().forEach(([x, y]) => s.lineTo(x, -y));
  cg = new THREE.ExtrudeGeometry(s, { depth: 0.38, bevelEnabled: false });
  cg.rotateX(-Math.PI / 2);
  return cg;
};
export function container(b, c, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
  const g = new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V(s, s, s)),
    M = b.M.clone();
  b.M.multiply(g);
  const d = b.x ? c : "#" + new THREE.Color(c).multiplyScalar(0.8).getHexString();
  b.add(ondule(), c, [0, 0.03, 0]);
  for (const y of [0.02, 0.42]) {
    for (const z of [-1, 1]) b.add(B(1, 0.035, 0.03), d, [0, y, z * 0.212]);
    for (const x of [-1, 1]) b.add(B(0.03, 0.035, 0.44), d, [x * 0.485, y, 0]);
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.add(B(0.032, 0.42, 0.032), d, [x * 0.485, 0.22, z * 0.21]);
  for (const z of [-0.12, -0.05, 0.05, 0.12]) b.add(B(0.012, 0.37, 0.012), b.x ? "#b9bfc6" : d, [0.497, 0.22, z]);
  b.add(B(0.01, 0.38, 0.4), d, [0.478, 0.22, 0]);
  b.add(B(0.01, 0.38, 0.4), d, [-0.478, 0.22, 0]);
  b.M.copy(M);
}

// Bâtiments : volumes fins, vrais étages, vitrages
const fenetres = (b, w, h, d, x, z, nx, ny, ink, { y0 = 0.05, kx = 0.6, ky = 0.52, cotes = 4 } = {}) => {
  const W = B(1, 1, 1),
    fw = (w / nx) * kx,
    fh = ((h - y0) / ny) * ky;
  for (let j = 0; j < ny; j++) {
    const y = y0 + ((j + 0.55) * (h - y0)) / ny;
    for (let i = 0; i < nx; i++) b.add(W, ink, [x - w / 2 + ((i + 0.5) * w) / nx, y, z + d / 2], [0, 0, 0], [fw, fh, 0.016]);
    for (let i = 0; i < cotes; i++)
      for (const q of [-1, 1])
        b.add(W, ink, [x + (q * w) / 2, y, z - d / 2 + ((i + 0.5) * d) / cotes], [0, 0, 0], [0.016, fh, (d / cotes) * kx]);
  }
};
const volume = (b, w, h, d, x, z, wall, toit = "#cfd6da") => {
  b.add(B(w, h, d), wall, [x, h / 2 - 0.02, z]);
  b.add(B(w + 0.03, 0.03, d + 0.03), toit, [x, h, z]);
  b.add(B(w - 0.05, 0.034, d - 0.05), "#4a4f5e", [x, h + 0.002, z]);
};
export function hopital(b, wall = "#fdfaf3", ink = "#24455c") {
  volume(b, 2.05, 0.78, 0.8, 0, 0, wall);
  fenetres(b, 2.05, 0.78, 0.8, 0, 0, 14, 4, ink);
  volume(b, 0.62, 1.62, 0.74, 0.12, 0.06, wall);
  fenetres(b, 0.62, 1.62, 0.74, 0.12, 0.06, 5, 8, ink, { y0: 0.2, cotes: 5 });
  volume(b, 0.62, 0.5, 0.5, -0.66, 0.56, wall);
  fenetres(b, 0.62, 0.5, 0.5, -0.66, 0.56, 5, 2, ink, { kx: 0.78, ky: 0.6 });
  b.add(B(0.2, 1.36, 0.03), ink, [0.12, 0.86, 0.435]);
  for (let i = 0; i < 9; i++) b.add(B(0.2, 0.01, 0.036), "#cfd6da", [0.12, 0.24 + i * 0.152, 0.436]); // cage d'escalier vitrée
  b.add(B(0.62, 0.03, 0.34), "#ef6a4c", [0.12, 0.2, 0.6]);
  for (const x of [-0.16, 0.4]) b.add(C(0.012, 0.012, 0.2, 6), "#cfd6da", [x, 0.1, 0.74]);
  b.add(B(0.4, 0.17, 0.02), ink, [0.12, 0.09, 0.44]);
  b.add(B(0.3, 0.3, 0.03), "#2f7fb8", [0.12, 1.76, 0.36]);
  for (const x of [-0.06, 0.06]) b.add(B(0.035, 0.2, 0.012), "#fff", [0.12 + x, 1.76, 0.38]);
  b.add(B(0.12, 0.035, 0.012), "#fff", [0.12, 1.76, 0.38]);
  for (const [x, z, w, h] of [
    [-0.7, -0.15, 0.3, 0.09],
    [-0.35, 0.12, 0.16, 0.12],
    [0.72, 0.05, 0.34, 0.08],
    [0.84, -0.22, 0.14, 0.14],
  ])
    b.add(B(w, h, w * 0.7), "#b9bfc6", [x, 0.8 + h / 2, z]);
  b.add(C(0.006, 0.009, 0.42, 5), "#b9bfc6", [0.3, 1.84, -0.12]);
  b.add(C(0.2, 0.2, 0.02, 32), "#4a4f5e", [0.12, 1.64, -0.02]);
}
export function rack(b, k) {
  b.add(B(0.42, 1.06, 0.46), "#2b3c4e", [0, 0.53, 0]);
  b.add(B(0.37, 0.99, 0.02), "#14181a", [0, 0.53, 0.226]);
  for (const x of [-1, 1]) b.add(B(0.012, 1.0, 0.03), "#b9bfc6", [x * 0.185, 0.53, 0.236]);
  for (let i = 0; i < 12; i++) {
    const y = 0.085 + i * 0.08;
    b.add(B(0.345, 0.062, 0.02), "#41586d", [0, y, 0.236]);
    for (const q of [-0.014, 0, 0.014]) b.add(B(0.18, 0.006, 0.004), "#14181a", [0.06, y + q, 0.247]);
    b.add(B(0.016, 0.016, 0.006), (i * 7 + k * 3) % 5 === 0 ? "#ffcf5a" : "#5ff0b0", [-0.142, y, 0.247]);
    b.add(B(0.016, 0.016, 0.006), "#5ff0b0", [-0.112, y, 0.247]);
  }
}
export function usine(b) {
  const br = b.x ? "brique" : "#8c4c38",
    ar = b.x ? "ardoise" : "#3a3f45";
  b.add(B(1.9, 0.62, 1), br, [0, 0.3, 0]);
  b.add(B(1.94, 0.05, 1.04), "#e9e2d4", [0, 0.03, 0]);
  b.add(B(1.93, 0.035, 1.03), "#e9e2d4", [0, 0.62, 0]);
  for (let i = 0; i < 5; i++) {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(0.37, 0);
    s.lineTo(0, 0.3);
    b.add(new THREE.ExtrudeGeometry(s, { depth: 0.98, bevelEnabled: false }), ar, [-0.94 + i * 0.376, 0.635, -0.49]);
    b.add(B(0.012, 0.21, 0.9), "#2a4258", [-0.945 + i * 0.376, 0.77, 0]);
    for (let j = 0; j < 7; j++) b.add(B(0.018, 0.23, 0.012), "#cfd6da", [-0.947 + i * 0.376, 0.77, -0.42 + j * 0.14]);
  }
  for (let i = 0; i < 9; i++)
    if (i !== 6) {
      const x = -0.84 + i * 0.21;
      b.add(B(0.13, 0.36, 0.02), "#2a4258", [x, 0.34, 0.503]);
      b.add(B(0.012, 0.36, 0.026), "#e9e2d4", [x, 0.34, 0.504]);
      for (const y of [0.25, 0.37]) b.add(B(0.13, 0.01, 0.026), "#e9e2d4", [x, y, 0.504]);
      b.add(B(0.16, 0.022, 0.05), "#e9e2d4", [x, 0.15, 0.51]);
    }
  b.add(B(0.24, 0.36, 0.03), "#4a4f5e", [0.42, 0.18, 0.505]);
  for (let i = 0; i < 6; i++) b.add(B(0.24, 0.006, 0.034), "#b9bfc6", [0.42, 0.05 + i * 0.056, 0.506]);
  for (const [x, y] of [
    [-0.62, 1.95],
    [-0.24, 1.6],
  ]) {
    b.add(C(0.06, 0.1, y, 20), br, [x, y / 2, -0.72]);
    for (const k of [0.62, 0.82, 0.985])
      b.add(C(0.075 - (k - 0.8) * 0.05, 0.078 - (k - 0.8) * 0.05, 0.025, 20), k > 0.9 ? "#e9e2d4" : "#b9bfc6", [x, y * k, -0.72]);
  }
  b.add(C(0.17, 0.17, 0.5, 22), "#b9bfc6", [0.55, 0.25, -0.75]);
  b.add(new THREE.ConeGeometry(0.175, 0.1, 22), "#b9bfc6", [0.55, 0.55, -0.75]);
  b.add(C(0.17, 0.17, 0.42, 22), "#b9bfc6", [0.93 - 0.03, 0.21, -0.75]);
  b.add(new THREE.ConeGeometry(0.175, 0.1, 22), "#b9bfc6", [0.9, 0.47, -0.75]);
}
export function grue(b) {
  const j = "#f5b83d";
  b.add(B(0.44, 0.1, 0.44), "#e9e2d4", [0, 0.03, 0]);
  treillis(b, [0, 0.05, 0], [0, 1.95, 0], 0.075, 15, j);
  treillis(b, [-0.62, 2.06, 0], [1.42, 2.06, 0], 0.05, 18, j, 0.01);
  treillis(b, [0, 1.95, 0], [0, 2.42, 0], 0.045, 4, j, 0.01);
  b.add(B(0.15, 0.17, 0.15), "#2a4258", [0.13, 1.93, 0.05]);
  b.add(B(0.24, 0.2, 0.17), "#4a4f5e", [-0.55, 1.95, 0]);
  barre(b, [0, 2.42, 0], [1.05, 2.11, 0], 0.006, "#b9bfc6", 4);
  barre(b, [0, 2.42, 0], [-0.55, 2.11, 0], 0.006, "#b9bfc6", 4);
  b.add(B(0.1, 0.05, 0.11), "#4a4f5e", [1.1, 1.99, 0]);
  for (const x of [-0.025, 0.025]) barre(b, [1.1 + x, 1.98, 0], [1.1 + x, 1.42, 0], 0.004, "#4a4f5e", 4);
  for (const x of [-0.3, 0.3]) for (const z of [-0.13, 0.13]) barre(b, [1.1, 1.42, 0], [1.1 + x, 1.25, z], 0.004, "#4a4f5e", 4);
  container(b, "#2fa58e", [1.1, 0.94, 0], [0, 0, 0], 0.7);
}
export function garage(b) {
  b.add(B(2.06, 0.05, 1.1), "#e9e2d4", [0, 0.01, 0]);
  b.add(B(1.95, 0.6, 0.55), "#fff4e4", [0, 0.32, -0.24]);
  b.add(B(1.9, 0.54, 0.46), "#2c5168", [0, 0.31, 0.24]);
  for (let i = 0; i < 11; i++) b.add(B(0.014, 0.55, 0.016), "#cfd6da", [-0.95 + i * 0.19, 0.31, 0.474]);
  for (const y of [0.05, 0.42]) b.add(B(1.91, 0.012, 0.016), "#cfd6da", [0, y, 0.474]);
  b.add(B(2.24, 0.055, 1.3), "#fff4e4", [0, 0.635, 0.06]);
  b.add(B(2.25, 0.022, 1.31), "#d3121c", [0, 0.65, 0.06]);
  for (const x of [-1.04, 1.04]) b.add(C(0.018, 0.018, 0.6, 8), "#cfd6da", [x, 0.31, 0.6]);
  for (const [x, z] of [
    [-0.5, -0.3],
    [0.3, -0.25],
    [0.62, -0.3],
  ])
    b.add(B(0.24, 0.08, 0.16), "#b9bfc6", [x, 0.7, z]);
  b.add(C(0.03, 0.035, 1.5, 14), "#cfd6da", [1.28, 0.75, 0.3]);
  b.add(C(0.26, 0.26, 0.05, 40), "#d3121c", [1.28, 1.55, 0.3], [Math.PI / 2, 0, 0]);
  b.add(T(0.16, 0.022, 36), "#cfd6da", [1.28, 1.55, 0.335]);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.283;
    b.add(B(0.02, 0.15, 0.014), "#cfd6da", [1.28 + Math.sin(a) * 0.075, 1.55 + Math.cos(a) * 0.075, 0.333], [0, 0, -a]);
  }
}
