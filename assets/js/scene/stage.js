// Socle commun aux scènes : rendu, ombres de contact, profondeur de champ, outils de géométrie.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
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

export function canvasTex(w, h, draw, { srgb = true, repeat } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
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

// Reflets : de grandes boîtes à lumière, comme en photo de produit
export function studioEnv(renderer, boxes, ambient = 0x101014) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(ambient);
  for (const [x, y, z, w, h, color, power] of boxes) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }),
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  }
  const g = new THREE.PMREMGenerator(renderer),
    t = g.fromScene(s, 0.02).texture;
  g.dispose();
  return t;
}

// ---- Construction par accumulation : des milliers de petites pièces, un seul appel de dessin ----
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler(),
  _c = new THREE.Color(),
  _v = new THREE.Vector3();
const PLAT = new WeakMap(); // chaque forme n'est dépliée qu'une fois
const plat = (geo) => {
  let q = PLAT.get(geo);
  if (!q) {
    const p = geo.attributes.position.array,
      n = geo.attributes.normal.array,
      ix = geo.index?.array;
    if (ix) {
      q = { p: new Float32Array(ix.length * 3), n: new Float32Array(ix.length * 3) };
      for (let i = 0; i < ix.length; i++)
        for (let k = 0; k < 3; k++) {
          q.p[i * 3 + k] = p[ix[i] * 3 + k];
          q.n[i * 3 + k] = n[ix[i] * 3 + k];
        }
    } else q = { p, n };
    PLAT.set(geo, q);
  }
  return q;
};
const _nm = new THREE.Matrix3(),
  pause = () => new Promise((r) => setTimeout(r));
