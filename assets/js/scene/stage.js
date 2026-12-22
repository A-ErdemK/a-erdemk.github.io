// Socle commun aux scènes : rendu, ombres de contact, profondeur de champ, outils de géométrie.
import * as THREE from "../../vendor/three/three.module.min.js";
import { UnrealBloomPass } from "../../vendor/three/postprocessing/UnrealBloomPass.js";
import { FullScreenQuad } from "../../vendor/three/postprocessing/Pass.js";
import { mergeVertices } from "../../vendor/three/utils/BufferGeometryUtils.js";
export { mergeVertices };

export { THREE };
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (t) => {
  t = clamp(t);
  return t * t * (3 - 2 * t);
};
export const span = (p, a, b) => smooth((p - a) / (b - a));
export const lerp = (a, b, k) => a + (b - a) * k;
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// Une image de travail, dans la page comme dans un fil séparé
export function toile(w, h) {
  if (typeof document === "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}
export async function lireImage(url, options) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Image absente : ${url}`);
  return createImageBitmap(await r.blob(), options);
}
export async function texture(url) {
  const t = new THREE.Texture(await lireImage(url, { imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" }));
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}

export function canvasTex(w, h, draw, { srgb = true, repeat } = {}) {
  const c = toile(w, h);
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
  }
  t.anisotropy = 8;
  return t;
}
// Grain de fonderie / peinture : sert de relief et de rugosité
export const grainTex = (size = 256, amount = 60, seed = 7, blur = 0) =>
  canvasTex(
    size,
    size,
    (g) => {
      const r = rng(seed),
        im = g.createImageData(size, size);
      for (let i = 0; i < im.data.length; i += 4) {
        const v = 128 + (r() - 0.5) * amount * 2;
        im.data[i] = im.data[i + 1] = im.data[i + 2] = v;
        im.data[i + 3] = 255;
      }
      g.putImageData(im, 0, 0);
      if (blur) {
        g.filter = `blur(${blur}px)`;
        g.drawImage(g.canvas, 0, 0);
      }
    },
    { srgb: false, repeat: [3, 3] },
  );

export const lathe = (pts, seg = 48) =>
  new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r, y)),
    seg,
  );

export function mesh(geo, mat, pos, rot, parent) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  m.castShadow = m.receiveShadow = true;
  parent?.add(m);
  return m;
}
export function rounded(w, h, r) {
  const s = new THREE.Shape(),
    x = -w / 2,
    y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
export function gearShape(teeth, r, depth, hole = 0, spokes = 0) {
  const s = new THREE.Shape(),
    n = teeth,
    a = (Math.PI * 2) / n;
  for (let i = 0; i < n; i++) {
    const t = i * a,
      p = (k, rr) => [Math.cos(t + a * k) * rr, Math.sin(t + a * k) * rr];
    if (!i) s.moveTo(...p(0, r - depth));
    else s.lineTo(...p(0, r - depth));
    s.lineTo(...p(0.22, r - depth));
    s.lineTo(...p(0.36, r));
    s.lineTo(...p(0.64, r));
    s.lineTo(...p(0.78, r - depth));
  }
  s.closePath();
  if (hole) {
    const h = new THREE.Path();
    h.absarc(0, 0, hole, 0, Math.PI * 2, true);
    s.holes.push(h);
  }
  if (spokes) {
    const ri = hole * 1.9,
      ro = r - depth * 2.6,
      half = 0.12 + 0.1 / spokes;
    for (let i = 0; i < spokes; i++) {
      const m0 = (i / spokes) * Math.PI * 2 + half,
        m1 = ((i + 1) / spokes) * Math.PI * 2 - half,
        h = new THREE.Path();
      h.absarc(0, 0, ro, m0, m1, false);
      h.absarc(0, 0, ri, m1 - 0.05, m0 + 0.05, true);
      h.closePath();
      s.holes.push(h);
    }
  }
  return s;
}
export const extrude = (shape, depth, bevel = 0.02, curveSegments = 24) =>
  new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
    curveSegments,
  });

// ---- Construction par accumulation : des milliers de petites pièces, un seul appel de dessin ----
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler(),
  _c = new THREE.Color(),
  _v = new THREE.Vector3();
const SUITE = new WeakMap(); // les formes sans index : un point après l'autre
const ordre = (geo) => {
  if (geo.index) return geo.index.array;
  let q = SUITE.get(geo);
  if (!q) SUITE.set(geo, (q = Uint32Array.from({ length: geo.attributes.position.count }, (_, i) => i)));
  return q;
};
const _nm = new THREE.Matrix3();

// Le travail long est découpé en tranches de quelques millièmes de seconde.
// Tant que rien n'est à l'écran, elles s'enchaînent. Ensuite, chacune attend son tour derrière une image : le mouvement passe d'abord.
const canal = new MessageChannel();
const attente = [];
let debut = 0,
  duree = 12,
  cale = false,
  secours = 0;
canal.port1.onmessage = () => {
  clearTimeout(secours);
  debut = performance.now();
  attente.splice(0).forEach((r) => r());
};
const suite = () => canal.port2.postMessage(0);
export const pause = () =>
  new Promise((r) => {
    attente.push(r);
    clearTimeout(secours);
    if (cale) secours = setTimeout(suite, 400);
    else suite();
  });
export const souffle = () => (performance.now() - debut < duree ? undefined : pause());
// entre deux envois à la carte graphique : elle a le temps d'afficher une image
const repit = () => (cale ? pause() : new Promise((r) => setTimeout(r, 14)));
// un premier monde est prêt : désormais, le travail attend derrière les images
export const ceder = () => {
  cale = true;
};
// une image vient d'être envoyée : le travail en attente a droit à une tranche
export function tranche(ms) {
  duree = ms;
  if (attente.length) suite();
}

// Tout est rangé serré : normales, couleurs et origines sur 16 bits, matières sur 8. Deux fois moins à envoyer.
const LOTS = [
  ["P", Float32Array, 3], // position
  ["N", Int16Array, 4], // normale
  ["C", Uint16Array, 4], // couleur
  ["A", Int16Array, 4], // origine de la pousse, et son retard
  ["X", Uint8Array, 4], // matière : rugosité, métal, relief, type
];
export const LOIN = 16; // les origines tiennent entre -16 et 16
export class Build {
  static matiere = null;
  constructor() {
    this.x = Build.matiere;
    this.n = this.cap = 0;
    this.k = this.capI = 0;
    this.M = new THREE.Matrix4();
    this.pivot = V(0, 0, 0);
    this.delay = 0;
  }
  // tout ce qui suit est posé dans ce repère, et pousse depuis son origine
  at(m, delay = 0) {
    this.M.copy(m);
    this.pivot.setFromMatrixPosition(m);
    this.delay = delay;
    return this;
  }
  grandir(n, k) {
    if (n > this.cap) {
      const c = (this.cap = Math.max(n, this.cap * 2, 6000));
      for (const [q, Type, w] of LOTS) {
        const a = new Type(c * w);
        if (this.n) a.set(this[q].subarray(0, this.n * w));
        this[q] = a;
      }
    }
    if (k > this.capI) {
      const a = new Uint32Array((this.capI = Math.max(k, this.capI * 2, 24000)));
      if (this.k) a.set(this.I.subarray(0, this.k));
      this.I = a;
    }
  }
  add(geo, color, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
    const G = geo.attributes.position.array,
      Hn = geo.attributes.normal.array,
      J = ordre(geo),
      m = G.length / 3,
      n0 = this.n,
      k0 = this.k;
    this.grandir(n0 + m, k0 + J.length);
    _m.compose(_v.set(...p), _q.setFromEuler(_e.set(...r)), Array.isArray(s) ? V(...s) : V(s, s, s)).premultiply(this.M);
    _nm.getNormalMatrix(_m);
    const q = this.x?.(color);
    if (!q) _c.set(color);
    const a = _m.elements,
      b = _nm.elements,
      { P, N, C, A, X, I, pivot: v } = this,
      seize = (c) => Math.min(65535, Math.round(c * 65535)),
      huit = (c) => Math.min(255, Math.round(c * 255)),
      cr = seize(q ? q[0] : _c.r),
      cg = seize(q ? q[1] : _c.g),
      cb = seize(q ? q[2] : _c.b),
      ax = (v.x / LOIN) * 32767,
      ay = (v.y / LOIN) * 32767,
      az = (v.z / LOIN) * 32767,
      aw = this.delay * 32767,
      [x0, x1, x2, x3] = q ? [huit(q[3]), huit(q[4]), huit(q[5] / 4), huit(q[6] / 16)] : [0, 0, 0, 0];
    for (let i = 0, d = n0; d < n0 + m; i += 3, d++) {
      const x = G[i],
        y = G[i + 1],
        z = G[i + 2],
        nx = Hn[i],
        ny = Hn[i + 1],
        nz = Hn[i + 2],
        o = d * 3,
        w = d * 4;
      P[o] = a[0] * x + a[4] * y + a[8] * z + a[12];
      P[o + 1] = a[1] * x + a[5] * y + a[9] * z + a[13];
      P[o + 2] = a[2] * x + a[6] * y + a[10] * z + a[14];
      const ux = b[0] * nx + b[3] * ny + b[6] * nz,
        uy = b[1] * nx + b[4] * ny + b[7] * nz,
        uz = b[2] * nx + b[5] * ny + b[8] * nz,
        l = 32767 / (Math.sqrt(ux * ux + uy * uy + uz * uz) || 1);
      N[w] = ux * l;
      N[w + 1] = uy * l;
      N[w + 2] = uz * l;
      C[w] = cr;
      C[w + 1] = cg;
      C[w + 2] = cb;
      C[w + 3] = 65535;
      A[w] = ax;
      A[w + 1] = ay;
      A[w + 2] = az;
      A[w + 3] = aw;
      X[w] = x0;
      X[w + 1] = x1;
      X[w + 2] = x2;
      X[w + 3] = x3;
    }
    for (let i = 0; i < J.length; i++) I[k0 + i] = J[i] + n0;
    this.n += m;
    this.k += J.length;
    return this;
  }
  mesh(mat, parent) {
    this.grandir(1, 1);
    const g = new THREE.BufferGeometry(),
      pose = (nom, q, w) => g.setAttribute(nom, new THREE.BufferAttribute(this[q].slice(0, this.n * w), w, q !== "P"));
    pose("position", "P", 3);
    pose("normal", "N", 4);
    pose("color", "C", 4);
    if (this.x) pose("aM", "X", 4);
    if (mat.userData.grow) pose("aP", "A", 4);
    g.setIndex(new THREE.BufferAttribute(this.n < 65535 ? Uint16Array.from(this.I.subarray(0, this.k)) : this.I.slice(0, this.k), 1));
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = true;
    if (mat.userData.depth) m.customDepthMaterial = mat.userData.depth;
    for (const [q] of LOTS) this[q] = null;
    this.I = null;
    this.n = this.cap = this.k = this.capI = 0;
    parent?.add(m);
    return m;
  }
}
// Matière dont les objets sortent du sol l'un après l'autre (uG de 0 à 1), avec un petit rebond
export function growMat({ std, ...params } = {}) {
  const u = { value: 1 },
    patch = (s) => {
      s.uniforms.uG = u;
      s.vertexShader =
        "uniform float uG;attribute vec4 aP;\n" +
        s.vertexShader.replace(
          "#include <begin_vertex>",
          `float gk=clamp((uG*1.35-aP.w)/.35,0.,1.);gk=1.+2.2*pow(gk-1.,3.)+1.2*pow(gk-1.,2.);vec3 transformed=mix(aP.xyz*${LOIN.toFixed(1)},position,max(gk,.0001));`,
        );
    };
  const m = new THREE[std ? "MeshStandardMaterial" : "MeshPhysicalMaterial"]({ vertexColors: true, roughness: 0.62, ...params });
  m.onBeforeCompile = patch;
  m.customProgramCacheKey = () => "grow";
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  d.onBeforeCompile = patch;
  d.customProgramCacheKey = () => "growd";
  m.userData = { grow: u, depth: d };
  return m;
}
// Tube à épaisseur variable : cou de dinosaure, branche, tuyau
export function taper(pts, radii, seg = 40, ring = 14, flat = 1) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : V(...p)))),
    F = c.computeFrenetFrames(seg),
    P = [],
    I = [];
  for (let i = 0; i <= seg; i++) {
    const k = i / seg,
      x = k * (radii.length - 1),
      a = Math.floor(x),
      R = lerp(radii[a], radii[Math.min(a + 1, radii.length - 1)], smooth(x - a)),
      o = c.getPoint(k);
    for (let j = 0; j <= ring; j++) {
      const t = (j / ring) * Math.PI * 2;
      _v.copy(o)
        .addScaledVector(F.normals[i], Math.cos(t) * R)
        .addScaledVector(F.binormals[i], Math.sin(t) * R * flat);
      P.push(_v.x, _v.y, _v.z);
      if (i && j) {
        const q = i * (ring + 1) + j,
          w = q - ring - 1;
        I.push(w - 1, q - 1, w, q - 1, q, w);
      }
    }
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g = mergeVertices(g, 1e-4);
  g.computeVertexNormals();
  return g;
}
export function noise3(seed = 1) {
  const r = rng(seed),
    G = Float32Array.from({ length: 4096 }, r),
    h = (x, y, z) => G[(x * 73 + y * 157 + z * 331) & 4095],
    s = (t) => t * t * (3 - 2 * t);
  const n = (x, y, z) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      k = Math.floor(z),
      a = s(x - i),
      b = s(y - j),
      c = s(z - k);
    return lerp(
      lerp(lerp(h(i, j, k), h(i + 1, j, k), a), lerp(h(i, j + 1, k), h(i + 1, j + 1, k), a), b),
      lerp(lerp(h(i, j, k + 1), h(i + 1, j, k + 1), a), lerp(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), a), b),
      c,
    );
  };
  return (x, y, z, o = 3) => {
    let v = 0,
      a = 0.5,
      f = 1;
    for (let i = 0; i < o; i++) {
      v += a * n(x * f + 50, y * f + 50, z * f + 50);
      f *= 2.03;
      a *= 0.5;
    }
    return v / (1 - Math.pow(0.5, o));
  };
}

// ---- Rendu ----
const VS = "varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}";
const VIEW =
  "uniform sampler2D tDepth;uniform mat4 uInv;vec3 vp(vec2 q){vec4 v=uInv*vec4(q*2.-1.,texture2D(tDepth,q).r*2.-1.,1.);return v.xyz/v.w;}";
const AO = {
  uniforms: {
    tDepth: { value: null },
    uInv: { value: new THREE.Matrix4() },
    uProj: { value: new THREE.Matrix4() },
    uPx: { value: new THREE.Vector2() },
    uR: { value: 0.5 },
    uK: { value: 1 },
  },
  vertexShader: VS,
  fragmentShader: `varying vec2 u;uniform mat4 uProj;uniform vec2 uPx;uniform float uR,uK;${VIEW}
    void main(){vec3 p=vp(u);if(texture2D(tDepth,u).r>.99999){gl_FragColor=vec4(1.,1e4,0.,1.);return;}
    vec3 r=vp(u+vec2(uPx.x,0.))-p,l=p-vp(u-vec2(uPx.x,0.)),t=vp(u+vec2(0.,uPx.y))-p,b=p-vp(u-vec2(0.,uPx.y));
    vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
    float a=mod(gl_FragCoord.x,4.)*4.+mod(gl_FragCoord.y,4.);a=fract(a*.618034+.13)*6.2832;float occ=0.;
    for(int i=0;i<10;i++){float k=(float(i)+.6)/10.,an=a+float(i)*2.39996,z=1.-k*.92,s=sqrt(1.-z*z);vec3 d=vec3(cos(an)*s,sin(an)*s,z);
      vec3 up=abs(n.z)<.9?vec3(0,0,1):vec3(1,0,0),tx=normalize(cross(up,n)),ty=cross(n,tx);vec3 q=p+(tx*d.x+ty*d.y+n*d.z)*uR*mix(.12,1.,fract(k*7.3+a));
      vec4 c=uProj*vec4(q,1.);vec2 w=c.xy/c.w*.5+.5;float z2=vp(w).z,df=z2-q.z;occ+=step(uR*.02,df)*smoothstep(1.,0.,(df-uR)/(uR*1.5));}
    gl_FragColor=vec4(pow(clamp(1.-occ/10.,0.,1.),uK),-p.z,0.,1.);}`,
};
// Mise en couleur : ombres de contact, puis passage de la lumière réelle à celle de l'écran.
// En une seule passe le jour, en deux la nuit pour glisser le halo des lumières entre les deux.
const couleur = (defines) => ({
  defines,
  uniforms: {
    tColor: { value: null },
    tAO: { value: null },
    uH: { value: new THREE.Vector2() },
    uTint: { value: new THREE.Color("#1c222a") },
    toneMappingExposure: { value: 1 },
  },
  vertexShader: VS,
  fragmentShader: `#include <tonemapping_pars_fragment>
    varying vec2 u;uniform sampler2D tColor,tAO;uniform vec2 uH;uniform vec3 uTint;
    void main(){vec3 c=texture2D(tColor,u).rgb;
    #ifdef OMBRES
      float z=texture2D(tAO,u).g,s=0.,w=0.;for(int x=-2;x<2;x++)for(int y=-2;y<2;y++){vec2 q=texture2D(tAO,u+(vec2(x,y)+.5)*uH).rg;float k=max(.001,1.-abs(q.g-z)/(z*.02+.02));s+=q.r*k;w+=k;}
      c*=mix(uTint,vec3(1.),s/w);
    #endif
    #ifdef ECRAN
      gl_FragColor=sRGBTransferOETF(vec4(TON(c),1.));
    #else
      gl_FragColor=vec4(c,1.);
    #endif
    }`,
  toneMapped: false,
});
// Dernière passe, à la définition réelle de l'écran : agrandissement net, bords lissés, détails ravivés
const Finish = {
  uniforms: {
    tDiffuse: { value: null },
    uPx: { value: new THREE.Vector2() },
    uT: { value: 0 },
    uGrain: { value: 0.012 },
    uVig: { value: 0.1 },
    uNet: { value: 0.1 },
  },
  vertexShader: VS,
  fragmentShader: `uniform sampler2D tDiffuse;uniform vec2 uPx;uniform float uT,uGrain,uVig,uNet;varying vec2 u;
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    vec3 T(vec2 q){return texture2D(tDiffuse,q).rgb;}
    // agrandissement de Catmull-Rom : plus net que celui du navigateur, identique à l'original à taille égale
    vec3 net(){vec2 p=u/uPx,c=floor(p-.5)+.5,f=p-c,a=f*(-.5+f*(1.-.5*f)),b=1.+f*f*(-2.5+1.5*f),d=f*(.5+f*(2.-1.5*f)),e=f*f*(-.5+.5*f),m=b+d,o=(c+d/m)*uPx;vec2 l=(c-1.)*uPx,r=(c+2.)*uPx;
      vec4 s=vec4(T(vec2(o.x,l.y))*m.x*a.y,m.x*a.y)+vec4(T(vec2(l.x,o.y))*a.x*m.y,a.x*m.y)+vec4(T(o)*m.x*m.y,m.x*m.y)+vec4(T(vec2(r.x,o.y))*e.x*m.y,e.x*m.y)+vec4(T(vec2(o.x,r.y))*m.x*e.y,m.x*e.y);return s.rgb/s.a;}
    void main(){vec3 L=vec3(.299,.587,.114),n=T(u+vec2(0.,uPx.y)),s=T(u-vec2(0.,uPx.y)),e=T(u+vec2(uPx.x,0.)),w=T(u-vec2(uPx.x,0.)),m=net();
      vec3 bas=min(m,min(min(n,s),min(e,w))),haut=max(m,max(max(n,s),max(e,w)));
      // les détails : plus de contraste là où il en reste, jamais de liseré
      vec3 q=-sqrt(clamp(min(bas,1.-haut)/max(haut,vec3(.001)),0.,1.))*uNet;vec3 c=clamp((m+(n+s+e+w)*q)/(1.+4.*q),0.,1.);
      // les bords francs : lissés (FXAA)
      float a=dot(T(u+vec2(-uPx.x,uPx.y)),L),b=dot(T(u+uPx),L),g=dot(T(u-uPx),L),d=dot(T(u+vec2(uPx.x,-uPx.y)),L),k=dot(m,L),lo=min(k,min(min(a,b),min(g,d))),hi=max(k,max(max(a,b),max(g,d)));
      if(hi-lo>.09){vec2 r=vec2((g+d)-(a+b),(a+g)-(b+d));r=clamp(r/(min(abs(r.x),abs(r.y))+max((a+b+g+d)*.03125,.0078125)),-8.,8.)*uPx;
        vec3 A=.5*(T(u-r*.1667)+T(u+r*.1667)),B=A*.5+.25*(T(u-r*.5)+T(u+r*.5));float l=dot(B,L);c=mix(c,l<lo||l>hi?A:B,smoothstep(.09,.22,hi-lo));}
      vec2 v=u-.5;c*=1.-uVig*smoothstep(.15,.65,dot(v,v));c+=(h(gl_FragCoord.xy+fract(uT)*91.)-.5)*uGrain;gl_FragColor=vec4(c,1.);}`,
  toneMapped: false,
};

export class Stage {
  constructor(canvas, L, H, net = 1) {
    this.canvas = canvas;
    this.L = L;
    this.H = H;
    const R = (this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: "high-performance",
      // sans vraie carte graphique, mieux vaut les images fixes qu'une 3D saccadée
      failIfMajorPerformanceCaveat: true,
    }));
    R.shadowMap.enabled = true;
    R.shadowMap.type = THREE.PCFShadowMap;
    R.info.autoReset = false;
    this.net = net; // points par pixel de la page : la définition réelle de l'écran
    this.ratio = net; // la même chose pour la 3D, qui peut être un peu plus légère
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 400);
    R.shadowMap.autoUpdate = false;
    this.n = 0;
    this.shift = 0;
    this.lift = 0;
    this.mouse = new THREE.Vector2();
    this.soft = new THREE.Vector2();
    const F = THREE.HalfFloatType,
      dt = new THREE.DepthTexture(4, 4);
    dt.type = THREE.UnsignedIntType;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: F, samples: 2, depthTexture: dt });
    this.rtA = new THREE.WebGLRenderTarget(4, 4, {
      type: F,
      format: THREE.RGFormat,
      depthBuffer: false,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    this.ao = new THREE.ShaderMaterial(AO);
    this.quad = new FullScreenQuad(this.ao);
    const plat = { depthBuffer: false },
      passe = (d) => new THREE.ShaderMaterial(couleur(d));
    this.rtH = new THREE.WebGLRenderTarget(4, 4, { ...plat, type: F });
    this.rtE = new THREE.WebGLRenderTarget(4, 4, plat);
    this.jour = passe({ OMBRES: 1, ECRAN: 1 });
    this.nuit = passe({ OMBRES: 1 });
    this.ecran = passe({ ECRAN: 1 });
    this.finish = new THREE.ShaderMaterial(Finish);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.2, 0.6, 0.9);
    // pour envoyer une forme à la carte graphique sans rien montrer
    this.mini = new THREE.WebGLRenderTarget(1, 1);
    this.vide = new THREE.Scene();
    this.rien = new THREE.BufferGeometry();
    this.envoi = new THREE.Mesh(this.rien, new THREE.MeshBasicMaterial());
    this.envoi.frustumCulled = false;
    this.vide.add(this.envoi);
    this.resize();
  }
  resize() {
    const { L: w, H: h, renderer: R } = this;
    this.portrait = w / h < 0.9;
    this.aspect = w / h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    R.setPixelRatio(this.net);
    R.setSize(w, h, false);
    this.affiner(this.ratio);
  }
  // la finesse de la 3D, sans toucher à la toile
  affiner(k) {
    this.ratio = k;
    const w = Math.round(this.L * k),
      h = Math.round(this.H * k),
      a = Math.ceil(w / 2),
      b = Math.ceil(h / 2);
    this.rt.setSize(w, h);
    this.rtH.setSize(this.bloom.enabled ? w : 1, this.bloom.enabled ? h : 1);
    this.rtE.setSize(w, h);
    this.rtA.setSize(a, b);
    this.bloom.setSize(a, b);
    this.ao.uniforms.uPx.value.set(1 / w, 1 / h);
    for (const m of [this.jour, this.nuit]) m.uniforms.uH.value.set(1 / a, 1 / b);
    this.finish.uniforms.uPx.value.set(1 / w, 1 / h);
  }
  use(world) {
    if (this.world)
      this.world.scene.traverse((o) => {
        o.geometry?.dispose?.();
        [].concat(o.material || []).forEach((m) => {
          for (const k in m) m[k]?.isTexture && m[k].dispose();
          m.dispose();
        });
      });
    this.world = world;
    const l = {
      exposure: 1,
      bloom: 0.2,
      radius: 0.6,
      threshold: 0.9,
      grain: 0.012,
      vignette: 0.1,
      fov: 32,
      ao: 0.5,
      aoPower: 1.3,
      aoTint: "#1c222a",
      tone: "neutral",
      ...world.look,
    };
    const ton = { aces: "ACESFilmicToneMapping", agx: "AgXToneMapping", neutral: "NeutralToneMapping" }[l.tone];
    for (const m of [this.jour, this.nuit, this.ecran]) {
      m.defines.TON = ton;
      m.uniforms.toneMappingExposure.value = l.exposure;
      m.uniforms.uTint.value.set(l.aoTint);
    }
    this.look = l;
    this.bloom.enabled = false;
    this.bloom.radius = l.radius;
    this.bloom.threshold = l.threshold;
    const f = this.finish.uniforms;
    f.uGrain.value = l.grain;
    f.uVig.value = l.vignette;
    this.ao.uniforms.uR.value = l.ao;
    this.ao.uniforms.uK.value = l.aoPower;
    this.camera.fov = l.fov;
    this.camera.near = l.near || 0.1;
    this.camera.far = l.far || 400;
    this.camera.updateProjectionMatrix();
  }
  // La carte graphique traduit les matières de son côté pendant que les mondes se construisent.
  // Un objet minuscule suffit : c'est la matière qui compte, pas la forme.
  async traduire(matieres) {
    const R = this.renderer,
      B = this.bloom,
      cam = this.camera,
      forme = new THREE.PlaneGeometry(1, 1),
      lot = (liste) => {
        const g = new THREE.Group();
        liste.forEach((m) => g.add(m.isMaterial ? new THREE.Mesh(forme, m) : m));
        return g;
      };
    R.debug.checkShaderErrors = false;
    R.setRenderTarget(this.rt);
    const p = [
      R.compileAsync(lot(matieres), cam, this.world.scene),
      R.compileAsync(this.world.scene, cam),
      R.compileAsync(
        lot([
          this.ao,
          this.jour,
          this.nuit,
          this.ecran,
          B.materialHighPassFilter,
          ...B.separableBlurMaterials,
          B.compositeMaterial,
          B.blendMaterial,
        ]),
        cam,
        this.vide,
      ),
    ];
    R.setRenderTarget(null);
    p.push(R.compileAsync(lot([this.finish]), cam, this.vide));
    await Promise.all(p);
  }
  // Un monde vient d'être construit : ses matières, ses formes puis un premier rendu, hors de l'écran et en plusieurs fois
  // attend que la carte graphique ait fini, sans rien bloquer
  async finir(attendre = pause) {
    const gl = this.renderer.getContext(),
      s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    for (let k = 0; k < 4000 && gl.clientWaitSync(s, 0, 0) === gl.TIMEOUT_EXPIRED; k++) await attendre();
    gl.deleteSync(s);
  }
  async chauffer(groupe, etape) {
    const R = this.renderer,
      cible = () => R.setRenderTarget(this.rt);
    cible();
    const pret = R.compileAsync(groupe, this.camera, this.world.scene);
    R.setRenderTarget(null);
    await pret;
    const formes = [];
    groupe.traverse((o) => o.isMesh && formes.push(o.geometry));
    let envoye = 0;
    for (const g of formes) {
      // moins d'un mégaoctet par image
      if (envoye > 8e5) {
        envoye = 0;
        await repit();
      }
      for (const a of [g.index, ...Object.values(g.attributes)]) envoye += a?.array.byteLength || 0;
      this.envoi.geometry = g;
      R.setRenderTarget(this.mini);
      R.render(this.vide, this.camera);
      R.setRenderTarget(null);
    }
    this.envoi.geometry = this.rien;
    await this.finir();
    const pieces = [],
      images = new Set();
    groupe.traverse((o) => {
      if (!o.isMesh) return;
      pieces.push(o);
      for (const m of [].concat(o.material)) for (const k in m) if (m[k]?.isTexture) images.add(m[k]);
    });
    for (const t of images) {
      if (!t.image) continue;
      R.initTexture(t);
      await repit();
    }
    // le premier dessin de chaque pièce est le plus cher : trois par image, une seule si elle est vernie, sur un coin de toile
    const toutes = [...pieces];
    toutes.forEach((o) => o.layers.set(5));
    const vernie = (o) => [].concat(o.material).some((m) => m.isMeshPhysicalMaterial);
    pieces.sort((a, b) => vernie(a) - vernie(b));
    while (pieces.length) {
      const lot = pieces.splice(0, vernie(pieces[Math.min(2, pieces.length - 1)]) ? 1 : 3);
      lot.forEach((o) => o.layers.set(0));
      this.essai = true;
      this.world.update(2, 0.016, etape, this.soft, this);
      this.essai = false;
      R.shadowMap.needsUpdate = true;
      this.rt.viewport.set(0, 0, 160, 90);
      cible();
      R.render(this.world.scene, this.camera);
      R.setRenderTarget(null);
      this.rt.viewport.set(0, 0, this.rt.width, this.rt.height);
      lot.forEach((o) => o.layers.set(5));
      await repit();
    }
    toutes.forEach((o) => o.layers.set(0));
    await this.finir(repit);
  }
  // le halo des lumières : la nuit seulement, il ne se voit pas en plein jour
  halo(force) {
    const oui = force > 0.01;
    if (oui !== this.bloom.enabled) {
      this.bloom.enabled = oui;
      this.rtH.setSize(oui ? this.rt.width : 1, oui ? this.rt.height : 1);
    }
    this.bloom.strength = this.look.bloom * force;
  }
  // la projection du film, recadrée comme lui dans la page, mêlée à celle de la fenêtre
  projeter({ part, aspect, cadre: [x, y, l, h] }) {
    const cam = this.camera,
      a = cam.projectionMatrix.elements,
      f = (this.camFilm ||= cam.clone());
    f.aspect = aspect;
    f.setViewOffset(l, h, -x, -y, this.L, this.H);
    f.projectionMatrix.elements.forEach((v, i) => (a[i] += (v - a[i]) * part));
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  render(t, dt, p) {
    if (this.film?.part === 1) this.soft.set(0, 0);
    else this.soft.lerp(this.mouse, 1 - Math.exp(-dt * 4));
    const R = this.renderer,
      cam = this.camera,
      W = this.L,
      H = this.H;
    R.info.reset();
    // une fiche ouverte pousse la scène sur le côté resté libre
    if (this.shift || this.lift) cam.setViewOffset(W, H, -this.shift * W, -this.lift * H, W, H);
    else if (cam.view?.enabled) cam.clearViewOffset();
    else cam.updateProjectionMatrix();
    if (this.film) this.projeter(this.film);
    this.world.update(t, dt, p, this.soft, this);
    if (this.n++ % 2 === 0) R.shadowMap.needsUpdate = true;
    R.setRenderTarget(this.rt);
    R.clear();
    R.render(this.world.scene, cam);
    const a = this.ao.uniforms;
    a.tDepth.value = this.rt.depthTexture;
    a.uInv.value.copy(cam.projectionMatrixInverse);
    a.uProj.value.copy(cam.projectionMatrix);
    this.passer(this.ao, this.rtA);
    const nuit = this.bloom.enabled,
      m = nuit ? this.nuit : this.jour;
    m.uniforms.tColor.value = this.rt.texture;
    m.uniforms.tAO.value = this.rtA.texture;
    this.passer(m, nuit ? this.rtH : this.rtE);
    if (nuit) {
      this.bloom.render(R, null, this.rtH, dt, false);
      this.ecran.uniforms.tColor.value = this.rtH.texture;
      this.passer(this.ecran, this.rtE);
    }
    this.finish.uniforms.tDiffuse.value = this.rtE.texture;
    this.finish.uniforms.uT.value = t;
    this.passer(this.finish, null);
  }
  passer(matiere, cible) {
    this.quad.material = matiere;
    this.renderer.setRenderTarget(cible);
    this.quad.render(this.renderer);
  }
}
