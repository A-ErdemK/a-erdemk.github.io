// La Terre et sept mondes, un par projet. Le ciel suit une journée, de l'aube à la nuit.
import {
  THREE,
  V,
  mesh,
  Build,
  souffle,
  texture,
  toile,
  lireImage,
  growMat,
  mergeVertices,
  noise3,
  taper,
  canvasTex,
  extrude,
  rounded,
  lathe,
  rng,
  lerp,
  clamp,
  smooth,
  span,
} from "./stage.js";
import { matiere, mono, corps, habiller, reserver, ciel, nuages } from "./matiere.js";
import {
  S,
  C,
  B,
  T,
  piece,
  blob,
  tree,
  pine,
  cypress,
  palm,
  dino,
  helix,
  flask,
  padlock,
  container,
  hopital,
  rack,
  garage,
  usine,
  grue,
  arbre,
  sapin,
  barre,
  treillis,
} from "./objets.js";
import { voiture } from "./voiture.js";

const UP = V(0, 1, 0),
  rad = Math.PI / 180,
  R0 = 3;
const dirOf = (lat, lon) => V(Math.cos(lat * rad) * Math.sin(lon * rad), Math.sin(lat * rad), Math.cos(lat * rad) * Math.cos(lon * rad));
const mat4 = (dir, r, rot = 0, s = 1) =>
  new THREE.Matrix4().compose(
    dir.clone().multiplyScalar(r),
    new THREE.Quaternion().setFromUnitVectors(UP, dir).multiply(new THREE.Quaternion().setFromAxisAngle(UP, rot)),
    V(s, s, s),
  );

// Sol : une sphère déformée, colorée sommet par sommet
const BOULE = new Map(),
  boule = (k) => {
    let g = BOULE.get(k);
    if (!g) {
      g = new THREE.IcosahedronGeometry(1, k);
      g.deleteAttribute("uv");
      g.deleteAttribute("normal");
      BOULE.set(k, (g = mergeVertices(g, 1e-5)));
    }
    return g.clone();
  };
async function ground(height, color) {
  const g = boule(72);
  const P = g.attributes.position,
    K = new Float32Array(P.count * 3),
    c = new THREE.Color(),
    d = V(0, 0, 0);
  for (let i = 0; i < P.count; i++) {
    if (!(i & 255)) await souffle();
    d.fromBufferAttribute(P, i).normalize();
    const h = height(d);
    c.set(color(d, h));
    K[i * 3] = c.r;
    K[i * 3 + 1] = c.g;
    K[i * 3 + 2] = c.b;
    d.multiplyScalar(R0 + h);
    P.setXYZ(i, d.x, d.y, d.z);
  }
  g.setAttribute("color", new THREE.BufferAttribute(K, 3));
  await souffle();
  g.computeVertexNormals();
  await souffle();
  return g;
}
// Ruban (route, marquage) qui suit une suite de directions sur la sphère
function ribbon(D, h, o, wd, y, { dash = 0, closed = true } = {}) {
  const n = D.length,
    P = [],
    N = [],
    I = [],
    m = closed ? n : n - 1;
  for (let i = 0; i <= m; i++) {
    const a = D[i % n],
      q0 = D[closed ? (i + n - 1) % n : Math.max(0, i - 1)],
      q1 = D[closed ? (i + 1) % n : Math.min(n - 1, i + 1)],
      s = q1.clone().sub(q0).cross(a).normalize();
    for (const k of [-1, 1]) {
      const q = a
        .clone()
        .multiplyScalar(R0 + h(a) + y)
        .addScaledVector(s, o + k * wd);
      P.push(q.x, q.y, q.z);
      const v = q.normalize();
      N.push(v.x, v.y, v.z);
    }
    if (i && (!dash || i % dash < dash / 2)) {
      const z = i * 2;
      I.push(z - 2, z - 1, z, z - 1, z + 1, z);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  g.setIndex(I);
  return g;
}
const circle = (c, a, n = 160) => {
  const u = V(0, 1, 0).cross(c).normalize(),
    v = c.clone().cross(u);
  return Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    return c
      .clone()
      .multiplyScalar(Math.cos(a))
      .addScaledVector(u, Math.sin(a) * Math.cos(t))
      .addScaledVector(v, Math.sin(a) * Math.sin(t))
      .normalize();
  });
};
// Pose un objet sur un circuit fermé, tourné dans le sens de la marche
const _x = V(0, 0, 0),
  _y = V(0, 0, 0),
  _z = V(0, 0, 0),
  _b = new THREE.Matrix4();
function ride(g, D, h, k, o, y = 0.03, back = false) {
  const n = D.length,
    q = (((k % 1) + 1) % 1) * n,
    i = Math.floor(q),
    f = q - i;
  _y.copy(D[i % n])
    .lerp(D[(i + 1) % n], f)
    .normalize();
  _z.copy(D[(i + 1) % n])
    .sub(D[i % n])
    .normalize();
  _x.copy(_z).cross(_y).normalize();
  const r = R0 + h(_y) + y;
  g.position.copy(_y).multiplyScalar(r).addScaledVector(_x, o);
  if (back) {
    _x.negate();
    _z.negate();
  }
  g.quaternion.setFromRotationMatrix(_b.makeBasis(_x, _y, _z.negate()));
}
// ce que chaque monde a de particulier : sol, teinte de l'air au bord, échelle du semis
const MONDES = {
  "#f08a3c": ["#a58c5e", 0.72, 0, 0.8, 6],
  "#ffe2a0": ["#5d4c33", 0.7, 0, 0.6, 6],
  petit: ["#a08a62", 0.72, 0, 0.8, 6],
  berge: ["#a8946f", 0.95, 0, 1, 1],
  eau: ["#14384a", 0.12, 0.1, 0, 0],
  automne: ["#8a5a2c", 0.95, 0, 1.6, 3],
  bleu: ["#0e3f63", 0.1, 0, 0, 0],
  ambre: ["#a8611d", 0.1, 0, 0, 0],
  clair: ["#9fbfc4", 0.08, 0, 0, 0],
  quartz: ["#dbe5ea", 0.12, 0, 0, 0],
  hausse: ["#2f6260", 0.2, 0.35, 0, 0],
  baisse: ["#7d4a3f", 0.2, 0.35, 0, 0],
  vert: ["#1e3a31", 0.22, 0, 0, 2],
  toit: ["#6d7883", 0.8, 0, 0.4, 1],
  tuile: ["#a0624a", 0.9, 0, 0.6, 1],
  calcaire: ["#c4b89f", 0.85, 0, 0.7, 1],
  quai: ["#8d8c86", 0.9, 0, 0.6, 1],
  coque: ["#1d2c3a", 0.5, 0, 0, 4],
  "#e4572e": ["#a5281c", 0.3, 0, 0, 0],
};
// sol de chaque monde : [relief], teinte de l'air au bord, épaisseur de l'air
const SOLS = {
  terre: [[0.5, 2.2, 0.7, 0], "#d3e4f1", 0.62],
  portail: [[0.42, 2.6, 0.6, 0], "#cfe0ea", 0.46],
  echecs: [[0.4, 1.7, 0.4, 0], "#dfe5e6", 0.2],
  data: [[0.3, 1.5, 0.3, 0], "#dbe8ee", 0.42],
  cicd: [[0.36, 2.2, 0.4, 0], "#d6e4e8", 0.5],
  jurassique: [[0.45, 2.4, 0.9, 0], "#dfe6d4", 0.5],
  auto: [[0.4, 2.2, 0.7, 34], "#f0dcc4", 0.42],
  trading: [[0.4, 2.3, 0.7, 0], "#35507a", 0.55],
};
const TEINTE = new Map(),
  teinte = (c) => {
    let q = TEINTE.get(c);
    if (!q) TEINTE.set(c, (q = new THREE.Color(c)));
    return q;
  },
  mixc = (a, b, k) => new THREE.Color().copy(teinte(a)).lerp(teinte(b), clamp(k));

// butte de grès : falaises et plateau, usés par le bruit
const voileMat = (t) => {
  const m = new THREE.MeshStandardMaterial({ alphaMap: t, transparent: true, roughness: 1, depthWrite: false });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      "#include <opaque_fragment>",
      "diffuseColor.a*=smoothstep(.02,.42,dot(normalize(vViewPosition),normal));\n#include <opaque_fragment>",
    );
  };
  m.customProgramCacheKey = () => "voile";
  return m;
};
const BU = {};
function butte(k) {
  if (BU[k]) return BU[k];
  const g0 = lathe(
      [
        [0.62, 0],
        [0.5, 0.1],
        [0.42, 0.2],
        [0.37, 0.24],
        [0.35, 0.5],
        [0.36, 0.56],
        [0.33, 0.6],
        [0.32, 0.86],
        [0.29, 0.9],
        [0.15, 0.92],
        [0, 0.92],
      ],
      56,
    ),
    n = noise3(k + 20);
  g0.deleteAttribute("uv");
  g0.deleteAttribute("normal");
  const g = mergeVertices(g0, 1e-3),
    P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i),
      y = P.getY(i),
      z = P.getZ(i),
      q = 0.72 + n(x * 3.4, y * 0.7, z * 3.4, 4) * 0.62;
    P.setXYZ(i, x * q, y * (0.9 + n(x * 2, 5, z * 2) * 0.2), z * q);
  }
  g.computeVertexNormals();
  return (BU[k] = g);
}
// Ce que les matières reflètent : un ciel clair, un horizon plus chaud, le sol
function cielEnv(renderer) {
  const s = new THREE.Scene(),
    g = new THREE.SphereGeometry(10, 48, 32),
    P = g.attributes.position,
    K = new Float32Array(P.count * 3),
    c = new THREE.Color(),
    ha = new THREE.Color("#7fa8cc"),
    ho = new THREE.Color("#fff2e2").multiplyScalar(1.7),
    so = new THREE.Color("#5c5a50").multiplyScalar(0.55);
  for (let i = 0; i < P.count; i++) {
    const y = P.getY(i) / 10;
    if (y > 0) c.copy(ho).lerp(ha, Math.pow(y, 0.55));
    else c.copy(ho).lerp(so, Math.min(1, -y * 5));
    K.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(K, 3));
  s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  for (const [x, y, z, w, h, k] of [
    [-6, 5, 5, 3.4, 2, 3.2],
    [7, 4, 2, 2.4, 3, 1.8],
    [1, 8, -3, 5, 2, 1.4],
  ]) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffffff").multiplyScalar(k), side: THREE.DoubleSide }),
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  }
  const p = new THREE.PMREMGenerator(renderer),
    t = p.fromScene(s, 0.04).texture;
  p.dispose();
  return t;
}
// L'eau est une sphère lisse : le relief plonge dessous, les rives se dessinent toutes seules
const mer = (w, c = [0.012, 0.09, 0.15], k = 0.65) =>
  mesh(
    new THREE.SphereGeometry(R0 - 0.02, 96, 64),
    habiller(new THREE.MeshStandardMaterial(), { fixe: [...c, 0.18, 0.1, 0, 0], brume: { c: SOLS[w.id][1], k } }),
    null,
    null,
    w.spin,
  );
const pres = (D, d, n = 3) => {
  let m = -1;
  for (let i = 0; i < D.length; i += n) {
    const c = D[i].dot(d);
    if (c > m) m = c;
  }
  return Math.acos(Math.min(1, m));
};
// Les huit mondes, dans l'ordre de la visite : identité, taille et inclinaison
const PLAN = [
  ["terre", 1, 0.4],
  ["portail", 1, -0.3],
  ["echecs", 0.94, 0.24],
  ["data", 1, -0.3],
  ["cicd", 0.93, -0.36],
  ["jurassique", 0.94, -0.45],
  ["auto", 1, 0],
  ["trading", 0.94, -0.36],
];
const adresse = (nom) => new URL(`../../img/${nom}`, import.meta.url).href;

