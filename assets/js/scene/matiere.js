// Vraies matières : chaque couleur du modèle devient de la pierre, du laiton, de la tôle ou du feuillage, avec grain et relief.
import { THREE, rng } from "./stage.js";

// bruit qui se répète, en quatre fréquences (une par canal)
let NT;
export function bruit() {
  if (NT) return NT;
  const n = 256,
    D = new Uint8Array(n * n * 4),
    T = new Float32Array(n * n);
  [
    [4, 4],
    [16, 3],
    [48, 2],
    [4, 5],
  ].forEach(([f0, oc], c) => {
    let mn = 9,
      mx = -9;
    T.fill(0);
    const r = rng(91 + c * 17);
    for (let o = 0, a = 1; o < oc; o++, a *= 0.5) {
      const f = f0 << o,
        g = Float32Array.from({ length: f * f }, r),
        I = new Uint16Array(n),
        J = new Uint16Array(n),
        W = new Float32Array(n);
      for (let x = 0; x < n; x++) {
        const u = (x / n) * f,
          i = Math.floor(u),
          t = u - i;
        I[x] = i % f;
        J[x] = (i + 1) % f;
        W[x] = t * t * (3 - 2 * t);
      }
      for (let y = 0; y < n; y++) {
        const a0 = I[y] * f,
          a1 = J[y] * f,
          q = W[y];
        for (let x = 0; x < n; x++) {
          const i = I[x],
            j = J[x],
            p = W[x],
            z = (g[a0 + i] * (1 - p) + g[a0 + j] * p) * (1 - q) + (g[a1 + i] * (1 - p) + g[a1 + j] * p) * q;
          T[y * n + x] += a * (c === 3 ? Math.abs(z * 2 - 1) : z);
        }
      }
    }
    for (let i = 0; i < n * n; i++) {
      if (T[i] < mn) mn = T[i];
      if (T[i] > mx) mx = T[i];
    }
    for (let i = 0; i < n * n; i++) D[i * 4 + c] = ((T[i] - mn) / (mx - mn)) * 255;
  });
  NT = new THREE.DataTexture(D, n, n, THREE.RGBAFormat);
  NT.wrapS = NT.wrapT = THREE.RepeatWrapping;
  NT.magFilter = THREE.LinearFilter;
  NT.minFilter = THREE.LinearMipmapLinearFilter;
  NT.generateMipmaps = true;
  NT.anisotropy = 4;
  NT.needsUpdate = true;
  NT.dispose = () => {};
  return NT;
}

// ---------- la palette : [couleur, rugosité, métal, relief, type]. Types : 0 lisse, 1 minéral, 2 marbre, 3 feuillage, 4 tôle peinte, 5 bois, 6 peau, 8 strates, 9 lumière
const lisse = (c, r = 0.35, m = 0) => [c, r, m, 0, 0],
  pierre = (c, r = 0.85, k = 1) => [c, r, 0, k, 1],
  tole = (c, r = 0.5) => [c, r, 0, 0, 4],
  feuille = (c) => [c, 0.95, 0, 1.6, 3],
  feu = (c) => [c, 0.5, 0, 0, 9];
const PLATRE = pierre("#ece5d9", 0.7, 0.25),
  VERRE = lisse("#182833", 0.09, 0.5),
  GRAPHITE = lisse("#23262b", 0.45, 0.4),
  LAITON = lisse("#cf9c4c", 0.27, 1),
  ACIER = lisse("#b7bcc2", 0.33, 1),
  ROUGE = lisse("#a5281c", 0.3),
  ECORCE = pierre("#5b4432", 0.95);
