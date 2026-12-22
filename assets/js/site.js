// La visite : neuf étapes, un geste pour passer de l'une à l'autre, et des fiches pour lire le détail.
const $ = (s, racine = document) => racine.querySelector(s);
const $$ = (s, racine = document) => [...racine.querySelectorAll(s)];
const borner = (v, a, b) => Math.min(b, Math.max(a, v));

const racine = document.documentElement;
const site = $(".site");
const canvas = $("#scene");
const affiche = $(".affiche");
const voile = $(".voile");
const nomSite = $(".nom");
const etapes = $$(".etape");
const plan = $(".plan");
const boutonsPlan = $$("[data-etape]");
const repere = $(".repere");
const fiche = $(".fiche");
const corps = $(".fiche__corps");
const suite = $(".fiche__suite");
const [avant, apres] = $$("[data-fiche]");
const bulle = $(".bulle");
const annonce = $(".annonce");

const DERNIERE = etapes.length - 1;
const NUIT = 7;
const PROJETS = etapes.map((e) => e.dataset.projet); // vide pour l'accueil et le contact
const NOMS = boutonsPlan.map((b) => b.textContent);
const HORIZONS = ["#f2e8dc", "#e6ecec", "#e6e7e4", "#e0eaec", "#e8ece6", "#ece9da", "#f4dcbc", "#566f92", "#f5dfca"];
const calme = matchMedia("(prefers-reduced-motion: reduce)").matches;
const etroit = matchMedia("(max-width: 820px)");
const debout = matchMedia("(max-aspect-ratio: 9/10)");

let but = 0; // l'étape demandée
let x = 0; // la position réelle de la caméra, entre deux étapes
let vitesse = 0;
let tire = 0; // le doigt qui tire la scène
let saut = 0;
let ouverte = null; // la fiche ouverte
let retour = null; // où remettre le clavier en fermant
let stage = null;

// ---------- adresse ----------
let ajoutee = false;
function adresse(ancre, ajouter) {
  try {
    history[ajouter ? "pushState" : "replaceState"](null, "", ancre ? `#${ancre}` : location.pathname + location.search);
    if (ajouter) ajoutee = true;
  } catch {
    // page intégrée dans un cadre : la visite marche quand même, sans adresse
  }
}
function lireAdresse() {
  const ancre = location.hash.slice(1);
  ajoutee = false;
  if (ancre && document.getElementById(ancre)?.matches(".page")) return montrer(ancre);
  cacher();
  if (ancre === "contact") aller(DERNIERE);
}

// ---------- étapes ----------
function aller(i, vite) {
  i = borner(i, 0, DERNIERE);
  if (i === but) return;
  const precedente = but;
  but = i;
  afficher(precedente);
  if (vite || calme) {
    x = i;
    vitesse = 0;
  } else if (Math.abs(i - x) > 1.6) {
    // loin : un fondu, puis l'arrivée sur la bonne étape
    const numero = ++saut;
    voile.style.setProperty("--voile", HORIZONS[i]);
    voile.classList.add("mis");
    setTimeout(() => {
      if (numero !== saut) return;
      x = but - Math.sign(i - precedente) * 0.4;
      vitesse = 0;
      requestAnimationFrame(() => requestAnimationFrame(() => voile.classList.remove("mis")));
    }, 240);
  }
}
const avancer = (sens) => aller(but + sens);