// Prépare le ciel, la lumière et la place de chaque monde. Les mondes eux-mêmes se bâtissent ensuite, un par un.
export default async function mondes(stage) {
  reserver(MONDES);
  Build.matiere = matiere;
  const [TN, voileTerre, carte] = await Promise.all([ciel(), texture(adresse("voile-terre.webp")), lireImage(adresse("terre.png"))]);
  const scene = new THREE.Scene(),
    n3 = noise3(5);
  scene.environment = cielEnv(stage.renderer);
  const worlds = PLAN.map(([id, size, tilt], i) => {
    const g = new THREE.Group(),
      spin = new THREE.Group();
    g.add(spin);
    scene.add(g);
    return {
      id,
      size,
      tilt,
      g,
      spin,
      pos: V((i % 2 ? 1 : -1) * 6 * Math.min(i, 1), -i * 17, -i * 9),
      mats: [],
      anim: [],
      front: 0,
      pret: false,
    };
  });
  const lx = toile(720, 360).getContext("2d", { willReadFrequently: true });
  lx.drawImage(carte, 0, 0);
  const LP = lx.getImageData(0, 0, 720, 360).data;
  const mask = (d) => {
    const u = ((((Math.atan2(d.x, d.z) / 6.28318 + 0.5) % 1) + 1) % 1) * 719,
      v = clamp(0.5 - Math.asin(clamp(d.y, -1, 1)) / Math.PI) * 359,
      x = Math.floor(u),
      y = Math.floor(v),
      a = u - x,
      b = v - y,
      q = (i, j) => LP[(Math.min(359, j) * 720 + (i % 720)) * 4] / 255;
    return lerp(lerp(q(x, y), q(x + 1, y), a), lerp(q(x, y + 1), q(x + 1, y + 1), a), b);
  };

  const planet = async (id, height, color) => {
    const w = worlds.find((q) => q.id === id),
      { spin } = w;
    w.gnd = mesh(
      await ground(height, color),
      corps({ sol: { k: SOLS[id][0] }, brume: { c: SOLS[id][1], k: SOLS[id][2] } }),
      null,
      null,
      spin,
    );
    const b = new Build(),
      verre = new Build(),
      m = decor(),
      mv = vitre(),
      r = rng(id.length * 991 + 7);
    return Object.assign(w, {
      height,
      b,
      lit: { at: (q, d) => b.at(q, d), add: (g, c, ...a) => b.add(g, "lum", ...a) },
      mats: [m, mv],
      r,
      async put(lat, lon, rot, scale, fn, sh, sink = 0.03) {
        await souffle();
        const t = mat4(dirOf(lat, lon), R0 + height(dirOf(lat, lon)) - sink, rot, scale),
          dl = 0.05 + r() * 0.85;
        b.at(t, dl);
        verre.at(t, dl);
        fn(b, verre);
        return t;
      },
      async scatter(n, min, fn, ok = () => 1) {
        const pts = [],
          proche = Math.cos(min);
        let k = 0;
        while (pts.length < n && k++ < n * 40) {
          const d = V(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1);
          if (d.length() > 1) continue;
          d.normalize();
          await souffle();
          if (!ok(d) || pts.some((q) => q.x * d.x + q.y * d.y + q.z * d.z > proche)) continue;
          pts.push(d);
          b.at(mat4(d, R0 + height(d) - 0.03, r() * 6.3, 0.8 + r() * 0.5), 0.05 + r() * 0.85);
          fn(b, d, r);
        }
      },
      async done() {
        await souffle();
        if (b.n) b.mesh(m, spin);
        await souffle();
        if (verre.n) {
          const q = verre.mesh(mv, spin);
          q.castShadow = false;
          q.renderOrder = 2;
        }
      },
    });
  };
  const decor = () => habiller(growMat({ std: 1 })),
    vitre = () =>
      growMat({ std: 1, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false, envMapIntensity: 2.2 });
  const away = (list) => (d) => list.every(([la, lo, a]) => dirOf(la, lo).angleTo(d) > a);

  // ce que les légendes viennent pointer
  const pts0 = [];
  let portes0, rouge;
  const fumee = TN.clone();
  fumee.repeat.set(0.5, 0.5);
  fumee.offset.set(0, 0);
  fumee.needsUpdate = true;

  const CHANTIERS = [
    // 0. La Terre, avec Orléans épinglée
    async () => {
      const h = (d) => {
        const m = Math.max(smooth((mask(d) - 0.42) / 0.2), smooth((d.y - 0.965 + n3(d.x * 9, 1, d.z * 9) * 0.012) / 0.012) * 0.7);
        return m * (0.075 + n3(d.x * 3.5, d.y * 3.5, d.z * 3.5, 4) * 0.12) - 0.02;
      };
      const w = await planet(
        "terre",
        h,
        (d, y) => {
          const n = n3(d.x * 5, d.y * 5, d.z * 5),
            la = Math.abs(d.y);
          if (y < 0.0) return mixc("#12405e", "#1f6482", n * 1.4 - 0.2);
          if (d.y > 0.93 || d.y < -0.9) return mixc("#ffffff", "#dfe9ea", n);
          const dry = smooth(1 - Math.abs(la - 0.38) * 5) * 0.95;
          const c = mixc(mixc("#6f8147", "#3f5a30", n * 1.6 - 0.3), "#d6ab6c", dry * (0.4 + n));
          return c.lerp(teinte("#8f8069"), smooth((y - 0.085) / 0.05) * 0.8);
        },
        78,
      );
      mesh(
        new THREE.SphereGeometry(R0 + 0.012, 96, 64),
        habiller(new THREE.MeshStandardMaterial(), { fixe: [0.012, 0.09, 0.17, 0.2, 0.1, 0, 0], brume: { c: SOLS.terre[1], k: 0.75 } }),
        null,
        null,
        w.spin,
      );
      const onLand = (d) => mask(d) > 0.72 && Math.abs(d.y) < 0.86 && dirOf(47.9, 1.9).angleTo(d) > 0.1;
      await w.scatter(
        620,
        0.036,
        (b, d, r) =>
          Math.abs(d.y) > 0.6
            ? sapin(b, r() < 0.5 ? "#2f6b52" : "#3d7d58", 0.13)
            : arbre(b, r() < 0.5 ? "#3f8f4f" : "#57a457", 0.12, 1 + Math.floor(r() * 9), 1),
        (d) => onLand(d) && !(Math.abs(d.y) < 0.52 && Math.abs(d.y) > 0.22 && n3(d.x * 5, d.y * 5, d.z * 5) > 0.36) && h(d) < 0.125,
      );
      await w.put(
        47.9,
        1.9,
        0,
        1,
        (b) => {
          b.add(C(0.012, 0.012, 0.6, 12), "#e9edf0", [0, 0.3, 0]);
          b.add(S(0.1, 32, 24), "#e5322d", [0, 0.64, 0]);
          b.add(T(0.075, 0.008, 40), "#f2b632", [0, 0.012, 0], [Math.PI / 2, 0, 0]);
        },
        1,
        0,
      );
      const vt = voileTerre,
        cm = mesh(new THREE.SphereGeometry(R0 + 0.14, 96, 64), voileMat(vt), null, null, w.spin),
        co = mesh(
          new THREE.SphereGeometry(R0 + 0.03, 72, 48),
          new THREE.MeshBasicMaterial({ alphaMap: vt, transparent: true, color: "#06182a", opacity: 0.42, depthWrite: false }),
          null,
          null,
          w.spin,
        );
      cm.castShadow = cm.receiveShadow = co.castShadow = false;
      cm.renderOrder = 2;
      co.renderOrder = 1;
      w.anim.push((t) => {
        cm.rotation.y = 1.9 + t * 0.022;
        co.rotation.y = cm.rotation.y + 0.045;
      });
      w.front = -14;
      const tour = new THREE.Group(),
        av = new Build();
      tour.rotation.set(0.5, 0, 0.36);
      w.g.add(tour);
      av.at(
        new THREE.Matrix4().compose(
          V(4.02, 0, 0),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -Math.PI / 2)),
          V(0.72, 0.72, 0.72),
        ),
      );
      av.add(C(0.105, 0.105, 0.9, 20), "#fffaf2", [0, 0, 0], [Math.PI / 2, 0, 0]);
      av.add(S(0.105, 20, 14), "#fffaf2", [0, 0, 0.45], [0, 0, 0], [1, 1, 1.7]);
      av.add(new THREE.ConeGeometry(0.105, 0.42, 20), "#fffaf2", [0, 0.03, -0.64], [-Math.PI / 2 - 0.07, 0, 0]);
      av.add(S(0.09, 16, 10), "#24455c", [0, 0.045, 0.47], [0, 0, 0], [0.85, 0.75, 1]);
      for (const q of [-1, 1]) {
        const sh = new THREE.Shape();
        sh.moveTo(0, 0.17);
        sh.lineTo(0.82, -0.2);
        sh.lineTo(0.82, -0.32);
        sh.lineTo(0, -0.14);
        av.add(extrude(sh, 0.018, 0.006, 4), "#fffaf2", [0, -0.03, 0.05], [Math.PI / 2, q > 0 ? 0 : Math.PI, 0]);
        av.add(B(0.3, 0.014, 0.12), "#fffaf2", [q * 0.16, 0.05, -0.74]);
        av.add(C(0.05, 0.045, 0.2, 14), "#24455c", [q * 0.36, -0.1, 0.1], [Math.PI / 2, 0, 0]);
      }
      av.add(B(0.025, 0.28, 0.17), "#e5322d", [0, 0.19, -0.75], [-0.35, 0, 0]);
      av.mesh(corps(), tour);
      for (const [q, th] of [
        [-0.02, 0.009],
        [0.02, 0.009],
      ]) {
        const tr = mesh(
          new THREE.TorusGeometry(4.02 + q, th, 6, 70, 1.15),
          new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.6 }),
          null,
          [Math.PI / 2, 0, 0],
          tour,
        );
        tr.rotation.set(Math.PI / 2, 0, -1.29);
        tr.castShadow = tr.receiveShadow = false;
        tr.position.y = q * 3;
      }
      w.anim.push((t) => (tour.rotation.y = -t * 0.26 - 0.55));
      await w.done();
    },
    // 1. Portail Infra : l'hôpital de Gien au-dessus de la Loire. Un pont, un portail gardé, et l'ambulance qui tourne
    async () => {
      const c0 = dirOf(27, 0),
        ring = circle(c0, 0.6),
        fence = circle(c0, 0.76, 108),
        loire = Array.from({ length: 300 }, (_, i) => {
          const o = (i / 300) * 360;
          return dirOf(-33 + 5 * Math.sin((o * 2 + 8) * rad) + 2.4 * Math.sin(o * 3 * rad), o);
        }),
        village = dirOf(-14, -34),
        route = Array.from({ length: 60 }, (_, i) => dirOf(-7 - i * 1.05, 0)),
        h = (d) => {
          const e = pres(loire, d) + (n3(d.x * 7, d.y * 7, d.z * 7) - 0.5) * 0.03;
          return (
            -0.11 * (1 - smooth((e - 0.07) / 0.05)) +
            (n3(d.x * 1.6, d.y * 1.6, d.z * 1.6) - 0.5) *
              0.3 *
              smooth((c0.angleTo(d) - 0.8) / 0.4) *
              smooth((e - 0.13) / 0.2) *
              smooth((pres(route, d) - 0.07) / 0.15)
          );
        },
        w = await planet("portail", h, (d, y) => {
          const n = n3(d.x * 3, d.y * 3, d.z * 3),
            m = n3(d.x * 1.7 + 6, d.y * 1.7, d.z * 1.7);
          return pres(loire, d) < 0.128
            ? mixc("#b3a57c", "#8d8258", n)
            : mixc(mixc("#7f8a52", "#4a5c33", n * 1.8 - 0.4), "#9a9355", smooth((m - 0.52) / 0.12) * 0.7);
        });
      mer(w);
      const road = (o, wd, y, c, k) => {
        const m = mesh(ribbon(ring, h, o, wd, y, k), mono(c), null, null, w.spin);
        m.castShadow = false;
      };
      road(0, 0.2, 0.016, "#4a4f5e");
      road(0, 0.011, 0.024, "#fff8ea", { dash: 6 });
      road(-0.205, 0.022, 0.026, "#f6ecd9");
      road(0.205, 0.022, 0.026, "#f6ecd9");
      // la route qui passe le portail puis le pont
      for (const [o, wd, y, c] of [
        [0, 0.15, 0.014, "#4a4f5e"],
        [-0.155, 0.016, 0.022, "#f6ecd9"],
        [0.155, 0.016, 0.022, "#f6ecd9"],
      ])
        mesh(
          ribbon(route, () => 0, o, wd, y, { closed: false }),
          mono(c, { double: 1 }),
          null,
          null,
          w.spin,
        ).castShadow = false;
      await w.put(
        -33,
        0,
        Math.PI / 2,
        1,
        (b) => {
          const s = new THREE.Shape(),
            L = 0.52;
          s.moveTo(-L, -0.1);
          s.lineTo(L, -0.1);
          s.lineTo(L, 0.03);
          s.quadraticCurveTo(0, 0.25, -L, 0.03);
          s.closePath();
          for (const [x, r] of [
            [-0.27, 0.095],
            [0, 0.125],
            [0.27, 0.095],
          ]) {
            const p = new THREE.Path();
            p.absarc(x, -0.045, r, 0, Math.PI, false);
            p.lineTo(x - r, -0.09);
            p.lineTo(x + r, -0.09);
            p.closePath();
            s.holes.push(p);
          }
          b.add(new THREE.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: false, curveSegments: 18 }), "calcaire", [0, 0, -0.18]);
          const y = (x) => {
            const t = (x / L + 1) / 2;
            return 2 * t * (1 - t) * 0.25 + (t * t + (1 - t) ** 2) * 0.03;
          };
          for (let i = 0; i < 14; i++) {
            const x = -L + ((i + 0.5) / 14) * 2 * L,
              a = Math.atan2(y(x + 0.03) - y(x - 0.03), 0.06),
              l = (2 * L) / 14 + 0.012;
            b.add(B(l, 0.012, 0.29), "#4a4f5e", [x, y(x) + 0.004, 0], [0, 0, a]);
            for (const z of [-0.168, 0.168]) b.add(B(l, 0.07, 0.024), "calcaire", [x, y(x) + 0.034, z], [0, 0, a]);
          }
          for (const x of [-0.135, 0.135]) for (const z of [-0.2, 0.2]) b.add(C(0.045, 0.055, 0.15, 6), "calcaire", [x, -0.02, z]);
        },
        0,
        0,
      );
      await w.put(31, 0, 0, 1.12, (b) => {
        hopital(b);
      });
      // les serveurs, debout et en rang
      for (const [i, o] of [-33, -42, -51, -60].entries()) await w.put(31 - i * 1.5, o, 0.25 + i * 0.12, 0.94, (b) => rack(b, i));
      // la clôture et son portail, avec le cadenas dessus
      for (const d of fence) {
        const la = Math.asin(d.y) / rad,
          lo = Math.atan2(d.x, d.z) / rad;
        if (Math.abs(lo) < 9 && la < 20) continue;
        await w.put(
          la,
          lo,
          0,
          1,
          (b) => {
            b.add(B(0.026, 0.34, 0.026), "#4a4f5e", [0, 0.17, 0]);
          },
          0,
          0,
        );
      }
      const fr = (y) => {
        mesh(ribbon(circle(c0, 0.76, 160), h, 0, 0.009, y), mono("#4a4f5e", { double: 1 }), null, null, w.spin);
      };
      fr(0.07);
      fr(0.13);
      fr(0.19);
      fr(0.25);
      fr(0.31);
      await w.put(
        -16.5,
        0,
        0,
        1,
        (b) => {
          for (const x of [-0.36, 0.36]) {
            b.add(B(0.15, 0.62, 0.15), "calcaire", [x, 0.3, 0]);
            b.add(B(0.19, 0.045, 0.19), "#cfd6da", [x, 0.63, 0]);
            b.add(S(0.045, 16, 12), "lum", [x, 0.69, 0]);
          }
          for (let i = 0; i < 9; i++) b.add(C(0.011, 0.011, 0.46, 8), "#2b3c4e", [-0.26 + i * 0.065, 0.27, 0]);
          for (const y of [0.08, 0.46]) b.add(B(0.58, 0.022, 0.022), "#2b3c4e", [0, y, 0]);
          const M = b.M.clone();
          b.M.multiply(
            new THREE.Matrix4().compose(V(0, 0.16, 0.34), new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -1.0), V(0.62, 0.62, 0.62)),
          );
          padlock(b);
          b.M.copy(M);
        },
        1,
        0,
      );
      // le village au bord de la Loire
      await w.scatter(
        34,
        0.062,
        (b, d, r) => {
          const c = ["#e9e2d4", "calcaire", "#fff4e4"][Math.floor(r() * 3)],
            l = 0.15 + r() * 0.08,
            s = new THREE.Shape();
          s.moveTo(-0.075, 0);
          s.lineTo(0.075, 0);
          s.lineTo(0, 0.085);
          s.closePath();
          b.add(B(0.13, 0.12, l), c, [0, 0.07, 0]);
          b.add(new THREE.ExtrudeGeometry(s, { depth: l + 0.02, bevelEnabled: false }), r() < 0.6 ? "toit" : "tuile", [
            0,
            0.125,
            -(l + 0.02) / 2,
          ]);
          b.add(B(0.022, 0.06, 0.022), "brique", [0.03, 0.2, l * 0.28]);
          for (const z of [-0.3, 0.3]) for (const x of [-1, 1]) b.add(B(0.006, 0.04, 0.03), "#24455c", [x * 0.066, 0.08, z * l]);
        },
        (d) => village.angleTo(d) < 0.36 && pres(loire, d) > 0.155 && c0.angleTo(d) > 0.82 && pres(route, d) > 0.12,
      );
      await w.put(
        -15,
        -33,
        0.3,
        1,
        (b) => {
          b.add(B(0.2, 0.18, 0.36), "calcaire", [0, 0.09, 0]);
          b.add(
            new THREE.ExtrudeGeometry(
              (() => {
                const s = new THREE.Shape();
                s.moveTo(-0.115, 0);
                s.lineTo(0.115, 0);
                s.lineTo(0, 0.13);
                s.closePath();
                return s;
              })(),
              { depth: 0.38, bevelEnabled: false },
            ),
            "toit",
            [0, 0.18, -0.19],
          );
          b.add(B(0.12, 0.34, 0.12), "calcaire", [0, 0.17, 0.23]);
          b.add(new THREE.ConeGeometry(0.095, 0.26, 4), "toit", [0, 0.47, 0.23], [0, Math.PI / 4, 0]);
        },
        0,
        0,
      );
      // hélistation
      await w.put(-14, 34, 0, 1.0, (b) => {
        b.add(C(0.5, 0.54, 0.07, 40), "#4a4f5e", [0, 0.04, 0]);
        b.add(T(0.4, 0.022, 44), "#fff8ea", [0, 0.08, 0], [Math.PI / 2, 0, 0]);
        for (const x of [-0.13, 0.13]) b.add(B(0.07, 0.02, 0.42), "#fff8ea", [x, 0.085, 0]);
        b.add(B(0.26, 0.02, 0.07), "#fff8ea", [0, 0.085, 0]);
      });
      const he = new THREE.Group(),
        hb = new Build(),
        rot = new Build(),
        inner = new THREE.Group();
      he.applyMatrix4(mat4(dirOf(-14, 34), R0 + 0.09, 0.9, 0.72));
      w.spin.add(he);
      he.add(inner);
      hb.add(S(0.3, 26, 18), "#fffaf2", [0, 0.36, 0], [0, 0, 0], [1.35, 0.95, 0.95]);
      hb.add(S(0.25, 22, 16), "#24455c", [0.17, 0.4, 0], [0, 0, 0], [1.08, 0.85, 0.92]);
      hb.add(new THREE.ConeGeometry(0.1, 0.85, 14), "#e5482f", [-0.7, 0.42, 0], [0, 0, Math.PI / 2]);
      hb.add(B(0.16, 0.26, 0.03), "#e5482f", [-1.05, 0.53, 0], [0, 0, 0.3]);
      hb.add(B(0.62, 0.05, 0.6), "#e5482f", [-0.05, 0.27, 0]);
      for (const z of [-0.2, 0.2]) {
        hb.add(C(0.02, 0.02, 0.7, 8), "#4a4f5e", [0, 0.02, z], [0, 0, Math.PI / 2]);
        for (const x of [-0.16, 0.16]) hb.add(C(0.014, 0.014, 0.16, 6), "#4a4f5e", [x, 0.09, z]);
      }
      hb.add(C(0.025, 0.025, 0.14, 8), "#4a4f5e", [0, 0.68, 0]);
      const hm = corps();
      hb.mesh(hm, inner);
      for (let i = 0; i < 4; i++)
        rot.add(
          B(0.78, 0.014, 0.06),
          "#2f3444",
          [Math.cos((i * Math.PI) / 2) * 0.39, 0.76, Math.sin((i * Math.PI) / 2) * 0.39],
          [0, (-i * Math.PI) / 2, 0],
        );
      const rm = rot.mesh(hm, inner);
      w.anim.push((t) => {
        rm.rotation.y = t * 17;
        inner.position.y = 0.32 + Math.sin(t * 0.7) * 0.24;
        inner.rotation.set(Math.sin(t * 0.9) * 0.05, Math.sin(t * 0.4) * 0.35, 0.04);
      });
      // l'ambulance et deux voitures
      const van = (c, amb) => {
        const q = new Build(),
          g = new THREE.Group();
        q.add(extrude(rounded(0.42, 0.34, 0.07), 0.62, 0.03, 8), c, [0, 0.29, -0.36]);
        q.add(B(0.4, 0.13, 0.03), "#24455c", [0, 0.33, -0.4]);
        q.add(B(0.5, 0.11, 0.4), "#24455c", [0, 0.35, -0.12]);
        if (amb) {
          q.add(B(0.5, 0.055, 0.66), "#e5322d", [0, 0.22, -0.03]);
          q.add(B(0.24, 0.07, 0.09), "#2f8fe0", [0, 0.5, -0.24]);
          q.add(B(0.06, 0.02, 0.2), "#e5322d", [0, 0.495, 0.1]);
          q.add(B(0.2, 0.02, 0.06), "#e5322d", [0, 0.495, 0.1]);
        }
        for (const x of [-0.22, 0.22])
          for (const z of [-0.22, 0.2]) q.add(C(0.085, 0.085, 0.07, 16), "#22252e", [x, 0.085, z], [0, 0, Math.PI / 2]);
        q.mesh(hm, g);
        g.scale.setScalar(0.78);
        w.spin.add(g);
        return g;
      };
      const V3 = [
        [van("#fffaf2", 1), 0, 0.1, 0.055, 0],
        [van("#f2b632"), 0.42, 0.1, 0.055, 0],
        [van("#2f7fb8"), 0.7, -0.1, -0.045, 1],
      ];
      w.anim.push((t) => V3.forEach(([g, a, o, v, bk]) => ride(g, ring, h, a + t * v, o, 0.022, !!bk)));
      await w.scatter(
        620,
        0.044,
        (b, d, r) =>
          r() < 0.74
            ? arbre(b, ["#3f9a72", "#58b184", "#4f9e62"][Math.floor(r() * 3)], 0.17 + r() * 0.06, 1 + Math.floor(r() * 9), 1)
            : sapin(b, "#2f7d64", 0.25),
        (d) =>
          (n3(d.x * 2.6, d.y * 2.6, d.z * 2.6) > 0.46 || (village.angleTo(d) > 0.37 && village.angleTo(d) < 0.5)) &&
          c0.angleTo(d) > 0.84 &&
          village.angleTo(d) > 0.37 &&
          pres(loire, d) > 0.15 &&
          pres(route, d) > 0.11 &&
          dirOf(-14, 34).angleTo(d) > 0.24 &&
          dirOf(-16, 0).angleTo(d) > 0.22,
      );
      await w.done();
    },
    // 2. Échecs en réseau : damier, pièces, et les coups qui voyagent d'un camp à l'autre
    async () => {
      const tile = (d) => {
          const a = [Math.abs(d.x), Math.abs(d.y), Math.abs(d.z)],
            m = Math.max(...a),
            u = a[0] === m ? [d.y, d.z] : a[1] === m ? [d.x, d.z] : [d.x, d.y],
            f = (v) => (Math.atan(v / m) / (Math.PI / 4)) * 3 + 3;
          return [f(u[0]), f(u[1]), a.indexOf(m)];
        },
        par = (d) => {
          const [a, b, c] = tile(d);
          return (Math.floor(a) + Math.floor(b) + c) & 1;
        };
      const h = () => 0,
        w = await planet("echecs", h, () => "#fff", 40);
      w.gnd.visible = false;
      const box = new Build(),
        N = 6;
      for (let f = 0; f < 6; f++)
        for (let i = 0; i < N; i++)
          for (let j = 0; j < N; j++) {
            await souffle();
            const P = [],
              I = [],
              q = 6,
              ax = f >> 1,
              sg = f & 1 ? 1 : -1;
            for (let a = 0; a <= q; a++)
              for (let c = 0; c <= q; c++) {
                const e = 0.012,
                  u = Math.tan(((((i + e + (a / q) * (1 - 2 * e)) / N) * 2 - 1) * Math.PI) / 4),
                  v = Math.tan(((((j + e + (c / q) * (1 - 2 * e)) / N) * 2 - 1) * Math.PI) / 4),
                  d = V(0, 0, 0);
                d.setComponent(ax, sg);
                d.setComponent((ax + 1) % 3, u);
                d.setComponent((ax + 2) % 3, v * sg);
                d.normalize();
                const edge = a === 0 || c === 0 || a === q || c === q;
                d.multiplyScalar(R0 - (edge ? 0.022 : 0));
                P.push(d.x, d.y, d.z);
                if (a && c) {
                  const z = a * (q + 1) + c,
                    y = z - q - 1;
                  I.push(y - 1, z - 1, y, z - 1, z, y);
                }
              }
            const g = new THREE.BufferGeometry();
            g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
            g.setIndex(I);
            g.computeVertexNormals();
            box.add(g, (i + j + ax + (f & 1)) & 1 ? "#f4ead8" : "vert");
          }
      box.mesh(corps(), w.spin);
      mesh(new THREE.SphereGeometry(R0 - 0.03, 64, 48), mono("#4a1b1b"), null, null, w.spin);
      const spot = (f, i, j) => {
        const ax = f >> 1,
          sg = f & 1 ? 1 : -1,
          u = Math.tan(((((i + 0.5) / N) * 2 - 1) * Math.PI) / 4),
          v = Math.tan(((((j + 0.5) / N) * 2 - 1) * Math.PI) / 4),
          d = V(0, 0, 0);
        d.setComponent(ax, sg);
        d.setComponent((ax + 1) % 3, u);
        d.setComponent((ax + 2) % 3, v * sg);
        return d.normalize();
      };
      const iv = "#fff7e6",
        eb = "#2b2430",
        pts = pts0;
      const L = [
        [3, 2, 1, "k", iv, 1.32],
        [3, 3, 4, "k", eb, 1.32],
        [3, 4, 1, "q", iv, 1.24],
        [3, 5, 3, "n", eb, 1.2],
        [3, 4, 0, "n", iv, 1.2],
        [3, 1, 4, "q", eb, 1.24],
        [3, 0, 1, "b", iv, 1.12],
        [3, 0, 5, "r", eb, 1.06],
        [3, 5, 5, "r", eb, 1.06],
        [3, 2, 3, "p", eb, 1.0],
        [3, 3, 2, "p", iv, 1.0],
        [3, 1, 2, "p", iv, 1.0],
        [3, 4, 4, "p", eb, 1.0],
        [3, 5, 1, "r", iv, 1.06],
        [3, 0, 3, "p", eb, 1.0],
        [3, 2, 5, "b", eb, 1.12],
      ];
      for (const [f, i, j, k, c, s] of L) {
        const d = spot(f, i, j);
        await w.put(
          Math.asin(d.y) / rad,
          Math.atan2(d.x, d.z) / rad,
          k === "n" ? (c === iv ? Math.PI + 0.35 : -0.35) : 0,
          s * 0.82,
          (b) => piece(b, k, c),
          1,
          0,
        );
        pts.push(d);
      }
      const laiton = mono("#ffc94d"),
        arcs = [
          [0, 1],
          [2, 5],
          [4, 3],
        ].map(([a, b], i) => {
          const A = pts[a],
            Bb = pts[b],
            c = new THREE.QuadraticBezierCurve3(
              A.clone().multiplyScalar(R0 + 1.35),
              A.clone()
                .add(Bb)
                .normalize()
                .multiplyScalar(R0 + 2.7),
              Bb.clone().multiplyScalar(R0 + 1.35),
            );
          mesh(new THREE.TubeGeometry(c, 60, 0.008, 8), laiton, null, null, w.spin);
          const k = mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), laiton, null, null, w.spin);
          return { c, k, o: i * 0.37 };
        });
      pts.pli = arcs[0].k;
      w.anim.push((t) =>
        arcs.forEach(({ c, k, o }) => {
          const q = (t * 0.22 + o) % 1;
          k.position.copy(c.getPoint(smooth(q)));
          k.rotation.set(t + o, t * 1.3, 0);
        }),
      );
      await w.done();
    },
    // 3. Data Pipeline : de la verrerie de laboratoire posée sur un monde minéral, et des conduites qui en font le tour
    async () => {
      const h = (d) => (n3(d.x * 1.8, d.y * 1.8, d.z * 1.8, 4) - 0.5) * 0.2 * smooth((dirOf(38, 4).angleTo(d) - 0.55) / 0.4),
        w = await planet("data", h, (d) =>
          mixc(
            mixc("#d9d4ca", "#a39d92", n3(d.x * 2.5, d.y * 2.5, d.z * 2.5) * 1.8 - 0.4),
            "#7f8d94",
            smooth((n3(d.x * 1.6 + 4, d.y * 1.6, d.z * 1.6) - 0.52) / 0.14) * 0.55,
          ),
        );
      const pipes = new Build();
      ["cuivre", "#cfd6da", "cuivre"].forEach((c, i) => {
        const P = Array.from({ length: 34 }, (_, k) => {
            const a = (k / 33) * 5.9 - 2.9,
              d = dirOf(-20 + i * 7 + Math.sin(a * 2.2 + i * 0.35) * 8, a / rad);
            return d.multiplyScalar(R0 + h(d) + 0.17);
          }),
          cv = new THREE.CatmullRomCurve3(P);
        pipes.at(new THREE.Matrix4());
        pipes.add(new THREE.TubeGeometry(cv, 260, 0.052, 14), c);
        for (let k = 0; k <= 16; k++) {
          const p = cv.getPoint(k / 16),
            t = cv.getTangent(k / 16),
            n = p.clone().normalize();
          pipes.at(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(UP, t), V(1, 1, 1)));
          pipes.add(C(0.072, 0.072, 0.03, 20), "#b9bfc6");
          pipes.at(
            new THREE.Matrix4().compose(p.clone().addScaledVector(n, -0.09), new THREE.Quaternion().setFromUnitVectors(UP, n), V(1, 1, 1)),
          );
          pipes.add(C(0.016, 0.016, 0.2, 8), "#4b525a");
        }
      });
      pipes.mesh(corps(), w.spin);
      const verrerie = [
        [45, -27, 1.45, "bleu"],
        [57, 6, 1.2, "clair"],
        [35, 37, 1.1, "ambre"],
        [67, 42, 1.55, "clair"],
        [70, -58, 1.25, "ambre"],
      ];
      for (const [a, o, s, c] of verrerie) await w.put(a, o, 0, s, (b, v) => flask(b, c, 1, "#dff1ee", v), 1);
      await w.put(
        30,
        6,
        0,
        0.88,
        (b) => {
          b.add(extrude(rounded(1.7, 1.1, 0.05), 0.06, 0.02), "#203a4a", [0, 0.85, 0]);
          b.add(C(0.05, 0.05, 0.5), "#cfd6da", [0, 0.2, 0.03]);
          b.add(C(0.28, 0.3, 0.03, 40), "#cfd6da", [0, 0.05, 0.03]);
          const q = (f, c, th) =>
            b.add(
              taper(
                Array.from({ length: 60 }, (_, i) => V(-0.7 + i * 0.0237, 0.5 + f(i / 59), 0.105)),
                [th, th],
                120,
                6,
              ),
              c,
            );
          const pk = (x, m, s) => Math.exp(-(((x - m) / s) ** 2));
          q((x) => 0.08 + 0.62 * pk(x, 0.3, 0.05) + 0.35 * pk(x, 0.62, 0.07), "#ffd166", 0.012);
          q((x) => 0.05 + 0.3 * pk(x, 0.45, 0.1) + 0.5 * pk(x, 0.8, 0.045), "#2f8fe0", 0.012);
          for (let i = 0; i < 5; i++) b.add(B(1.5, 0.004, 0.004), "#41586d", [0, 0.45 + i * 0.2, 0.085]);
        },
        0,
        0,
      );
      for (const [a, o] of [
        [15, -48],
        [23, -58],
        [15, 60],
      ])
        await w.put(
          a,
          o,
          0,
          0.92,
          (b) => {
            for (let k = 0; k < 3; k++) {
              b.add(C(0.36, 0.36, 0.22, 56), "#fffaf2", [0, 0.13 + k * 0.27, 0]);
              b.add(C(0.345, 0.345, 0.05, 56), "#b9bfc6", [0, 0.265 + k * 0.27, 0]);
              b.add(B(0.05, 0.02, 0.02), "#2f8fe0", [0.12, 0.13 + k * 0.27, 0.34]);
            }
          },
          1,
        );
      const libre = [[30, 6, 0.32], [15, -48, 0.22], [23, -58, 0.22], [15, 60, 0.22], ...verrerie.map(([a, o, s]) => [a, o, s * 0.2])],
        cristal = (b, r, n, k) => {
          for (let i = 0; i < n; i++) {
            const a = r() * 6.28,
              t = i ? 0.25 + r() * 0.4 : 0.05,
              l = k * (i ? 0.45 + r() * 0.4 : 1),
              e = l * 0.17,
              M = b.M.clone();
            b.M.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.cos(a) * t, a, Math.sin(a) * t)));
            b.add(C(e, e * 0.9, l, 6), "quartz", [0, l * 0.42, 0]);
            b.add(new THREE.ConeGeometry(e, e * 1.7, 6), "quartz", [0, l * 0.92 + e * 0.85, 0]);
            b.M.copy(M);
          }
        };
      await w.scatter(
        70,
        0.13,
        (b, d, r) => cristal(b, r, 4 + Math.floor(r() * 5), 0.16 + r() * r() * 0.55),
        (d) =>
          libre.every(([a, o, q]) => dirOf(a, o).angleTo(d) > q) && Math.abs(d.y + 0.3) > 0.24 && n3(d.x * 2 + 9, d.y * 2, d.z * 2) > 0.42,
      );
      await w.scatter(
        150,
        0.05,
        (b, d, r) => b.add(blob(5, 2), "#7d7468", [0, 0.01, 0], [0, r() * 6, 0], 0.02 + r() * r() * 0.08),
        (d) => libre.every(([a, o, q]) => dirOf(a, o).angleTo(d) > q),
      );
      await w.done();
    },
    // 4. Chaîne CI/CD : un port. Les conteneurs passent trois contrôles avant de partir
    async () => {
      const c0 = dirOf(38, 6),
        cote = (d) => 0.98 + (n3(d.x * 2.2, d.y * 2.2, d.z * 2.2, 4) - 0.5) * 0.75 - c0.angleTo(d),
        ile = dirOf(-34, 62),
        h = (d) => {
          const k = Math.max(smooth(cote(d) / 0.07), smooth((0.42 + (n3(d.x * 4, d.y * 4, d.z * 4) - 0.5) * 0.3 - ile.angleTo(d)) / 0.08));
          return -0.1 + k * (0.13 + (n3(d.x * 3, d.y * 3, d.z * 3, 4) - 0.5) * 0.16 * smooth((c0.angleTo(d) - 0.62) / 0.2));
        },
        w = await planet("cicd", h, (d, y) => {
          const n = n3(d.x * 3, d.y * 3, d.z * 3),
            a = c0.angleTo(d);
          if (y < -0.05) return mixc("#12405e", "#1f6482", n);
          if (cote(d) < 0.1 && ile.angleTo(d) > 0.6) return mixc("#b9a884", "#8e8264", n);
          return a < 0.66 + (n - 0.5) * 0.12 ? mixc("#8b8a84", "#6c6c68", n * 1.6 - 0.3) : mixc("#75824c", "#46572f", n * 1.8 - 0.4);
        });
      const cc = ["#f0563d", "#f5b83d", "#2fa58e", "#f4efe4", "#3f74d1"];
      mer(w);
      await w.put(42, -16, 0.2, 1.16, usine);
      await w.put(50, 32, -0.3, 0.98, grue);
      for (const [i, [a, o]] of [
        [17, -28],
        [14, 2],
        [18, 31],
        [66, 80],
      ].entries())
        await w.put(a, o, w.r() * 0.3 - 0.15, 0.72, (b) => {
          for (let k = 0; k < 3; k++)
            for (let j = 0; j < 2 - (k > 1); j++)
              container(b, cc[(i + k * 2 + j) % 5], [w.r() * 0.05, k * 0.45, (j - 0.5) * 0.48 + (k > 1 ? 0.24 : 0)]);
        });
      await w.scatter(
        240,
        0.062,
        (b, d, r) =>
          r() < 0.5
            ? sapin(b, r() < 0.5 ? "#2f6b62" : "#3b7f70", 0.26)
            : arbre(b, ["#3f9a72", "#4f9e62"][Math.floor(r() * 2)], 0.2, 1 + Math.floor(r() * 9), 1),
        (d) => h(d) > 0.005 && (c0.angleTo(d) > 0.72 || ile.angleTo(d) < 0.4),
      );
      // un porte-conteneurs qui fait le tour
      {
        const q = new Build(),
          g = new THREE.Group(),
          s = new THREE.Shape(),
          mer = circle(dirOf(90, 0), (90 + 11) * rad, 200);
        s.moveTo(-0.17, 0.8);
        s.lineTo(0.17, 0.8);
        s.lineTo(0.17, -0.5);
        s.quadraticCurveTo(0.15, -0.82, 0, -0.98);
        s.quadraticCurveTo(-0.15, -0.82, -0.17, -0.5);
        s.closePath();
        q.add(extrude(s, 0.09, 0.012, 10), "#a5281c", [0, -0.03, 0], [Math.PI / 2, 0, 0]);
        q.add(extrude(s, 0.13, 0.012, 10), "coque", [0, 0.11, 0], [Math.PI / 2, 0, 0]);
        q.add(B(0.3, 0.3, 0.16), "#fffaf2", [0, 0.26, 0.62]);
        q.add(B(0.38, 0.06, 0.1), "#fffaf2", [0, 0.43, 0.6]);
        q.add(B(0.31, 0.05, 0.165), "#24455c", [0, 0.36, 0.62]);
        q.add(C(0.035, 0.04, 0.16, 14), "#a5281c", [0, 0.48, 0.67]);
        for (let z = 0; z < 5; z++)
          for (let y = 0; y < 2 + ((z * 7) % 2); y++)
            for (const x of [-0.075, 0.075])
              container(
                q,
                cc[(z * 3 + y * 2 + (x > 0 ? 1 : 0)) % 5],
                [x, 0.12 + y * 0.135, 0.36 - z * 0.235],
                [0, Math.PI / 2, 0],
                0.215 * 1.02,
              );
        q.mesh(corps(), g);
        g.scale.setScalar(0.92);
        w.spin.add(g);
        w.anim.push((t) => ride(g, mer, () => -0.02, 0.7 + t * 0.0045, 0, 0.02));
      }
      const ring = new THREE.Group();
      ring.rotation.set(0.2, 0, -0.13);
      w.g.add(ring);
      const rb = new Build(),
        RR = 4.65;
      rb.add(new THREE.TorusGeometry(RR - 0.34, 0.032, 10, 160), "#b9bfc6", [0, 0, 0], [Math.PI / 2, 0, 0]);
      rb.add(new THREE.TorusGeometry(RR + 0.34, 0.032, 10, 160), "#b9bfc6", [0, 0, 0], [Math.PI / 2, 0, 0]);
      for (let i = 0; i < 110; i++) {
        const a = (i / 110) * 6.2832;
        rb.add(C(0.03, 0.03, 0.66, 8), "#41586d", [Math.cos(a) * RR, 0, Math.sin(a) * RR], [0, -a, Math.PI / 2]);
      }
      const gates = (portes0 = [2.05, 1.5, 0.95].map((a, i) => {
        const x = Math.cos(a) * RR,
          z = Math.sin(a) * RR,
          ry = -a;
        for (const s of [-1, 1])
          rb.add(B(0.07, 1.1, 0.1), "#4a4f5e", [x + Math.cos(a) * s * 0.44, 0.5, z + Math.sin(a) * s * 0.44], [0, ry, 0]);
        rb.add(B(0.96, 0.13, 0.13), "#4a4f5e", [x, 1.06, z], [0, ry, 0]);
        rb.add(B(0.6, 0.02, 0.135), "#f5b83d", [x, 1.02, z], [0, ry, 0]);
        const l = mesh(S(0.075, 20, 14), new THREE.MeshBasicMaterial({ color: "#39f0a0" }), [x, 1.2, z], null, ring);
        l.castShadow = false;
        return { a, l };
      }));
      rb.mesh(corps(), ring);
      const cb = corps();
      const boxes = Array.from({ length: 15 }, (_, i) => {
        const q = new Build();
        container(q, cc[i % 5], [0, 0.03, 0], [0, Math.PI / 2, 0], 0.8);
        const m = q.mesh(cb, ring);
        return { m, o: (i / 15) * 6.2832 };
      });
      const g0 = new THREE.Color("#2df59c").multiplyScalar(1.7),
        r0 = new THREE.Color("#ffb02e");
      w.anim.push((t) => {
        boxes.forEach((x) => {
          x.a = (x.o - t * 0.12) % 6.2832;
          x.m.position.set(Math.cos(x.a) * RR, 0, Math.sin(x.a) * RR);
          x.m.rotation.y = -x.a;
        });
        gates.forEach((g) => {
          const near = boxes.some((x) => Math.abs(((x.a - g.a + 15.708) % 6.2832) - 3.1416) < 0.11);
          g.l.material.color.copy(near ? g0 : r0);
        });
      });
      await w.done();
    },
    // 5. Le Parc du Jurassique : volcan, jungle, diplodocus, ADN
    async () => {
      const vol = dirOf(56, 34),
        lac = dirOf(-29, 4),
        h = (d) => {
          const a = vol.angleTo(d),
            v =
              a < 0.62
                ? Math.pow(1 - a / 0.62, 1.5) * 1.75 * (0.84 + n3(d.x * 5, d.y * 5, d.z * 5, 4) * 0.36) - smooth(1 - a / 0.13) * 0.62
                : 0,
            e = lac.angleTo(d) + (n3(d.x * 2.6, d.y * 2.6, d.z * 2.6, 4) - 0.5) * 0.34;
          return v - 0.12 * (1 - smooth((e - 0.27) / 0.06)) + (n3(d.x * 2, d.y * 2, d.z * 2, 4) - 0.5) * 0.3 * smooth((e - 0.34) / 0.2);
        };
      const w = await planet(
        "jurassique",
        h,
        (d, y) => {
          const a = vol.angleTo(d),
            n = n3(d.x * 4, d.y * 4, d.z * 4);
          if (y < -0.02) return "#7d7350";
          const c = mixc("#76804a", "#435229", n * 1.8 - 0.4);
          return c.lerp(mixc("#3d3836", "#6b5d54", n * 1.6 - 0.3), smooth((y + n * 0.25 - 0.4) / 0.3));
        },
        70,
      );
      mer(w);
      await w.put(17, -8, -0.15, 0.84, (b) => dino(b, "#f08a3c", "#ffe2a0"));
      await w.put(-14, 27, 2.7, 0.4, (b) => dino(b, "petit", "#ffe2a0"));
      await w.put(-9, 14, 0.5, 0.28, (b) => dino(b, "petit", "#ffe2a0"));
      await w.put(
        46,
        -52,
        0.4,
        0.92,
        (b) => helix(b, 3, 0.42, 1.9, "cuivre", "#f2b632", ["#fff4e8", "#1f7a8c", "#fff4e8", "cuivre"], 0.05),
        1,
      );
      await w.put(-6, -4, 0, 1, (b) => {
        for (let i = 0; i < 40; i++) {
          const a = i * 2.4,
            q = 0.2 + (i % 5) * 0.014;
          b.add(
            C(0.006, 0.009, 0.2, 5),
            i % 2 ? "#7a4a2c" : "#9a6a3e",
            [Math.cos(a) * q, 0.05 + (i % 4) * 0.016, Math.sin(a) * q],
            [0.4 + (i % 3) * 0.5, a + 0.4, 1.3],
          );
        }
        for (let i = 0; i < 5; i++) {
          const a = i * 1.257;
          b.add(S(0.062, 22, 16), "#fbf1dc", [Math.cos(a) * 0.095, 0.085, Math.sin(a) * 0.095], [0.5, a, 0.2], [1, 1.35, 1]);
        }
      });
      await w.scatter(
        560,
        0.056,
        (b, d, r) => {
          const q = r();
          if (q < 0.34) palm(b, 0.4 + r() * 0.24, 1 + Math.floor(r() * 9));
          else if (q < 0.92) arbre(b, ["#2f8450", "#4aa35a", "#3f8f4f"][Math.floor(r() * 3)], 0.2 + r() * 0.12, 1 + Math.floor(r() * 9), 1);
          else b.add(blob(6, 2), "#7d7468", [0, 0.02, 0], [0, r() * 6, 0], [0.11, 0.08, 0.1]);
        },
        (d) =>
          h(d) > 0.01 &&
          away([
            [56, 34, 0.5],
            [17, -8, 0.34],
            [17, -24, 0.2],
            [17, 8, 0.2],
            [46, -52, 0.2],
            [-14, 27, 0.18],
            [-9, 14, 0.14],
            [-6, -4, 0.15],
            [-27, 2, 0.4],
          ])(d),
      );
      const fum = Array.from({ length: 5 }, (_, i) => {
        const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: fumee, color: "#e4e2de", transparent: true, depthWrite: false }));
        w.spin.add(m);
        return { m, o: i / 5 };
      });
      w.anim.push((t) =>
        fum.forEach(({ m, o }) => {
          const q = (o + t * 0.045) % 1;
          m.position
            .copy(vol)
            .multiplyScalar(R0 + 1.05 + q * 1.5)
            .add(V(q * q * 0.9, 0, 0));
          m.scale.set(0.5 + q * 1.9, 0.42 + q * 1.25, 1);
          m.material.rotation = o * 6 + q;
          m.material.opacity = Math.sin(Math.min(1, q * 1.05) * Math.PI) * 0.5;
        }),
      );
      await w.done();
    },
    // 6. Prestige Auto : la voiture reste devant nous, c'est la planète qui défile sous ses roues
    async () => {
      const axis = V(0.2, 0.8, -0.57).normalize(),
        e1 = V(0, 0, 1).cross(axis).normalize(),
        e2 = axis.clone().cross(e1),
        NP = 480,
        path = (a) => {
          const l = 0.05 * Math.sin(a * 3);
          return e1
            .clone()
            .multiplyScalar(Math.cos(a))
            .addScaledVector(e2, Math.sin(a))
            .multiplyScalar(Math.cos(l))
            .addScaledVector(axis, Math.sin(l))
            .normalize();
        };
      const PT = Array.from({ length: NP }, (_, i) => path((i / NP) * Math.PI * 2)),
        dist = (d) => {
          let m = -1;
          const { x, y, z } = d;
          for (let i = 0; i < NP; i += 4) {
            const q = PT[i],
              c = q.x * x + q.y * y + q.z * z;
            if (c > m) m = c;
          }
          return Math.acos(Math.min(1, m));
        };
      const h = (d) =>
          (n3(d.x * 2.2, d.y * 2.2, d.z * 2.2, 4) - 0.42) * 0.85 * smooth((dist(d) - 0.24) / 0.34) * smooth((axis.angleTo(d) - 0.2) / 0.3),
        w = await planet(
          "auto",
          h,
          (d, y) => {
            const n = n3(d.x * 4, d.y * 4, d.z * 4),
              e = dist(d);
            return e < 0.225 + n * 0.03 ? "#b98d63" : mixc(mixc("#d1a173", "#b27a4c", n * 1.8 - 0.4), "#8f4229", y * 2.4 + (n - 0.5) * 0.4);
          },
          66,
        );
      const flat = () => 0,
        rib = (o, wd, y, c, k) => {
          const m = mesh(ribbon(PT, flat, o, wd, y, k), mono(c), null, null, w.spin);
          m.castShadow = false;
        };
      rib(0, 0.56, 0.02, "#494a58");
      rib(0, 0.017, 0.03, "#fff4dc", { dash: 12 });
      for (const q of [-1, 1]) {
        rib(q * 0.5, 0.017, 0.03, "#fff4dc");
        rib(q * 0.6, 0.05, 0.032, "#e5322d", { dash: 8 });
        rib(q * 0.6, 0.048, 0.03, "#fffaf0");
      }
      const hv = [];
      for (const [c, a, o, v, s, f, bk] of [
        ["#d3121c", 0.247, 0.3, 0, 0.29, 1, 0],
        ["#f4efe4", 0.36, 0.3, 0, 0.27, 0.45, 0],
        ["#1c6fd0", 0.62, -0.3, -0.15, 0.27, 0.45, 1],
        ["#f2b632", 0.1, -0.3, -0.15, 0.27, 0.45, 1],
        ["#1f8f63", 0.92, 0.3, 0, 0.27, 0.45, 0],
      ]) {
        const g = await voiture({ color: c, fine: f, lights: 0.3 });
        g.scale.setScalar(s);
        w.spin.add(g);
        hv.push({ g, a, o, v, s, bk });
      }
      rouge = hv[0].g;
      const VT = 0.062;
      w.roll = { axis, v: VT * Math.PI * 2 };
      w.anim.push((t) =>
        hv.forEach(({ g, a, o, v, s, bk }, n) => {
          g.visible = !(n && w.far);
          if (!g.visible) return;
          // même allure par file, avec un léger va-et-vient : personne ne rattrape personne
          const parcouru = t * (VT + v) + (n && !bk ? 0.012 * Math.sin(t * 0.25 + n) : 0);
          ride(g, PT, flat, a + parcouru, o, 0.03, !!bk);
          g.userData.roll(Math.abs((parcouru * Math.PI * 2 * R0) / s));
        }),
      );
      // tout ce qui borde la route : angle autour du circuit, écart, taille
      const by = (k, off, s, fn, sh, ry = 0) => {
        const p = path(k * Math.PI * 2),
          d = p.multiplyScalar(Math.cos(off)).addScaledVector(axis, Math.sin(off)).normalize(),
          z = axis.clone().addScaledVector(d, -axis.dot(d)).normalize().negate(),
          x = d.clone().cross(z),
          q = w.b,
          M = new THREE.Matrix4()
            .makeBasis(x, d, z)
            .setPosition(d.clone().multiplyScalar(R0 + h(d) - 0.03))
            .multiply(new THREE.Matrix4().makeRotationY(ry))
            .scale(V(s, s, s));
        q.at(M, 0.05 + w.r() * 0.7);
        fn(q);
      };
      const pompe = (b) => {
          b.add(B(2.1, 0.12, 1.1), "#fff4e4", [0, 1.15, 0]);
          b.add(B(2.14, 0.06, 1.14), "#1c6fd0", [0, 1.1, 0]);
          for (const x of [-0.7, 0.7]) {
            b.add(C(0.05, 0.05, 1.1, 12), "#fff4e4", [x, 0.55, 0]);
            b.add(B(0.26, 0.5, 0.2), "#e5322d", [x * 0.45, 0.25, 0.1]);
            b.add(B(0.18, 0.14, 0.02), "#24303c", [x * 0.45, 0.36, 0.21]);
          }
        },
        arche = (b) => {
          for (const z of [-0.78, 0.78]) {
            b.add(B(0.16, 1.15, 0.16), "#24303c", [0, 0.56, z]);
          }
          for (let i = 0; i < 16; i++)
            for (const j of [0, 1]) b.add(B(0.18, 0.13, 0.1), (i + j) % 2 ? "#fffaf0" : "#24303c", [0, 1.1 + j * 0.13, -0.75 + i * 0.1]);
        },
        gradin = (b) => {
          for (let i = 0; i < 4; i++) b.add(B(2, 0.18, 0.24), "#e9e2d4", [0, 0.09 + i * 0.18, -i * 0.24]);
          const q = rng(5),
            cc = ["#e5322d", "#1c6fd0", "#f2b632", "#2fa58e", "#fffaf0"];
          for (let i = 0; i < 4; i++)
            for (let j = 0; j < 30; j++)
              if (q() < 0.8) {
                const x = -0.95 + j * 0.0655,
                  c = cc[Math.floor(q() * 5)];
                b.add(B(0.042, 0.07, 0.03), c, [x, 0.215 + i * 0.18, 0.02 - i * 0.24]);
                b.add(S(0.018, 6, 5), "#d99a62", [x, 0.27 + i * 0.18, 0.02 - i * 0.24]);
              }
          b.add(B(2.1, 0.025, 0.95), "#fffaf0", [0, 1.35, -0.45], [0.12, 0, 0]);
          b.add(B(2.1, 0.05, 0.02), "#e5322d", [0, 1.29, 0.03]);
          for (let i = 0; i < 8; i++) b.add(B(0.02, 0.05, 0.9), "#cfd6da", [-0.98 + i * 0.28, 1.32, -0.45], [0.12, 0, 0]);
          for (const x of [-0.95, 0.95]) b.add(C(0.03, 0.03, 1.35, 8), "#fffaf0", [x, 0.66, -0.75]);
        },
        cactus = (b, k = 1) => {
          const c = "#4d9a62";
          b.add(C(0.085, 0.095, 0.62 * k, 14), c, [0, 0.31 * k, 0]);
          b.add(S(0.086, 14, 10), c, [0, 0.62 * k, 0]);
          for (const q of [-1, 1]) {
            b.add(
              taper(
                [
                  [0, 0.25 * k, 0],
                  [q * 0.2, 0.27 * k, 0],
                  [q * 0.22, (q > 0 ? 0.52 : 0.44) * k, 0],
                ],
                [0.055, 0.05, 0.05],
                12,
                10,
              ),
              c,
            );
            b.add(S(0.05, 10, 8), c, [q * 0.22, (q > 0 ? 0.52 : 0.44) * k, 0]);
          }
        },
        mesa = (b) => {
          b.add(butte(1), "#c4633f", [0, -0.05, 0], [0, 0.6, 0], [0.95, 0.95, 0.7]);
          b.add(butte(2), "#d9825a", [0.72, -0.05, 0.16], [0, 2, 0], [0.5, 0.52, 0.42]);
          b.add(blob(8, 2), "#b5573a", [-0.6, 0.02, 0.4], [0, 0, 0], [0.16, 0.12, 0.14]);
        };
      await souffle();
      by(0.24, 0.46, 1.05, garage);
      await souffle();
      by(0.42, 0.42, 0.9, pompe);
      await souffle();
      by(0.6, 0.45, 0.95, gradin);
      await souffle();
      by(0.78, 0.47, 1.25, mesa);
      await souffle();
      by(0.95, 0.44, 1.02, garage);
      await souffle();
      by(0.08, 0.5, 1.15, mesa);
      {
        const p = PT[Math.round(NP * 0.52)],
          q = PT[Math.round(NP * 0.52) + 1].clone().sub(p).normalize(),
          z = q.clone().cross(p).normalize();
        w.b.at(new THREE.Matrix4().makeBasis(q, p, z).setPosition(p.clone().multiplyScalar(R0)), 0.2);
        arche(w.b);
      }
      // les pneus et les cactus au bord, un grand totem au pôle
      for (let i = 0; i < 26; i++) {
        await souffle();
        const k = i / 26 + w.r() * 0.012;
        by(
          k,
          -0.31 - w.r() * 0.05,
          0.42 + w.r() * 0.2,
          (b) =>
            i % 3
              ? cactus(b, 0.8 + w.r() * 0.5)
              : [0, 1, 2].forEach((j) =>
                  b.add(T(0.13, 0.055, 18), j === 1 ? "#fffaf0" : "#2b2d38", [0, 0.06 + j * 0.11, 0], [Math.PI / 2, 0, 0]),
                ),
          0,
          w.r() * 3,
        );
      }
      await w.put(
        Math.asin(axis.y) / rad,
        Math.atan2(axis.x, axis.z) / rad,
        0,
        1.15,
        (b) => {
          b.add(C(0.07, 0.1, 1.9, 16), "#fffaf0", [0, 0.95, 0]);
          b.add(C(0.5, 0.5, 0.12, 44), "#d3121c", [0, 2.2, 0], [Math.PI / 2, 0, 0]);
          for (const z of [-0.07, 0.07]) {
            b.add(T(0.36, 0.05, 44), "#fffaf0", [0, 2.2, z]);
            b.add(C(0.13, 0.13, 0.03, 26), "#fffaf0", [0, 2.2, z], [Math.PI / 2, 0, 0]);
            for (let i = 0; i < 5; i++) {
              const a = (i / 5) * 6.283 + 0.3;
              b.add(B(0.05, 0.24, 0.02), "#fffaf0", [Math.sin(a) * 0.23, 2.2 + Math.cos(a) * 0.23, z], [0, 0, -a]);
            }
          }
        },
        1,
      );
      await w.scatter(
        330,
        0.06,
        (b, d, r) => {
          const q = r();
          if (q < 0.2) {
            b.at(b.M.clone().scale(V(0.6, 0.6, 0.6)), b.delay);
            cactus(b, 0.9 + r() * 0.6);
          } else if (q < 0.62) arbre(b, "#8aa544", 0.13, 1 + Math.floor(r() * 9), 1);
          else b.add(blob(5, 2), q < 0.82 ? "#c4633f" : "#d99a62", [0, 0.01, 0], [0, r() * 6, 0], 0.03 + r() * r() * 0.13);
        },
        (d) =>
          dist(d) > 0.36 &&
          axis.angleTo(d) > 0.3 &&
          [0.24, 0.42, 0.6, 0.78, 0.95, 0.08].every(
            (k) =>
              path(k * Math.PI * 2)
                .multiplyScalar(0.9)
                .addScaledVector(axis, 0.44)
                .normalize()
                .angleTo(d) > 0.42,
          ),
      );
      await w.done();
    },
    // 7. Robot de trading : une ville la nuit, dont les tours suivent les prix, et le robot qui la surveille
    async () => {
      const rob = dirOf(6, 63),
        terre = (d) =>
          n3(d.x * 1.5 + 3, d.y * 1.5, d.z * 1.5, 4) + smooth((d.y + 0.05) / 0.5) * 0.3 + smooth(1 - rob.angleTo(d) / 0.42) * 0.28,
        h = (d) => -0.09 + smooth((terre(d) - 0.5) / 0.05) * (0.11 + (n3(d.x * 3, d.y * 3, d.z * 3, 4) - 0.5) * 0.12),
        w = await planet("trading", h, (d, y) =>
          y < -0.05 ? "#0e2033" : mixc("#46503f", "#2a332c", n3(d.x * 3, d.y * 3, d.z * 3) * 1.8 - 0.4),
        );
      mer(w, [0.012, 0.06, 0.12]);
      const q = rng(12),
        heads = [],
        vit = new THREE.PlaneGeometry(0.036, 0.034),
        HP = Math.PI / 2;
      let v = 0.5;
      for (const [la, l0, st, hx, wd] of [
        [62, -84, 14, 1.02, 0.35],
        [47, -66, 10.5, 0.8, 0.35],
        [32, -54, 9.4, 0.5, 0.32],
      ])
        for (let lo = l0; lo <= -l0; lo += st) {
          const a = v,
            up = q() < 0.6;
          v = clamp(v + (up ? 1 : -1) * (0.14 + q() * 0.4), 0.2, 1.6);
          const y0 = 0.03 + Math.min(a, v) * hx * 0.16,
            H = (0.55 + Math.abs(v - a) * 1.4 + v * 0.35) * hx,
            c = up ? "hausse" : "baisse";
          const T0 = await w.put(
            la + Math.sin(lo * 0.09) * 2.2,
            lo,
            0,
            1,
            (b) => {
              b.add(extrude(rounded(wd, wd, 0.045), H, 0.012, 5), c, [0, y0, 0], [-Math.PI / 2, 0, 0]);
              b.add(C(0.02, 0.02, y0 + H + 0.36, 8), c, [0, (y0 + H + 0.36) / 2, 0]);
            },
            1,
          );
          w.lit.at(T0, w.b.delay);
          const nr = Math.floor((H - 0.08) / 0.072);
          for (let y = 0; y < nr; y++)
            for (const f of [0, 1, 2])
              for (let k = 0; k < 5; k++)
                if (q() < 0.26) {
                  const u = (k - 2) * wd * 0.185,
                    d = wd / 2 + 0.013;
                  w.lit.add(vit, "#fff", f ? [f > 1 ? d : -d, y0 + 0.08 + y * 0.072, u] : [u, y0 + 0.08 + y * 0.072, d], [
                    0,
                    f ? (f > 1 ? HP : -HP) : 0,
                    0,
                  ]);
                }
          if (la === 62) heads.push(V(0, y0 + H + 0.5, 0).applyMatrix4(T0));
        }
      // la tendance, en néon doux au-dessus de la ville
      {
        const cv = new THREE.CatmullRomCurve3(heads),
          m = mesh(
            new THREE.TubeGeometry(cv, 150, 0.014, 8),
            new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd27a").multiplyScalar(1.15) }),
            null,
            null,
            w.spin,
          );
        m.castShadow = false;
        const k = mesh(
          S(0.06, 20, 14),
          new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff3d0").multiplyScalar(1.2) }),
          null,
          null,
          w.spin,
        );
        k.castShadow = false;
        w.anim.push((t) => k.position.copy(cv.getPointAt((t * 0.06) % 1)));
      }
      // le robot, assis au bord d'un cratère
      {
        const g = new THREE.Group(),
          g1 = new THREE.Group(),
          g2 = new THREE.Group(),
          g3 = new THREE.Group(),
          q0 = new Build(),
          q1 = new Build(),
          q2 = new Build(),
          q3 = new Build(),
          cm = corps(),
          bl = "#fffaf2",
          gr = "#4a4f5e";
        g.applyMatrix4(mat4(rob, R0 + Math.max(0, h(rob)) - 0.02, -0.5, 1.05));
        w.spin.add(g);
        g.add(g1);
        g1.add(g2);
        g1.position.y = 0.34;
        g2.add(g3);
        g3.position.y = 0.95;
        q0.add(C(0.44, 0.5, 0.1, 44), gr, [0, 0.05, 0]);
        q0.add(C(0.27, 0.32, 0.16, 40), bl, [0, 0.17, 0]);
        q0.add(T(0.36, 0.012, 48), "lum", [0, 0.106, 0], [Math.PI / 2, 0, 0]);
        q0.mesh(cm, g);
        q1.add(C(0.24, 0.24, 0.08, 40), gr, [0, -0.06, 0]);
        for (const z of [-0.13, 0.13]) q1.add(extrude(rounded(0.3, 0.42, 0.12), 0.06, 0.012, 10), bl, [0, 0.08, z - 0.03]);
        q1.add(C(0.13, 0.13, 0.36, 32), gr, [0, 0.14, 0], [Math.PI / 2, 0, 0]);
        q1.mesh(cm, g1);
        g2.position.y = 0.14;
        q2.add(extrude(rounded(0.21, 1.12, 0.1), 0.15, 0.02, 10), bl, [0, 0.47, -0.075]);
        q2.add(B(0.05, 0.62, 0.006), "#f2b632", [0, 0.47, 0.098]);
        q2.add(C(0.115, 0.115, 0.27, 32), gr, [0, 0.95, 0], [Math.PI / 2, 0, 0]);
        q2.mesh(cm, g2);
        q3.add(
          taper(
            [
              [0, 0, 0],
              [0, 0.45, 0],
              [0, 0.9, 0],
            ],
            [0.095, 0.075, 0.055],
            18,
            22,
          ),
          bl,
        );
        q3.add(C(0.075, 0.075, 0.07, 26), gr, [0, 0.92, 0]);
        q3.add(B(0.24, 0.045, 0.1), gr, [0, 0.985, 0]);
        for (const x of [-0.1, 0.1]) q3.add(B(0.022, 0.2, 0.08), "#b9bfc6", [x, 1.09, 0]);
        q3.add(extrude(rounded(0.17, 0.17, 0.02), 0.42, 0.008, 4), "hausse", [0, 1.02, 0], [-Math.PI / 2, 0, 0]);
        q3.add(C(0.009, 0.009, 0.72, 6), "hausse", [0, 1.23, 0]);
        q3.mesh(cm, g3);
        w.anim.push((t) => {
          const a = Math.sin(t * 0.45),
            c = Math.sin(t * 0.45 + 1.2);
          g1.rotation.y = a * 0.3;
          g2.rotation.z = 0.5 + c * 0.14;
          g3.rotation.z = 1.15 + c * 0.2;
        });
      }
      // les villes, vues de haut : des grappes de lumières le long des côtes
      await w.scatter(
        620,
        0.022,
        (b, d, r) => {
          const k = 0.04 + r() * 0.07;
          b.add(B(0.045, k, 0.045), "#2b3c4e", [0, k / 2, 0], [0, r() * 3, 0]);
          b.add(S(0.017, 8, 6), "lum", [0.02, k + 0.006, 0.02]);
        },
        (d) => d.y < 0.42 && h(d) > 0 && n3(d.x * 5 + 2, d.y * 5, d.z * 5) > 0.5 && rob.angleTo(d) > 0.24,
      );
      await w.scatter(
        150,
        0.06,
        (b, d, r) => sapin(b, "#2f6b52", 0.16 + r() * 0.08),
        (d) => d.y < 0.4 && h(d) > 0 && n3(d.x * 5 + 2, d.y * 5, d.z * 5) < 0.45 && rob.angleTo(d) > 0.24,
      );
      await w.done();
    },
  ];

  // Placement et couleurs de ciel
  // le ciel d'une journée : [zénith, horizon, soleil, force, direction, reflets, rasante]
  const JOUR = {
    terre: ["#7fa9c8", "#f2e8dc", "#ffe8cd", 3.5, [-9, 9, 10], 0.95, 1.2],
    portail: ["#6f9ec3", "#e6ecec", "#fff0da", 3.5, [-9, 11, 10], 1, 1.2],
    echecs: ["#86a3ba", "#e9eae6", "#fff5e8", 3.2, [-8, 11, 10], 1, 1.1],
    data: ["#6398bf", "#e0eaec", "#fffaf0", 3.3, [-7, 12, 10], 0.95, 1.2],
    cicd: ["#74a1b7", "#e8ece6", "#fff3df", 3.5, [-9, 10, 10], 1, 1.2],
    jurassique: ["#7ea3ae", "#ece9da", "#fff0d2", 3.8, [-8, 10, 11], 1.05, 1.3],
    auto: ["#86a0b6", "#f4dcbc", "#ffdcae", 3.8, [-11, 8, 9], 0.95, 1.4],
    trading: ["#12233c", "#566f92", "#c3d5f5", 2.1, [-8, 10, 10], 0.55, 1.4],
    fin: ["#8fa6bd", "#f5dfca", "#ffe0bf", 3.4, [-10, 8, 10], 0.95, 1.3],
  };
  worlds.forEach((w) => {
    w.g.position.copy(w.pos);
    w.g.scale.setScalar(w.size);
  });
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(180, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() } },
      vertexShader: "varying vec4 s;void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);s=gl_Position;}",
      fragmentShader:
        "uniform vec3 a,b;varying vec4 s;void main(){vec2 q=s.xy/s.w;float g=smoothstep(-.95,1.35,q.y-q.x*.1);gl_FragColor=vec4(mix(b,a,pow(g,.92)),1.);}",
    }),
  );
  sky.frustumCulled = false;
  scene.add(sky);
  const sun = new THREE.DirectionalLight("#ffffff", 3.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 3;
  sun.shadow.normalBias = 0.035;
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 40 });
  const hemi = new THREE.HemisphereLight("#dfeaf5", "#8d8570", 0.35);
  scene.add(sun, sun.target, hemi);
  const rimL = new THREE.DirectionalLight("#dbe6ff", 1.2);
  scene.add(rimL, rimL.target);
  let lastC;
  // Les nuages : un banc bas derrière et devant chaque monde, et ceux qu'on traverse pour rejoindre le suivant
  {
    const r = rng(77),
      sens = () => (r() < 0.5 ? -1 : 1),
      clair = { trading: "#51678a", auto: "#fff1de" },
      ombre = {
        terre: "#b9bfc8",
        portail: "#a9b8c6",
        echecs: "#a7b0b6",
        data: "#a6bac9",
        cicd: "#aabac0",
        jurassique: "#b0baae",
        auto: "#c4b5a6",
        trading: "#1b2a42",
      };
    worlds.forEach((w, i) => {
      const { x, y, z } = w.pos,
        L = [];
      for (const [a, b, c, s, o] of [
        [-13, -4.6, -11, 5.6, 0.95],
        [-4.5, -5.2, -9, 5, 1],
        [6, -5.1, -10, 5.4, 1],
        [14.5, -4.6, -12, 6, 0.95],
        [-9, 5, -24, 3.2, 0.5],
        [15, 4, -22, 3.4, 0.55],
        [-9.5, -4.7, 3.6, 3.3, 1],
        [-2.6, -4.9, 4.4, 2.8, 1],
        [9.6, -4.6, 3.4, 3.2, 1],
      ])
        L.push([
          x + a + (r() - 0.5) * 5,
          y + b + (r() - 0.5) * (b > 0 ? 3 : 0.7),
          z + c,
          s * (0.75 + r() * 0.45),
          Math.floor(r() * 4),
          sens(),
          o,
        ]);
      if (i < worlds.length - 1)
        for (let k = 0; k < 4; k++) L.push([x - 8 + k * 6 + r() * 2, y - 9 - r() * 3, z - 7 + (k % 3) * 4, 5 + r() * 1.6, k, sens(), 1]);
      const m = nuages(TN, L, clair[w.id] || "#fffdf8", ombre[w.id]);
      scene.add(m);
      w.clouds = m;
      w.sway = r() * 6;
    });
    const L = worlds[worlds.length - 1].pos,
      Q = [];
    for (let k = 0; k < 9; k++)
      Q.push([L.x - 22 + k * 5.4 + r() * 2, L.y - 9.6 - r(), L.z - 9 + (k % 3) * 7, 7 + r() * 2, k % 4, sens(), 1]);
    for (const [a, b, c, s, k] of [
      [-14, 7.5, -26, 6, 3],
      [17, 7, -28, 7, 0],
    ])
      Q.push([L.x + a, L.y + b, L.z + c, s, k, 1, 0.6]);
    lastC = nuages(TN, Q, "#fffaf2", "#c3b9b4");
    scene.add(lastC);
  }
  const N = worlds.length,
    H = [...worlds.map((w) => w.id), "fin"].map((k) => {
      const [a, b, c, f, p, e, r] = JOUR[k];
      return { a: new THREE.Color(a), b: new THREE.Color(b), c: new THREE.Color(c), f, p: V(...p), e, r };
    });
  // p → étape : on s'arrête sur chaque planète, on file entre deux
  const stop = (p) => {
    const x = clamp(p) * N,
      i = Math.min(N - 1, Math.floor(x)),
      f = x - i;
    return i + smooth((f - 0.03) / 0.94);
  };
  // Légendes, comme sur une maquette d'architecte : point d'attache, texte, décalage de l'étiquette (en hauteurs d'écran)
  const sur = (i, la, lo, up) => ({ o: worlds[i].spin, v: dirOf(la, lo).multiplyScalar(R0 + worlds[i].height(dirOf(la, lo)) + up) }),
    LEG = [
      () => [[sur(0, 47.9, 1.9, 0.66), "Orléans, où j’étudie", 0.07, -0.09]],
      () => [
        [sur(1, 33, -3, 1.5), "L’hôpital de Gien,\noù j’ai fait mon stage", -0.05, -0.07],
        [sur(1, -16.5, 0, 0.75), "Les mots de passe,\nchiffrés", 0.13, 0.13],
        [sur(1, 31, -41.5, 1.0), "Les serveurs de l’hôpital", -0.06, -0.06],
      ],
      () => [
        [{ o: worlds[2].spin, v: pts0[0].clone().multiplyScalar(R0 + 1.5) }, "Un joueur", -0.08, -0.03],
        [{ o: pts0.pli, v: V(0, 0, 0) }, "Chaque coup voyage chiffré", 0, -0.085],
        [{ o: worlds[2].spin, v: pts0[1].clone().multiplyScalar(R0 + 1.5) }, "Son adversaire,\nen ligne", 0.13, 0.02],
      ],
      () => [
        [sur(3, 46, -26, 1.2), "Les mesures du laboratoire", -0.06, -0.07],
        [sur(3, 30, 6, 1.3), "Les courbes obtenues", 0.16, -0.05],
        [sur(3, 14, -50, 0.5), "La base de données", -0.06, 0.06],
      ],
      () => [
        ...portes0.map(({ l: o }, k) => [
          { o, v: V(0, 0, 0) },
          ["1. Tests", "2. Sécurité", "3. Mise en ligne"][k],
          [-0.05, 0.02, 0.05][k],
          [-0.06, -0.07, -0.07][k],
          true,
        ]),
        [sur(4, 12, 6, 1.0), "Un conteneur,\nune version du code", 0.24, -0.02],
      ],
      () => [
        [sur(5, 24, -6, 1.05), "Les dinosaures étudiés", 0, -0.2],
        [sur(5, 46, -52, 1.3), "L’analyse d’ADN", -0.05, 0.02],
        [sur(5, -6, -4, 0.1), "Des œufs, trouvés en fouille", -0.09, 0.07],
      ],
      () => [[{ o: rouge, v: V(0, 1.1, 0) }, "Les voitures du catalogue", 0.1, 0.16]],
      () => [
        [sur(7, 47, 12, 1.2), "Tour verte, le prix monte.\nTour rouge, il baisse.", 0.17, -0.1],
        [sur(7, 6, 63, 0.9), "Le robot,\nqui suit ces prix", 0.02, 0.13],
      ],
      () => [],
    ],
    vues = [];
  // écran en hauteur : distance et décalage pour que le monde tienne dans la place libre au-dessus du texte
  const HAUTS = [...worlds.map((w, i) => (i ? 4.75 : 3.6)), 4.9],
    BAS = [...worlds.map(() => 3.3), 6.2];
  let lance = false; // une première image a été dessinée
  const camFilm = new THREE.PerspectiveCamera(),
    recul = (aspect, base) => (aspect >= base ? 1 : Math.min(base / aspect, 2.5));
  function cadrer(v, cam, x, mini) {
    const i = Math.min(N - 1, Math.floor(x)),
      k = x - i,
      Z = v.zones,
      z = (n) => lerp(Z[i][n], Z[i + 1][n], k),
      h = lerp(HAUTS[i], HAUTS[i + 1], k),
      total = h + lerp(BAS[i], BAS[i + 1], k),
      haut = 2 * Math.tan((cam.fov * rad) / 2);
    const libre = Math.max(0.2, z(1) - z(0)),
      d = Math.max(mini, total / (libre * haut)),
      vide = (libre * d * haut - total) / 2;
    return { d, up: (z(0) + (vide + h) / (d * haut) - 0.5) * d * haut };
  }
  const HAND = { x: 0, y: 0 },
    dirS = V(0, 0, 0),
    _rq = new THREE.Quaternion(),
    eye = V(0, 0, 0),
    look = V(0, 0, 0),
    all = V(0, 0, 0);
  // place la caméra devant l'étape x, pour une vue donnée : la fenêtre du visiteur ou le cadre du film
  function viser(v, cam, x, i, f, end) {
    cam.fov = 27;
    const D = lerp(lerp(18.6, 22, Math.sin(f * Math.PI) * (i < N - 1 ? 1 : 0)), 33, i === N - 1 ? end : 0),
      d0 =
        D *
        (v.portrait
          ? lerp(1.66, 1.8, i === N - 1 ? end : 0) + 0.2 * clamp(1 - Math.abs(x - 4))
          : recul(v.aspect, 1.5 + 0.24 * clamp(1 - Math.abs(x - 4))));
    const cadre = v.portrait && v.zones ? cadrer(v, cam, Math.min(x, N), d0) : null,
      d = cadre ? cadre.d : d0;
    const el = lerp(0.1, v.portrait ? 0.8 : 0.68, i === N - 1 ? end : 0);
    eye.set(0, Math.sin(el) * d, Math.cos(el) * d).add(look);
    cam.position.copy(eye);
    const off = v.portrait ? 0 : D * 0.155,
      up = cadre
        ? // la caméra regarde de plus haut à la fin : le décalage est corrigé selon cet angle
          (cadre.up * d) / (Math.cos(el) * d + cadre.up * Math.sin(el))
        : v.portrait
          ? -d * (i === N - 1 ? lerp(0.04, 0.115, end) : 0.04 + 0.04 * clamp(1 - x))
          : D * lerp(0.03, 0.082, clamp(x)) * (1 - (i === N - 1 ? end : 0));
    cam.lookAt(look.x, look.y + up, look.z);
    cam.translateX(-off * (1 + (v.aspect < 1.6 ? 0.3 : 0.0) * (i === N - 1 ? end : 0)));
  }
  return {
    scene,
    worlds,
    stops: [...worlds.map((w, i) => i / N), 0.97, 1],
    look: {
      exposure: 1.0,
      fov: 27,
      ao: 0.32,
      aoPower: 1.4,
      aoTint: "#1c222a",
      bloom: 0.12,
      radius: 0.5,
      threshold: 1.1,
      vignette: 0.08,
      grain: 0.014,
      near: 1,
      far: 420,
    },
    legendes: (i) => (vues[i] ||= LEG[i]()),
    // les matières les plus lourdes, à traduire dès le départ
    matieres() {
      const forme = (m) => new Build().add(new THREE.BoxGeometry(), "#fff").mesh(m),
        sol = new THREE.IcosahedronGeometry(1, 0);
      sol.setAttribute("color", sol.attributes.normal);
      return [
        forme(decor()),
        forme(corps()),
        new THREE.Mesh(sol, corps({ sol: { k: SOLS.terre[0] }, brume: { c: SOLS.terre[1], k: 0.5 } })),
        habiller(new THREE.MeshStandardMaterial(), { fixe: [0, 0, 0, 0, 0, 0, 0], brume: { c: "#fff", k: 0.5 } }),
        mono("#fff"),
        voileMat(voileTerre),
      ];
    },
    async batir(i) {
      await CHANTIERS[i]();
      worlds[i].pret = true;
    },
    visible: (i, q, cam) => {
      const c = worlds[i].g.position,
        n = q.clone().sub(c).normalize(),
        e = cam.position.clone().sub(q).normalize();
      return n.dot(e) > (q.distanceTo(c) > 3.9 * worlds[i].g.scale.x ? -0.6 : -0.15);
    },
    // le globe à l'écran : centre et rayon en pixels
    disque(i, cam, L, H) {
      const c = worlds[i].g.position,
        d = cam.position.distanceTo(c),
        q = c.clone().project(cam);
      return {
        x: (q.x * 0.5 + 0.5) * L,
        y: (0.5 - q.y * 0.5) * H,
        r: ((3.15 * worlds[i].g.scale.x) / (d * Math.tan((cam.fov * rad) / 2))) * (H / 2),
      };
    },
    // à la fin : quelle planète est sous la souris ?
    // marge : rayon minimal de la zone sensible, en part de la hauteur d'écran (pour le doigt)
    pick(nx, ny, cam, marge = 0) {
      const rc = new THREE.Raycaster();
      rc.setFromCamera(new THREE.Vector2(nx, ny), cam);
      let best = null,
        bd = Infinity;
      worlds.forEach((w, j) => {
        const c = w.g.position,
          loin = c.distanceTo(rc.ray.origin),
          ecart = rc.ray.distanceToPoint(c),
          r = 3.5 * w.g.scale.x;
        // touché en plein : le plus proche de nous ; touché à côté : le moins loin du doigt
        const note = ecart < r ? loin : ecart < marge * 2 * loin * Math.tan((cam.fov * rad) / 2) ? 1e4 + ecart - r : Infinity;
        if (note < bd) {
          bd = note;
          best = j;
        }
      });
      return best;
    },
    update(t, dt, p, m, st) {
      const x = stop(p),
        i = Math.min(N - 1, Math.floor(x)),
        f = Math.min(x, N) - i,
        end = smooth((x - (N - 1)) / 1),
        k = smooth(f);
      const wa = worlds[i],
        wb = worlds[i + 1];
      const su = sky.material.uniforms,
        h0 = H[i],
        h1 = H[i + 1];
      su.a.value.lerpColors(h0.a, h1.a, k);
      su.b.value.lerpColors(h0.b, h1.b, k);
      sun.color.lerpColors(h0.c, h1.c, k);
      sun.intensity = lerp(h0.f, h1.f, k);
      scene.environmentIntensity = lerp(h0.e, h1.e, k);
      hemi.intensity = 0.35 * scene.environmentIntensity;
      rimL.intensity = lerp(h0.r, h1.r, k);
      dirS.lerpVectors(h0.p, h1.p, k);
      // à la fin, tous les mondes se rangent autour de la Terre ; ceux qui viennent d'être bâtis y grandissent
      worlds.forEach((w, j) => {
        if (w.pret && !st.essai) w.ne ??= lance && dt ? t : -9;
        const near = Math.abs(j - x),
          fin = i === N - 1 ? end : 0;
        if (fin > 0) {
          const a = (j / (N - 1)) * 6.283 + 0.65 + t * 0.02,
            rr = j ? (st.portrait ? 5.3 : 7.5) : 0,
            home = V(Math.cos(a) * rr, 0, Math.sin(a) * rr).add(all.copy(worlds[N - 1].pos));
          w.g.position.copy(w.pos).lerp(home, w === worlds[N - 1] ? fin : 1);
          w.g.scale.setScalar(
            lerp(
              w === worlds[N - 1] ? w.size : 0.001,
              j ? (st.portrait ? 0.27 : 0.32) : st.portrait ? 0.72 : 0.98,
              smooth(fin * 1.3 - (j / N) * 0.3),
            ) * Math.max(0.001, smooth((t - w.ne) / 0.9 || 0)),
          );
          w.g.visible = w.pret;
          w.far = true;
        } else {
          w.g.position.copy(w.pos);
          w.g.scale.setScalar(w.size);
          w.g.visible = w.pret && near < 0.999;
          w.far = false;
        }
        if (!w.g.visible) return;
        if (w.sansOmbre !== (w.far && j > 0)) {
          w.sansOmbre = w.far && j > 0;
          w.om ||= (() => {
            const l = [];
            w.g.traverse((o) => o.isMesh && o.castShadow && l.push(o));
            return l;
          })();
          w.om.forEach((o) => (o.castShadow = !w.sansOmbre));
        }
        const grow = fin > 0 ? 1 : clamp(1.75 - near * 2.3);
        w.mats.forEach((q) => (q.userData.grow.value = grow));
        w.anim.forEach((q) => q(t));
        const hand = st.hand || HAND,
          on = near < 0.5 && !fin ? 1 : 0;
        w.spin.rotation.set(
          w.tilt + (fin ? 0 : m.y * 0.1) + on * hand.y,
          w.front * rad +
            (fin ? 0 : j ? Math.sin(t * 0.16 + j) * (w.roll ? 0.05 : 0.2) : Math.sin(t * 0.22) * 0.3) +
            // l'entrée : la Terre arrive en tournant et ralentit
            (st.elan && !j && !fin ? -2.6 * Math.exp((2 - t) / 1.35) : 0) +
            // à la fin, la Terre garde la France face au visiteur
            (fin && !j ? 0 : (x - j) * 1.5) +
            m.x * (w.roll ? 0.1 : 0.22) +
            on * hand.x +
            (fin ? (j ? t * 0.1 : Math.sin(t * 0.22) * 0.3) : 0),
          0,
        );
        if (w.roll) w.spin.quaternion.multiply(_rq.setFromAxisAngle(w.roll.axis, -w.roll.v * t));
      });
      lance ||= !st.essai;
      worlds.forEach((w, j) => {
        w.clouds.visible = Math.abs(j - x) < 0.98 && !(j === N - 1 && end > 0.55);
        w.clouds.material.uniforms.d.value = t * 0.13 + w.sway;
      });
      lastC.visible = i === N - 1 && end > 0.35;
      lastC.position.y = -(1 - end) * 9;
      // la nuit, le lissage abîmerait les petites fenêtres allumées
      st.halo(smooth((x - 6.3) / 0.5) * smooth((7.8 - x) / 0.5));
      look.copy(wa.pos);
      if (wb) look.lerp(wb.pos, k);
      viser(st, st.camera, x, i, f, end);
      // tant que le film est devant, la caméra est exactement la sienne ; ensuite elle glisse vers sa place
      const film = st.film;
      if (film) {
        viser(film, camFilm, x, i, f, end);
        st.camera.position.lerp(camFilm.position, film.part);
        st.camera.quaternion.slerp(camFilm.quaternion, film.part);
      }
      sky.position.copy(st.camera.position);
      sun.target.position.copy(look);
      sun.position.copy(look).add(dirS);
      const sz = lerp(5.4, 11, i === N - 1 ? end : 0);
      if (sun.shadow.camera.right !== sz) {
        Object.assign(sun.shadow.camera, { left: -sz, right: sz, top: sz, bottom: -sz });
        sun.shadow.camera.updateProjectionMatrix();
      }
      rimL.target.position.copy(look);
      rimL.position.copy(look).add(V(9, 2, -8));
    },
  };
}