const TABLE = {
  "#fff": PLATRE,
  "#ffffff": PLATRE,
  "#fffaf0": PLATRE,
  "#f4efe4": PLATRE,
  "#fff4e8": PLATRE,
  "#fff4e4": PLATRE,
  "#fffaf2": lisse("#ece6db", 0.32),
  "#fdfaf3": pierre("#e8dfcf", 0.75, 0.3),
  "#e9e2d4": pierre("#c9c1b2", 0.85, 0.5),
  "#e9e3d6": pierre("#d8cfbf", 0.8, 0.4),
  "#f6ecd9": pierre("#d9d0c0", 0.8, 0.3),
  "#fff8ea": lisse("#e8e2d5", 0.6),
  "#fff4dc": lisse("#e9dfca", 0.6),
  "#e5322d": ROUGE,
  "#d3121c": ROUGE,
  "#e5482f": ROUGE,
  "#ef6a4c": ROUGE,
  "#e4483b": ROUGE,
  "#f0563d": tole("#a93a28"),
  "#24455c": VERRE,
  "#2a4258": VERRE,
  "#2c5168": VERRE,
  "#203a4a": VERRE,
  "#24303c": GRAPHITE,
  "#22303c": GRAPHITE,
  "#4a4f5e": pierre("#33353b", 0.85, 0.5),
  "#494a58": pierre("#323339", 0.85, 0.5),
  "#2b3c4e": GRAPHITE,
  "#41586d": lisse("#4b525a", 0.4, 0.7),
  "#2b2430": lisse("#19181b", 0.28),
  "#2a2230": lisse("#15161a", 0.5),
  "#22252e": lisse("#17181b", 0.75),
  "#2f3444": GRAPHITE,
  "#2b2d38": lisse("#1b1c20", 0.8),
  "#14181a": lisse("#0c0e10", 0.6),
  "#f2b632": LAITON,
  "#ffc94d": LAITON,
  "#f2a93b": LAITON,
  "#d8a748": LAITON,
  "#f5b83d": tole("#d09423"),
  "#e9edf0": ACIER,
  "#d9dee2": ACIER,
  "#cfd6da": ACIER,
  "#b9bfc6": ACIER,
  "#a9afb6": ACIER,
  "#5ff0b0": feu("#3dffb0"),
  "#ffcf5a": feu("#ffb43c"),
  lum: feu("#ffbf6b"),
  "#ff7a5c": feu("#ff6a45"),
  "#ffd166": feu("#ffc04d"),
  "#2f8fe0": feu("#3c9dff"),
  "#1c6fd0": lisse("#1f4f86", 0.35),
  "#2f7fb8": lisse("#1d5a94", 0.4),
  "#3f74d1": tole("#2d5688"),
  "#2fa58e": tole("#2c7466"),
  "#1f7a8c": lisse("#1d5361", 0.25),
  "#7a4fa3": lisse("#4e3566", 0.25),
  "#1f8f63": lisse("#1c5b42", 0.3),
  "#fff7e6": ["#eee6d8", 0.3, 0, 0, 2],
  "#f4ead8": ["#e9dfce", 0.34, 0, 0, 2],
  "#a63d2f": ["#6f1d17", 0.26, 0, 0, 2],
  "#4a1b1b": LAITON,
  "#dff1ee": lisse("#d7e6e4", 0.05),
  "#fbf1dc": pierre("#d9ceb6", 0.6, 0.5),
  brique: pierre("#8c4c38", 0.9, 0.9),
  ardoise: pierre("#3a3f45", 0.8, 0.5),
  cuivre: lisse("#b8683d", 0.3, 1),
  noir: lisse("#0d0f12", 0.7),
  "#7a4a2c": ECORCE,
  "#6b4129": ECORCE,
  "#9a6a3e": pierre("#6f573d", 0.95),
  "#a98b6d": pierre("#8d7a64", 0.95, 1.6),
  "#7d7468": pierre("#756f66", 0.95, 1.6),
  "#c4633f": ["#a2553a", 0.95, 0, 1.6, 8],
  "#d9825a": ["#b56e4b", 0.95, 0, 1.6, 8],
  "#b5573a": ["#964c34", 0.95, 0, 1.6, 8],
  "#d99a62": pierre("#b98a61", 0.95, 1.6),
  "#8f7fbb": pierre("#6d6878", 0.95, 1.6),
  "#f08a3c": ["#8a6f4c", 0.72, 0, 0.8, 6],
  "#ffe2a0": ["#6b5438", 0.7, 0, 0.6, 6],
  "#3f8fb0": ["#5f6b52", 0.72, 0, 0.8, 6],
  "#d6f0ea": ["#48533f", 0.7, 0, 0.6, 6],
};
const hsl = {},
  _t = new THREE.Color(),
  LU = new Map();
let LOCAL = null;
// couleurs propres à une version ou à un lieu
export const reserver = (t) => {
  LOCAL = t;
  LU.clear();
};
export function matiere(c) {
  let v = LU.get(c);
  if (v) return v;
  let m = LOCAL?.[c] || TABLE[c];
  if (!m) {
    _t.set(c).getHSL(hsl, THREE.SRGBColorSpace);
    const { h, s, l } = hsl,
      H = h * 360;
    if (l > 0.86) m = PLATRE;
    else if (l < 0.16 || (s < 0.22 && l < 0.35)) m = GRAPHITE;
    else if (s < 0.18) m = pierre("#" + _t.getHexString(), 0.85, 0.5);
    else if (H > 70 && H < 178) m = feuille("#" + _t.setHSL((H < 110 ? 78 : 96) / 360, 0.3, l * 0.56, THREE.SRGBColorSpace).getHexString());
    else m = lisse("#" + _t.setHSL(h, s * 0.68, l * 0.72, THREE.SRGBColorSpace).getHexString(), 0.45);
  }
  _t.set(m[0]);
  v = [_t.r, _t.g, _t.b, m[1], m[2], m[3], m[4]];
  LU.set(c, v);
  return v;
}