function afficher(precedente) {
  const clavier = precedente != null && etapes[precedente].contains(document.activeElement);
  etapes.forEach((e, i) => {
    e.classList.toggle("on", i === but);
    e.inert = i !== but || !!ouverte;
  });
  boutonsPlan.forEach((b, i) => (i === but ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current")));
  racine.classList.toggle("parti", but > 0);
  racine.classList.toggle("nuit", but === NUIT);
  nomSite.inert = but === 0 || !!ouverte;
  annonce.textContent = `${NOMS[but]}, étape ${but + 1} sur ${etapes.length}`;
  main.versX = main.versY = 0;
  poserAffiche();
  if (clavier) $(".b", etapes[but])?.focus({ preventScroll: true });
}

// l'image fixe d'une étape : visible pendant le chargement, ou si la 3D n'est pas disponible
function poserAffiche() {
  if (racine.classList.contains("pret")) return;
  const url = `assets/img/etapes/${but}${debout.matches ? "-t" : ""}.webp`;
  const source = affiche.previousElementSibling;
  if (affiche.currentSrc.endsWith(url)) return;
  source?.remove();
  affiche.src = url;
}

// ---------- fiches ----------
function ouvrir(ancre) {
  if (ouverte === ancre) return;
  adresse(ancre, !ouverte);
  montrer(ancre);
}
function fermer() {
  if (!ouverte) return;
  const revenir = ajoutee;
  ajoutee = false;
  cacher();
  if (revenir) history.back();
  else adresse("");
}
function montrer(ancre) {
  if (ouverte === ancre) return;
  if (!ouverte) retour = document.activeElement;
  ouverte = ancre;
  const i = PROJETS.indexOf(ancre);
  if (i > 0) aller(i, !racine.classList.contains("pret"));
  $$(".page", corps).forEach((p) => p.classList.toggle("on", p.id === ancre));
  $(".fiche__rang").textContent = i > 0 ? `Projet ${i} sur 7` : "";
  suite.hidden = i < 1;
  avant.hidden = i < 2;
  if (i > 1) avant.lastElementChild.textContent = NOMS[i - 1];
  if (i > 0) apres.lastElementChild.textContent = NOMS[i + 1];
  corps.scrollTop = 0;
  fiche.classList.add("on");
  isoler(true);
  $("h2", document.getElementById(ancre)).focus({ preventScroll: true });
  demarrerDemo(ancre);
}
function cacher() {
  if (!ouverte) return;
  ouverte = null;
  fiche.classList.remove("on");
  isoler(false);
  const cible = retour?.isConnected && retour !== document.body && !retour.closest("[inert]") ? retour : $(".b", etapes[but]);
  cible?.focus({ preventScroll: true });
}
function isoler(oui) {
  fiche.inert = !oui;
  etapes.forEach((e, i) => (e.inert = oui || i !== but));
  nomSite.inert = oui || but === 0;
  plan.inert = oui && etroit.matches;
  $(".tete nav").inert = oui && etroit.matches;
  $("main").style.visibility = oui && !etroit.matches ? "hidden" : "";
}

const lancees = new Set();
async function demarrerDemo(id) {
  const demo = $(`#${id} .demo`);
  if (!demo || lancees.has(id)) return;
  lancees.add(id);
  try {
    const { demos } = await import("./demos.js");
    await demos[id](demo);
  } catch (e) {
    lancees.delete(id);
    console.warn("Démo indisponible", e);
  }
}

// ---------- clics ----------
document.addEventListener("click", (e) => {
  const cible = e.target.closest("a, button");
  if (!cible) return;
  const { pas, etape, fiche: sens, copier } = cible.dataset;
  if (pas) avancer(+pas);
  else if (etape) {
    if (PROJETS[etape] && ouverte && PROJETS.includes(ouverte)) ouvrir(PROJETS[etape]);
    else {
      fermer();
      aller(+etape);
    }
  } else if (sens) {
    const i = PROJETS.indexOf(ouverte) + +sens;
    if (PROJETS[i]) ouvrir(PROJETS[i]);
    else {
      fermer();
      aller(DERNIERE);
    }
  } else if ("fermer" in cible.dataset) fermer();
  else if (copier) copierTexte(cible, copier);
  else if (cible.matches('a[href^="#"]') && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    const ancre = cible.hash.slice(1);
    if (document.getElementById(ancre)?.matches(".page")) return ouvrir(ancre);
    fermer();
    aller(ancre === "contact" ? DERNIERE : 0);
  }
});

async function copierTexte(bouton, texte) {
  try {
    await navigator.clipboard.writeText(texte);
    bouton.textContent = "Copié";
  } catch {
    getSelection().selectAllChildren(bouton.previousElementSibling);
    bouton.textContent = "Sélectionné";
  }
  annonce.textContent = bouton.textContent;
  setTimeout(() => (bouton.textContent = "Copier"), 1800);
}

// ---------- souris pour tourner le monde, doigt pour avancer ----------
const main = { x: 0, y: 0, versX: 0, versY: 0, tourne: false, relache: 0 };
let appui = null;
let glisse = false;

site.addEventListener("pointerdown", (e) => {
  if (e.button || e.target.closest(".fiche")) return;
  glisse = false;
  const image = e.target === canvas;
  const souris = e.pointerType === "mouse";
  if (souris && !image) return;
  if (souris) canvas.setPointerCapture(e.pointerId);
  appui = { id: e.pointerId, x: e.clientX, y: e.clientY, avantX: e.clientX, avantY: e.clientY, t: e.timeStamp, image, doigt: !souris };
});

site.addEventListener("pointermove", (e) => {
  if (!appui || e.pointerId !== appui.id) return survoler(e);
  const dx = e.clientX - appui.x;
  const dy = e.clientY - appui.y;
  if (Math.hypot(dx, dy) > 7) glisse = true;
  if (!glisse) return;
  if (appui.doigt) {
    if (ouverte) return;
    const part = Math.abs(dy) >= Math.abs(dx) ? dy / site.clientHeight : dx / site.clientWidth;
    tire = borner(-part * 1.1, but === 0 ? -0.1 : -0.42, but === DERNIERE ? 0.1 : 0.42);
    return;
  }
  main.tourne = true;
  canvas.classList.add("tient");
  main.x += (e.clientX - appui.avantX) * 0.0065;
  main.y = borner(main.y + (e.clientY - appui.avantY) * 0.0045, -0.55, 0.55);
  main.versX = main.x;
  main.versY = 0;
  appui.avantX = e.clientX;
  appui.avantY = e.clientY;
});

function relacher(e) {
  if (!appui || e.pointerId !== appui.id) return;
  const debut = appui;
  appui = null;
  main.tourne = false;
  main.relache = performance.now() + 1600;
  canvas.classList.remove("tient");
  if (debut.doigt && !ouverte) {
    tire = 0;
    const dx = e.clientX - debut.x;
    const dy = e.clientY - debut.y;
    const d = Math.abs(dy) >= Math.abs(dx) ? dy : dx;
    const allure = Math.abs(d) / Math.max(1, e.timeStamp - debut.t);
    if (e.type === "pointerup" && (Math.abs(d) > 60 || (Math.abs(d) > 22 && allure > 0.35))) return avancer(d < 0 ? 1 : -1);
  }
  if (!debut.image || glisse || ouverte || e.type !== "pointerup") return;
  const vise = viser(e);
  if (vise != null) aller(vise);
  else if (PROJETS[but]) ouvrir(PROJETS[but]);
  else if (but === 0) aller(1);
}
addEventListener("pointerup", relacher);
addEventListener("pointercancel", relacher);
site.addEventListener(
  "click",
  (e) => {
    if (!glisse) return;
    glisse = false;
    e.stopPropagation();
    e.preventDefault();
  },
  true,
);

// à la fin, tous les mondes sont là : lequel est sous la souris ?
function viser(e) {
  if (but !== DERNIERE || !stage?.world || Math.abs(x - DERNIERE) > 0.1) return null;
  const c = canvas.getBoundingClientRect();
  const marge = e.pointerType === "mouse" ? 0 : 26 / c.height;
  return stage.world.pick(((e.clientX - c.left) / c.width) * 2 - 1, 1 - ((e.clientY - c.top) / c.height) * 2, stage.camera, marge);
}
function survoler(e) {
  const vise = e.pointerType === "mouse" && e.target === canvas && !ouverte ? viser(e) : null;
  bulle.classList.toggle("on", vise != null);
  canvas.classList.toggle("vise", vise != null);
  if (vise == null) return;
  bulle.textContent = NOMS[vise];
  bulle.style.transform = `translate(${Math.min(e.clientX + 16, site.clientWidth - 140)}px, ${e.clientY - 42}px)`;
}

// ---------- molette et pavé tactile : un geste, une étape, l'élan ne compte pas ----------
let verrou = 0; // pas de nouvelle étape avant cet instant
let elan = 0; // jusqu'ici, le défilement n'est que la fin du geste précédent
let dernierCran = 0;
let force = 0;
let cumul = 0;
let attente = 0;

addEventListener(
  "wheel",
  (e) => {
    if (e.ctrlKey || e.target.closest?.(".fiche")) return;
    e.preventDefault();
    const unite = e.deltaMode === 1 ? 34 : e.deltaMode === 2 ? innerHeight : 1;
    const d = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * unite;
    const a = Math.abs(d);
    const maintenant = performance.now();
    const pause = maintenant - dernierCran > 200;
    dernierCran = maintenant;
    if (ouverte) return corps.scrollBy({ top: d });
    if (!a) return;
    const cran = a >= 90 && Math.abs(a - force) < 1; // une vraie molette, cran par cran
    const nouveau = pause || a > force * 1.5 + 6;
    if (pause) {
      cumul = 0;
      elan = 0;
    }
    force = pause || a > force ? a : force * 0.9 + a * 0.1;
    if (maintenant < verrou) {
      // un second geste pendant le trajet compte : il part juste après
      if (nouveau && !cran && a >= 20 && a < 100 && verrou - maintenant < 380 && !attente) {
        attente = setTimeout(() => {
          attente = 0;
          verrou = performance.now() + 620;
          elan = verrou + 1980;
          avancer(Math.sign(d));
        }, verrou - maintenant);
      }
      return;
    }
    if (elan && (maintenant < elan || a < 10) && !nouveau && !cran) return;
    if (cumul * d < 0) cumul = 0;
    cumul += d;
    if (Math.abs(cumul) < 24) return;
    cumul = 0;
    verrou = maintenant + 620;
    elan = maintenant + 2600;
    force = a;
    avancer(Math.sign(d));
  },
  { passive: false },
);

// ---------- clavier ----------
const TOUCHES = { ArrowDown: 1, ArrowRight: 1, PageDown: 1, ArrowUp: -1, ArrowLeft: -1, PageUp: -1 };
addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === "Escape") return fermer();
  if (ouverte) return;
  const surBouton = e.target.closest?.("button, a");
  const sens = e.key === " " && !surBouton ? (e.shiftKey ? -1 : 1) : TOUCHES[e.key];
  if (sens) {
    e.preventDefault();
    if (e.repeat && performance.now() < verrou) return;
    verrou = performance.now() + 380;
    avancer(sens);
  } else if (e.key === "Home") aller(0);
  else if (e.key === "End") aller(DERNIERE);
});