export { pause };
export class Build {
  static matiere = null;
  constructor() {
    this.x = Build.matiere;
    this.n = 0;
    this.cap = 0;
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
  grandir(n) {
    if (n <= this.cap) return;
    const c = (this.cap = Math.max(n, this.cap * 2, 24000));
    for (const [k, w] of [["P", 3], ["N", 3], ["C", 3], ["A", 3], ["D", 1], ...(this.x ? [["X", 4]] : [])]) {
      const a = new Float32Array(c * w);
      if (this.n) a.set(this[k].subarray(0, this.n * w));
      this[k] = a;
    }
  }
  add(geo, color, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
    const g = plat(geo),
      m = g.p.length / 3;
    this.grandir(this.n + m);
    _m.compose(_v.set(...p), _q.setFromEuler(_e.set(...r)), Array.isArray(s) ? V(...s) : V(s, s, s)).premultiply(this.M);
    _nm.getNormalMatrix(_m);
    const q = this.x?.(color);
    if (!q) _c.set(color);
    const a = _m.elements,
      b = _nm.elements,
      { P, N, C, A, D, X, pivot: v, delay } = this,
      G = g.p,
      H = g.n,
      cr = q ? q[0] : _c.r,
      cg = q ? q[1] : _c.g,
      cb = q ? q[2] : _c.b;
    if (q)
      for (let i = this.n * 4, e = i + m * 4; i < e; i += 4) {
        X[i] = q[3];
        X[i + 1] = q[4];
        X[i + 2] = q[5];
        X[i + 3] = q[6];
      }
    for (let i = 0, o = this.n * 3, d = this.n; i < m * 3; i += 3, o += 3, d++) {
      const x = G[i],
        y = G[i + 1],
        z = G[i + 2],
        nx = H[i],
        ny = H[i + 1],
        nz = H[i + 2];
      P[o] = a[0] * x + a[4] * y + a[8] * z + a[12];
      P[o + 1] = a[1] * x + a[5] * y + a[9] * z + a[13];
      P[o + 2] = a[2] * x + a[6] * y + a[10] * z + a[14];
      const ux = b[0] * nx + b[3] * ny + b[6] * nz,
        uy = b[1] * nx + b[4] * ny + b[7] * nz,
        uz = b[2] * nx + b[5] * ny + b[8] * nz,
        l = 1 / (Math.sqrt(ux * ux + uy * uy + uz * uz) || 1);
      N[o] = ux * l;
      N[o + 1] = uy * l;
      N[o + 2] = uz * l;
      C[o] = cr;
      C[o + 1] = cg;
      C[o + 2] = cb;
      A[o] = v.x;
      A[o + 1] = v.y;
      A[o + 2] = v.z;
      D[d] = delay;
    }
    this.n += m;
    return this;
  }
  fin() {
    this.P = this.N = this.C = this.A = this.D = this.X = null;
    this.n = this.cap = 0;
  }
  // même chose, découpé en tronçons le long de z : seuls ceux qu'on voit sont dessinés
  split(mat, parent, size) {
    const bins = new Map();
    for (let i = 0; i < this.n * 3; i += 9) {
      const k = Math.floor((this.P[i + 2] + this.P[i + 5] + this.P[i + 8]) / 3 / size);
      let b = bins.get(k);
      if (!b) bins.set(k, (b = []));
      b.push(i);
    }
    const out = [];
    for (const list of bins.values()) {
      const mk = (S) => {
          const a = new Float32Array(list.length * 9);
          list.forEach((i, n) => {
            for (let q = 0; q < 9; q++) a[n * 9 + q] = S[i + q];
          });
          return new THREE.BufferAttribute(a, 3);
        },
        g = new THREE.BufferGeometry();
      g.setAttribute("position", mk(this.P));
      g.setAttribute("normal", mk(this.N));
      g.setAttribute("color", mk(this.C));
      if (this.x) {
        const a = new Float32Array(list.length * 12);
        list.forEach((i, n) => {
          for (let q = 0; q < 12; q++) a[n * 12 + q] = this.X[(i / 3) * 4 + q];
        });
        g.setAttribute("aM", new THREE.BufferAttribute(a, 4));
      }
      const m = new THREE.Mesh(g, mat);
      m.castShadow = m.receiveShadow = true;
      parent?.add(m);
      out.push(m);
    }
    this.fin();
    return out;
  }
  mesh(mat, parent) {
    const g = new THREE.BufferGeometry(),
      f = (a, n) => new THREE.BufferAttribute(a.slice(0, this.n * n), n);
    if (!this.n) this.grandir(1);
    g.setAttribute("position", f(this.P, 3));
    g.setAttribute("normal", f(this.N, 3));
    g.setAttribute("color", f(this.C, 3));
    if (this.x) g.setAttribute("aM", f(this.X, 4));
    if (mat.userData.grow) {
      g.setAttribute("aP", f(this.A, 3));
      g.setAttribute("aD", f(this.D, 1));
    }
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = true;
    if (mat.userData.depth) m.customDepthMaterial = mat.userData.depth;
    this.fin();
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
        "uniform float uG;attribute vec3 aP;attribute float aD;\n" +
        s.vertexShader.replace(
          "#include <begin_vertex>",
          "float gk=clamp((uG*1.35-aD)/.35,0.,1.);gk=1.+2.2*pow(gk-1.,3.)+1.2*pow(gk-1.,2.);vec3 transformed=mix(aP,position,max(gk,.0001));",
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
const Comp = {
  uniforms: {
    tDiffuse: { value: null },
    tColor: { value: null },
    tAO: { value: null },
    uH: { value: new THREE.Vector2() },
    uTint: { value: new THREE.Color("#1c222a") },
  },
  vertexShader: VS,
  fragmentShader: `varying vec2 u;uniform sampler2D tColor,tAO;uniform vec2 uH;uniform vec3 uTint;
    void main(){vec4 c=texture2D(tColor,u);float z=texture2D(tAO,u).g,s=0.,w=0.;for(int x=-2;x<2;x++)for(int y=-2;y<2;y++){vec2 q=texture2D(tAO,u+(vec2(x,y)+.5)*uH).rg;float k=max(.001,1.-abs(q.g-z)/(z*.02+.02));s+=q.r*k;w+=k;}
    float a=s/w;gl_FragColor=vec4(c.rgb*mix(uTint,vec3(1.),a),1.);}`,
};
const Finish = {
  uniforms: {
    tDiffuse: { value: null },
    uPx: { value: new THREE.Vector2() },
    uT: { value: 0 },
    uGrain: { value: 0.012 },
    uVig: { value: 0.1 },
    uFx: { value: 1 },
  },
  vertexShader: VS,
  fragmentShader: `uniform sampler2D tDiffuse;uniform vec2 uPx;uniform float uT,uGrain,uVig,uFx;varying vec2 u;
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    vec3 T(vec2 q){return texture2D(tDiffuse,q).rgb;}
    // lissage des bords (FXAA)
    vec3 lisse(){vec3 L=vec3(.299,.587,.114),m=T(u);float a=dot(T(u+vec2(-uPx.x,uPx.y)),L),b=dot(T(u+uPx),L),c=dot(T(u-uPx),L),d=dot(T(u+vec2(uPx.x,-uPx.y)),L),e=dot(m,L),lo=min(e,min(min(a,b),min(c,d))),hi=max(e,max(max(a,b),max(c,d)));
      if(hi-lo<.035)return m;vec2 r=vec2((c+d)-(a+b),(a+c)-(b+d));float k=max((a+b+c+d)*.03125,.0078125);r=clamp(r/(min(abs(r.x),abs(r.y))+k),-8.,8.)*uPx;
      vec3 A=.5*(T(u-r*.1667)+T(u+r*.1667)),B=A*.5+.25*(T(u-r*.5)+T(u+r*.5));float l=dot(B,L);return l<lo||l>hi?A:B;}
    void main(){vec3 c=uFx>.5?lisse():T(u);vec2 d=u-.5;c*=1.-uVig*smoothstep(.15,.65,dot(d,d));c+=(h(gl_FragCoord.xy+fract(uT)*91.)-.5)*uGrain;gl_FragColor=vec4(c,1.);}`,
};

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    const R = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" }));
    R.shadowMap.enabled = true;
    R.shadowMap.type = THREE.PCFShadowMap;
    R.info.autoReset = false;
    this.ratio = Math.min(devicePixelRatio || 1, 1.75);
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 400);
    R.shadowMap.autoUpdate = false;
    this.n = 0;
    this.shift = 0;
    this.lift = 0;
    this.mouse = new THREE.Vector2();
    this.soft = new THREE.Vector2();
    const H = THREE.HalfFloatType,
      dt = new THREE.DepthTexture(4, 4);
    dt.type = THREE.UnsignedIntType;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: H, samples: 4, depthTexture: dt });
    this.rtA = new THREE.WebGLRenderTarget(4, 4, {
      type: H,
      format: THREE.RGFormat,
      depthBuffer: false,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    this.ao = new THREE.ShaderMaterial(AO);
    this.quad = new FullScreenQuad(this.ao);
    this.composer = new EffectComposer(R, new THREE.WebGLRenderTarget(4, 4, { type: H, depthBuffer: false }));
    this.comp = new ShaderPass(Comp);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.2, 0.6, 0.9);
    this.finish = new ShaderPass(Finish);
    [this.comp, this.bloom, new OutputPass(), this.finish].forEach((p) => this.composer.addPass(p));
    addEventListener("pointermove", (e) => this.mouse.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1), {
      passive: true,
    });
    addEventListener("resize", () => this.resize());
    this.resize();
  }
  resize() {
    const w = this.canvas.clientWidth || innerWidth,
      h = this.canvas.clientHeight || innerHeight,
      k = this.ratio;
    this.portrait = w / h < 0.9;
    this.aspect = w / h;
    this.camera.aspect = w / h;
    this.renderer.setPixelRatio(k);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(k);
    this.composer.setSize(w, h);
    this.bloom.setSize(w * k * 0.5, h * k * 0.5);
    const W = Math.floor(w * k),
      Hh = Math.floor(h * k),
      a = Math.ceil(W / 2),
      b = Math.ceil(Hh / 2);
    this.rt.setSize(W, Hh);
    this.rtA.setSize(a, b);
    this.ao.uniforms.uPx.value.set(1 / W, 1 / Hh);
    this.comp.uniforms.uH.value.set(1 / a, 1 / b);
    this.finish.uniforms.uPx.value.set(1 / W, 1 / Hh);
    this.camera.updateProjectionMatrix();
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
    this.renderer.toneMapping =
      l.tone === "aces" ? THREE.ACESFilmicToneMapping : l.tone === "agx" ? THREE.AgXToneMapping : THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = l.exposure;
    this.look = l;
    this.bloom.enabled = l.bloom > 0.09;
    this.bloom.strength = l.bloom;
    this.bloom.radius = l.radius;
    this.bloom.threshold = l.threshold;
    const f = this.finish.uniforms;
    f.uGrain.value = l.grain;
    f.uVig.value = l.vignette;
    this.ao.uniforms.uR.value = l.ao;
    this.ao.uniforms.uK.value = l.aoPower;
    this.comp.uniforms.uTint.value.set(l.aoTint);
    this.camera.fov = l.fov;
    this.camera.near = l.near || 0.1;
    this.camera.far = l.far || 400;
    this.camera.updateProjectionMatrix();
  }
  // la carte graphique prépare toutes les matières en parallèle, sans figer la page
  async prepare() {
    const R = this.renderer,
      w = this.world;
    R.debug.checkShaderErrors = false;
    w.update(0, 0.016, w.stops?.[1] ?? 0, this.soft, this);
    const pl = new THREE.PlaneGeometry(1, 1),
      lot = (...M) => {
        const s = new THREE.Scene();
        M.filter(Boolean).forEach((m) => s.add(new THREE.Mesh(pl, m)));
        return s;
      },
      B = this.bloom;
    R.setRenderTarget(this.rt);
    const p = [R.compileAsync(w.scene, this.camera)];
    if (!this.pret)
      p.push(
        R.compileAsync(
          lot(
            this.ao,
            this.comp.material,
            ...(B.enabled ? [B.materialHighPassFilter, ...B.separableBlurMaterials, B.compositeMaterial, B.blendMaterial] : []),
          ),
          this.camera,
        ),
      );
    R.setRenderTarget(null);
    if (!this.pret) p.push(R.compileAsync(lot(this.finish.material), this.camera));
    this.pret = true;
    await Promise.all(p);
  }
  // premier rendu de chaque étape pendant le chargement : pas d'à-coup au défilement
  async warm() {
    this.n = 0;
    for (const p of this.world.stops || [0, 0.5, 1]) {
      this.render(0, 0.016, p);
      await pause();
    }
  }
  back(base = 1.6) {
    return this.aspect >= base ? 1 : Math.min(base / this.aspect, 2.5);
  }
  render(t, dt, p) {
    this.soft.lerp(this.mouse, 1 - Math.exp(-dt * 4));
    const R = this.renderer,
      cam = this.camera,
      W = this.canvas.clientWidth || innerWidth,
      H = this.canvas.clientHeight || innerHeight;
    R.info.reset();
    // une fiche ouverte pousse la scène sur le côté resté libre
    if (this.shift || this.lift) cam.setViewOffset(W, H, -this.shift * W, -this.lift * H, W, H);
    else if (cam.view?.enabled) cam.clearViewOffset();
    this.world.update(t, dt, p, this.soft, this);
    if (this.n++ % 2 === 0) R.shadowMap.needsUpdate = true;
    R.setRenderTarget(this.rt);
    R.clear();
    R.render(this.world.scene, cam);
    const a = this.ao.uniforms;
    a.tDepth.value = this.rt.depthTexture;
    a.uInv.value.copy(cam.projectionMatrixInverse);
    a.uProj.value.copy(cam.projectionMatrix);
    R.setRenderTarget(this.rtA);
    this.quad.render(R);
    R.setRenderTarget(null);
    this.comp.uniforms.tColor.value = this.rt.texture;
    this.comp.uniforms.tAO.value = this.rtA.texture;
    this.finish.uniforms.uT.value = t;
    this.composer.render();
  }
}