// ---------- la matière elle-même. aM = (rugosité, métal, relief, type) par sommet, ou uM pour un objet d'un seul bloc
export function habiller(m, { sol = null, fixe = null, ech = 1, brume = null } = {}) {
  const base = m.onBeforeCompile,
    key = `${m.customProgramCacheKey?.name === "" ? m.customProgramCacheKey() : ""}m${sol ? 1 : 0}${fixe ? 1 : 0}${brume ? 1 : 0}`;
  if (fixe) m.color.setRGB(fixe[0], fixe[1], fixe[2]);
  const U = {
    tB: { value: bruit() },
    uE: { value: ech },
    uM: { value: fixe ? new THREE.Vector4(fixe[3], fixe[4], fixe[5], fixe[6]) : new THREE.Vector4(0.92, 0, 1, 1) },
    uS: { value: new THREE.Vector4(...(sol?.k || [0.34, 1.7, 1, 0])) },
    uH: { value: new THREE.Color(brume?.c || "#fff") },
    uHk: { value: brume?.k ?? 0.4 },
  };
  m.userData.u = U;
  m.onBeforeCompile = (s) => {
    base?.call(m, s);
    Object.assign(s.uniforms, U);
    const fx = sol || fixe;
    s.vertexShader =
      `${fx ? "uniform vec4 uM;" : "attribute vec4 aM;"}varying vec4 vM;varying vec3 vQ,vR;\n` +
      s.vertexShader.replace("#include <uv_vertex>", `#include <uv_vertex>\nvM=${fx ? "uM" : "aM"};vQ=position;vR=normal;`);
    s.fragmentShader =
      `uniform sampler2D tB;uniform vec3 uH;uniform vec4 uS;uniform float uE,uHk;varying vec4 vM;varying vec3 vQ,vR;
      vec4 tri(float k){vec3 w=pow(abs(normalize(vR)),vec3(5.));w/=w.x+w.y+w.z;return texture2D(tB,vQ.yz*k)*w.x+texture2D(tB,vQ.zx*k+.37)*w.y+texture2D(tB,vQ.xy*k+.71)*w.z;}\n` +
      s.fragmentShader
        .replace(
          "#include <color_fragment>",
          sol
            ? `#include <color_fragment>
        vec4 n1=tri(uS.x),n2=tri(uS.y);float ty=1.,hh=0.;{float v=n1.g*.5+n2.g*.3+n2.b*.35;
        if(uS.w>.5){float st=sin(length(vQ)*uS.w+n1.r*5.);diffuseColor.rgb*=.86+.2*st;}
        diffuseColor.rgb*=.55+v*.8;diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.12,1.03,.8),n1.r*.7);hh=(n1.g*.05+n2.g*.018+n2.b*.006)*uS.z;}`
            : `#include <color_fragment>
        vec4 n2=tri(1.5*uE);float ty=vM.w,hh=0.,usure=0.;
        if(ty>8.5){}else if(ty>7.5){float st=sin(vQ.y*0.+length(vQ)*46.*uE+n2.r*6.);diffuseColor.rgb*=(.8+.24*st)*(.7+n2.g*.6);hh=(n2.g*.02+st*.012)*vM.z/uE;}
        else if(ty>5.5){float v=smoothstep(.42,.6,n2.r*.7+n2.g*.3);diffuseColor.rgb*=mix(1.18,.66,v)*(.85+n2.b*.3);hh=n2.b*.006*vM.z/uE;}
        else if(ty>4.5){float v=fract(vQ.x*3.*uE+n2.r*.9);diffuseColor.rgb*=.72+.5*smoothstep(0.,1.,abs(v-.5)*2.)*(.7+n2.b*.6);}
        else if(ty>3.5){float v=smoothstep(.6,.78,n2.r*.55+n2.b*.45);usure=v;diffuseColor.rgb*=.84+n2.g*.3;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.2,.13,.09),v*.45);}
        else if(ty>2.5){float v=n2.g*.5+n2.b*.5;diffuseColor.rgb*=.35+v*1.3;diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.5,1.25,.6),n2.r*.45);hh=(n2.g*.025+n2.b*.012)*vM.z/uE;}
        else if(ty>1.5){vec4 n3=tri(.42*uE);float v=smoothstep(.13,.0,abs(n3.a-.2-n2.g*.12));float w=smoothstep(.07,.0,abs(n3.r-.52+n2.r*.12));diffuseColor.rgb*=1.-v*.26-w*.22;}
        else if(ty>.5){float v=n2.g*.45+n2.b*.55;diffuseColor.rgb*=.76+v*.46;hh=(n2.g*.012+n2.b*.007)*vM.z/uE;}
        else{diffuseColor.rgb*=.94+n2.r*.12;}`,
        )
        .replace("#include <roughnessmap_fragment>", `float roughnessFactor=clamp(vM.x*(.8+n2.g*.4)${sol ? "" : "+usure*.3"},.04,1.);`)
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor=vM.y;")
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
        vec3 nG=normal;if(hh!=0.){vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);vec3 g=sign(dt)*(dFdx(hh)*r1+dFdy(hh)*r2);normal=normalize(abs(dt)*normal-g);}`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          sol
            ? "#include <emissivemap_fragment>"
            : "#include <emissivemap_fragment>\nif(ty>8.5){totalEmissiveRadiance+=diffuseColor.rgb*1.5;diffuseColor.rgb*=.2;}",
        )
        .replace(
          "#include <opaque_fragment>",
          `#include <opaque_fragment>${brume ? "\n{float fr=pow(1.-clamp(dot(normalize(vViewPosition),nG),0.,1.),2.4);gl_FragColor.rgb=mix(gl_FragColor.rgb,uH,fr*uHk);}" : ""}`,
        );
  };
  m.customProgramCacheKey = () => key;
  return m;
}
export const mono = (c, o = {}) =>
  habiller(new THREE.MeshStandardMaterial({ side: o.double ? THREE.DoubleSide : THREE.FrontSide }), { fixe: matiere(c), ...o });