// ---------- légendes : le nom des choses, relié à l'objet par un trait ----------
const liste = $(".legendes");
let legendes = [];
let legendee = -1;

function preparerLegendes(monde) {
  legendee = but;
  legendes = (monde.legendes(but) || []).slice(0, etroit.matches ? (but === 4 ? 3 : 2) : 9).map(([point, texte, dx, dy, fond], n) => {
    const li = document.createElement("li");
    const trait = document.createElement("i");
    const mot = document.createElement("span");
    mot.textContent = texte;
    if (dx < -0.045) mot.style.textAlign = "right";
    li.style.setProperty("--n", n);
    li.append(trait, mot);
    return { point, dx, dy, fond, li, trait, mot };
  });
  liste.replaceChildren(...legendes.map((l) => l.li));
  for (const l of legendes) {
    l.l = l.mot.offsetWidth;
    l.h = l.mot.offsetHeight;
  }
  liste.classList.add("on");
}

function legender(enRoute) {
  const monde = stage.world;
  if (enRoute || ouverte || Math.abs(x - but) > 0.03) {
    if (legendee < 0) return;
    legendee = -1;
    liste.classList.remove("on");
    return;
  }
  if (legendee !== but) preparerLegendes(monde);
  if (!legendes.length) return;
  const L = canvas.clientWidth;
  const H = canvas.clientHeight;
  const serre = etroit.matches;
  const texte = etapes[but];
  const hautTexte = texte.offsetTop - 10;
  const droiteTexte = texte.offsetLeft + texte.offsetWidth + 16;
  const globe = monde.disque(but, stage.camera, L, H);
  const echelle = Math.max(H, 620) * (serre ? 0.72 : 1);
  const posees = [];
  for (const l of legendes) {
    const p = l.point.v.clone();
    if (l.point.o) p.applyMatrix4(l.point.o.matrixWorld);
    const devant = monde.visible(but, p, stage.camera);
    p.project(stage.camera);
    const ax = (p.x * 0.5 + 0.5) * L;
    const ay = (0.5 - p.y * 0.5) * H;
    const sousTexte = serre ? ay > hautTexte : ax < droiteTexte && ay > hautTexte;
    const cachee = !devant || sousTexte || ax < 4 || ax > L - 4 || ay < 50;
    l.li.classList.toggle("dos", cachee);
    if (cachee) continue;
    const cx = ax + l.dx * echelle;
    const cy = ay + l.dy * echelle;
    let ty = borner(cy - l.h / 2, serre ? 54 : 70, (serre ? hautTexte : H) - l.h - 8);
    const gauche = !serre && ty + l.h > hautTexte ? droiteTexte : 12;
    const tx = borner(l.dx > 0.045 ? cx : l.dx < -0.045 ? cx - l.l : cx - l.l / 2, gauche, L - l.l - 12);
    const gene = posees.find((o) => tx < o.x + o.l + 8 && tx + l.l + 8 > o.x && ty < o.y + o.h + 6 && ty + l.h + 6 > o.y);
    if (gene) ty = gene.y + gene.h + 8 + l.h < H ? gene.y + gene.h + 8 : gene.y - l.h - 8;
    posees.push({ x: tx, y: ty, l: l.l, h: l.h });
    // sur le ciel, le texte seul ; sur le monde, un fond blanc pour rester lisible
    const px = borner(globe.x, tx, tx + l.l) - globe.x;
    const py = borner(globe.y, ty, ty + l.h) - globe.y;
    if (!l.mesuree) {
      l.mesuree = true;
      l.fond ??= Math.hypot(px, py) < globe.r;
      l.li.classList.toggle("pose", l.fond);
      l.l = l.mot.offsetWidth;
      l.h = l.mot.offsetHeight;
    }
    const bx = borner(ax, tx, tx + l.l);
    const by = borner(ay, ty, ty + l.h);
    l.mot.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px)`;
    l.trait.style.transform = `translate(${ax.toFixed(1)}px, ${ay.toFixed(1)}px) rotate(${Math.atan2(by - ay, bx - ax).toFixed(3)}rad)`;
    l.trait.style.width = `${Math.max(0, Math.hypot(bx - ax, by - ay) - (l.fond ? 0 : 5)).toFixed(1)}px`;
  }
}

// ---------- finesse de l'image : nette à l'arrêt, plus légère en mouvement ----------
const maxi = Math.min(devicePixelRatio || 1, etroit.matches ? 1.6 : 1.5);
const finesse = { route: Math.min(maxi, 1), arret: maxi, mode: "", images: 0, ms: 0 };

function mesurerCarte() {
  const gl = stage.renderer.getContext();
  const pixel = new Uint8Array(4);
  const attendre = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  const cout = (ratio) => {
    stage.ratio = ratio;
    stage.resize();
    stage.render(1, 0.016, but / DERNIERE);
    attendre();
    const t = performance.now();
    for (let i = 0; i < 3; i++) stage.render(1 + i * 0.02, 0.016, but / DERNIERE);
    attendre();
    return (performance.now() - t) / 3;
  };
  const petit = cout(0.6);
  const grand = cout(1);
  const pente = Math.max(0.5, (grand - petit) / 0.64);
  const fixe = Math.max(0, petit - pente * 0.36);
  const pour = (ms) => Math.sqrt(Math.max(0.05, (ms - fixe) / pente));
  finesse.route = borner(pour(16), 0.68, maxi);
  finesse.arret = Math.max(borner(pour(27), 0.9, maxi), finesse.route);
  finesse.mode = "";
}
function regler(mode) {
  if (mode === finesse.mode) return;
  finesse.mode = mode;
  finesse.images = finesse.ms = 0;
  if (Math.abs(finesse[mode] - stage.ratio) < 0.02) return;
  stage.ratio = finesse[mode];
  stage.resize();
}
// filet de sécurité si la carte graphique peine plus que prévu
function surveiller(ms) {
  if (++finesse.images < 7 || ms > 250) return;
  finesse.ms = finesse.ms ? finesse.ms * 0.9 + ms * 0.1 : ms;
  if (finesse.images < 27) return;
  const [limite, mini] = finesse.mode === "route" ? [25, 0.66] : [45, 0.8];
  if (finesse.ms > limite && finesse[finesse.mode] > mini) {
    finesse[finesse.mode] *= 0.87;
    finesse.mode = "";
  }
}

// ---------- la boucle ----------
let places = [];
function mesurerPlan() {
  // la place laissée libre entre l'en-tête et le texte, pour chaque étape
  const H = canvas.clientHeight;
  if (stage) stage.zones = etapes.map((e) => [$(".tete").offsetHeight / H, (e.offsetTop - 6) / H]);
  const cadre = plan.getBoundingClientRect();
  places = boutonsPlan.map((b) => {
    const r = b.getBoundingClientRect();
    return r.left - cadre.left + r.width / 2;
  });
}

let derniere = 0;
let naissance = 0;
let repos = 0;
function boucle(maintenant) {
  requestAnimationFrame(boucle);
  const ms = maintenant - derniere;
  if (document.hidden) {
    derniere = maintenant;
    return;
  }
  if (ms < (finesse.mode === "arret" ? 29 : 13)) return;
  derniere = maintenant;
  const dt = Math.min(ms / 1000, 0.05);
  deplacer(dt, maintenant);

  const i = borner(Math.floor(x), 0, DERNIERE - 1);
  repere.style.transform = `translateX(${(places[i] + (places[i + 1] - places[i]) * (x - i)).toFixed(1)}px)`;
  if (!racine.classList.contains("pret") || (ouverte && etroit.matches)) return;

  // une fiche ouverte pousse la scène du côté resté libre
  const cote = ouverte ? 0.085 : 0;
  stage.shift += (cote - stage.shift) * (1 - Math.exp(-dt * 6));
  if (Math.abs(stage.shift - cote) < 0.0005) stage.shift = cote;

  const bouge = x !== but + tire || main.tourne || Math.abs(main.x - main.versX) > 0.004 || stage.shift !== cote || appui?.doigt;
  repos = bouge ? 0 : repos + dt;
  regler(bouge || repos < 0.18 ? "route" : "arret");
  stage.render(calme ? 2 : (maintenant - naissance) / 1000 + 2, calme ? 0 : dt, borner(x / DERNIERE, 0, 1));
  legender(bouge && Math.abs(x - but - tire) > 0.03);
  surveiller(ms);
}
function deplacer(dt, maintenant) {
  const vise = but + tire;
  if (calme) {
    x = vise;
    vitesse = 0;
  } else if (!voile.classList.contains("mis")) {
    // un ressort amorti : le doigt est suivi de près, le reste arrive en douceur
    const w = appui?.doigt ? 13 : 4.5;
    const n = Math.ceil(dt / 0.012);
    for (let k = 0; k < n; k++) {
      vitesse += ((w * w * (vise - x) - 2 * w * vitesse) * dt) / n;
      x += (vitesse * dt) / n;
    }
    if (Math.abs(vise - x) < 0.0008 && Math.abs(vitesse) < 0.003) {
      x = vise;
      vitesse = 0;
    }
  }
  if (main.tourne) return;
  if (main.relache && maintenant > main.relache) {
    main.relache = 0;
    main.versX = 0;
    main.x = Math.atan2(Math.sin(main.x), Math.cos(main.x));
  }
  const k = 1 - Math.exp(-dt * (x !== vise ? 10 : 3));
  main.x += (main.versX - main.x) * k;
  main.y += (main.versY - main.y) * k;
}

// ---------- départ ----------
async function charger() {
  try {
    const [{ Stage, Build }, { default: mondes }] = await Promise.all([
      import("./scene/stage.js"),
      import("./scene/mondes.js"),
      document.fonts.load("700 40px Archivo").catch(() => {}),
    ]);
    stage = new Stage(canvas);
    stage.hand = main;
    mesurerPlan();
    Build.matiere = null;
    stage.use(await mondes(stage));
    stage.ratio = finesse.arret;
    stage.resize();
    await stage.prepare();
    await stage.warm();
    mesurerCarte();
    naissance = performance.now();
    racine.classList.add("pret");
  } catch (e) {
    console.warn("La 3D n’est pas disponible, les images fixes prennent le relais.", e);
    racine.classList.add("sans-3d");
  }
}

addEventListener("popstate", lireAdresse);
addEventListener("resize", () => {
  mesurerPlan();
  legendee = -1;
  if (ouverte) isoler(true);
  poserAffiche();
});
document.fonts.ready.then(mesurerPlan);
canvas.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  racine.classList.remove("pret");
  racine.classList.add("sans-3d");
  poserAffiche();
});

fiche.inert = true;
mesurerPlan();
afficher();
lireAdresse();
requestAnimationFrame(boucle);
charger();