export const corps = (o = {}) => habiller(new THREE.MeshStandardMaterial({ vertexColors: true }), o);

// ---------- nuages : quatre vrais cumulus calculés à l'avance, posés en décor
let CT;
export async function ciel(url = "../../img/nuages.webp") {
  return (CT ||= await new THREE.TextureLoader().loadAsync(new URL(url, import.meta.url).href).then((t) => {
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 4;
    t.dispose = () => {};
    return t;
  }));
}
// liste : [x, y, z, taille, modèle 0-3, sens, opacité]
export function nuages(tex, liste, clair = "#fff6ea", ombre = "#a9a4bd") {
  const g = new THREE.InstancedBufferGeometry(),
    p = new THREE.PlaneGeometry(2, 1),
    n = liste.length,
    A = new Float32Array(n * 4),
    Bb = new Float32Array(n * 3);
  g.index = p.index;
  g.setAttribute("position", p.attributes.position);
  g.setAttribute("uv", p.attributes.uv);
  [...liste]
    .sort((a, b) => a[2] - b[2])
    .forEach(([x, y, z, s, k = 0, f = 1, o = 1], i) => {
      A.set([x, y, z, s], i * 4);
      Bb.set([k, f, o], i * 3);
    });
  g.setAttribute("aP", new THREE.InstancedBufferAttribute(A, 4));
  g.setAttribute("aK", new THREE.InstancedBufferAttribute(Bb, 3));
  g.instanceCount = n;
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      t: { value: tex },
      a: { value: new THREE.Color(clair) },
      b: { value: new THREE.Color(ombre) },
      o: { value: 1 },
      d: { value: 0 },
    },
    vertexShader:
      "attribute vec4 aP;attribute vec3 aK;uniform float d;varying vec2 u;varying float q;void main(){vec2 v=uv;if(aK.y<0.)v.x=1.-v.x;u=vec2((v.x+mod(aK.x,2.))*.5,(v.y+1.-floor(aK.x*.5))*.5);q=aK.z;vec4 e=modelViewMatrix*vec4(aP.xyz+vec3(sin(d+aP.x*3.)*.07*aP.w,0.,0.),1.);e.xy+=position.xy*aP.w;gl_Position=projectionMatrix*e;}",
    fragmentShader:
      "uniform sampler2D t;uniform vec3 a,b;uniform float o;varying vec2 u;varying float q;void main(){vec4 c=texture2D(t,u);gl_FragColor=vec4(mix(b,a,smoothstep(.1,.92,c.r)),c.a*q*o);}",
  });
  const M = new THREE.Mesh(g, m);
  M.frustumCulled = false;
  M.renderOrder = 5;
  return M;
}
