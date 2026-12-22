// La visite : neuf étapes, un geste pour passer de l'une à l'autre, et des fiches pour lire le détail.
import { ressort } from "./ressort.js";

const $ = (s, racine = document) => racine.querySelector(s);
const $$ = (s, racine = document) => [...racine.querySelectorAll(s)];
const borner = (v, a, b) => Math.min(b, Math.max(a, v));

const racine = document.documentElement;
const site = $(".site");
let canvas = $("#scene");
const affiche = $("img.affiche");
let film = $(".film"); // la Terre filmée, jusqu'à ce que la vraie soit prête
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
let cible = 0; // l'étape où va la caméra : elle attend que le monde demandé soit prêt
let geste = false; // le visiteur a touché à la scène
let complet = false; // tous les mondes sont prêts
const place = { x: 0, v: 0 }; // la position réelle de la caméra, entre deux étapes, et sa vitesse
let tire = 0; // le doigt qui tire la scène
let saut = 0;
let ouverte = null; // la fiche ouverte
let retour = null; // où remettre le clavier en fermant

// ce que dit la 3D, qui travaille dans son propre fil
let moteur = null;
let vue = null; // la dernière image : où sont les mondes et les points à légender
const textes = []; // les légendes de chaque monde prêt
const montrable = (i) => (i === DERNIERE ? textes.filter(Boolean).length === DERNIERE || (en3D() && !!textes[0]) : !!textes[i]);
const en3D = () => racine.classList.contains("pret");
// quelque chose bouge à l'écran : le film ou la 3D
const vivant = () => !calme && !racine.classList.contains("sans-3d") && (en3D() || !!film);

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
function aller(i) {
  i = borner(i, 0, DERNIERE);
  if (i === but) return;
  const precedente = but;
  but = i;
  // le texte change tout de suite ; la caméra part dès que le monde est prêt, et d'ici là tout continue de bouger
  if (vivant()) {
    afficher(precedente);
    partir();
    return;
  }
  cible = i;
  if (!montrable(i)) {
    racine.classList.remove("pret");
    legender(true);
  }
  afficher(precedente);
  poser(i);
}
function partir() {
  if (cible === but || !en3D() || !montrable(but)) return;
  const depuis = cible;
  cible = but;
  racine.classList.toggle("nuit", cible === NUIT);
  if (Math.abs(cible - place.x) <= 1.6) return;
  // loin : un fondu, puis l'arrivée sur la bonne étape
  const numero = ++saut;
  voile.style.setProperty("--voile", HORIZONS[cible]);
  voile.classList.add("mis");
  setTimeout(() => {
    if (numero !== saut) return;
    poser(cible - Math.sign(cible - depuis) * 0.4);
    requestAnimationFrame(() => requestAnimationFrame(() => voile.classList.remove("mis")));
  }, 240);
}
function poser(x) {
  place.x = x;
  place.v = 0;
  moteur?.dire({ type: "poser", x });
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
  racine.classList.toggle("nuit", cible === NUIT);
  nomSite.inert = but === 0 || !!ouverte;
  annonce.textContent = `${NOMS[but]}, étape ${but + 1} sur ${etapes.length}`;
  main.versX = main.versY = 0;
  poserAffiche();
  if (clavier) $(".b", etapes[but])?.focus({ preventScroll: true });
}

// l'image fixe d'une étape : visible pendant le chargement, ou si la 3D n'est pas disponible
function poserAffiche() {
  if (en3D() || vivant()) return;
  const url = `assets/img/etapes/${but}${debout.matches ? "-t" : ""}.webp`;
  const source = affiche.previousElementSibling;
  if (but) rangerFilm();
  if (!affiche.currentSrc.endsWith(url)) {
    source?.remove();
    affiche.src = url;
  }
  caler();
}
// Où se pose l'image, au pixel près. La 3D reçoit ce cadre et démarre avec la même vue : le relais ne se voit pas.
const LARGE = { l: 2112, h: 880, zone: [0.1, 0.6] };
const HAUT = { l: 864, h: 1536, zone: [0.1, 0.445], x: 432, y: 430, d: 41.65 };
let cadre = null;
function caler() {
  const L = canvas.clientWidth;
  const H = canvas.clientHeight;
  const image = debout.matches ? HAUT : LARGE;
  cadre = null;
  if (!debout.matches) {
    const k = Math.max(L / image.l, H / image.h);
    cadre = [(L - image.l * k) / 2, (H - image.h * k) / 2, image.l * k, image.h * k];
  } else if (cible === 0 && zones.length) {
    // en hauteur, la Terre se place selon la hauteur du texte
    const [haut, bas] = zones[0];
    const libre = Math.max(0.2, bas - haut);
    const d = Math.max(30.88, 6.9 / (libre * 0.4802));
    const y = (haut + ((libre * d * 0.4802 - 6.9) / 2 + 3.6) / (d * 0.4802)) * H;
    const k = Math.max((H / image.h) * (image.d / d), y / image.y, (H - y) / (image.h - image.y), L / 2 / image.x);
    cadre = [L / 2 - image.x * k, y - image.y * k, image.l * k, image.h * k];
  }
  for (const e of [affiche, film])
    ["left", "top", "width", "height"].forEach((c, i) => e && (e.style[c] = cadre ? `${cadre[i].toFixed(2)}px` : ""));
  racine.classList.add("cale");
  moteur?.dire({ type: "film", film: vueFilm() });
}
const vueFilm = () => {
  if (calme || !cadre || cible) return null;
  const image = debout.matches ? HAUT : LARGE;
  return { part: 1, cadre, aspect: image.l / image.h, portrait: debout.matches, zones: zones.map(() => image.zone) };
};
// la 3D reprend à l'instant exact du film
function donnerHeure(maintenant, { mediaTime }) {
  if (!film || en3D()) return;
  moteur?.dire({ type: "horloge", debut: performance.timeOrigin + maintenant - mediaTime * 1000, duree: film.duration * 1000 });
  film.requestVideoFrameCallback(donnerHeure);
}
function rangerFilm() {
  if (!film) return;
  moteur?.dire({ type: "horloge", debut: 0 });
  // en pause et invisible, mais gardé : le détruire figerait l'écran un dixième de seconde
  film.pause();
  film.classList.add("fini");
  racine.classList.remove("film-joue");
  film = null;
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
  if (i > 0) aller(i);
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
  geste = true;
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
  if (but !== DERNIERE || !en3D() || !vue?.mondes || Math.abs(place.x - DERNIERE) > 0.1) return null;
  const c = canvas.getBoundingClientRect();
  const marge = e.pointerType === "mouse" ? 0 : 26; // un doigt est moins précis
  let choix = null;
  let mieux = Infinity;
  vue.mondes.forEach((m, i) => {
    const ecart = Math.hypot(e.clientX - c.left - m.x, e.clientY - c.top - m.y);
    // touché en plein : le plus proche de nous ; touché à côté : le moins loin du doigt
    const note = ecart < m.r * 1.1 ? m.loin : ecart < marge ? 1e4 + ecart - m.r : Infinity;
    if (note < mieux) {
      mieux = note;
      choix = i;
    }
  });
  return choix;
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

function preparerLegendes() {
  legendee = but;
  legendes = (textes[but] || []).slice(0, etroit.matches ? (but === 4 ? 3 : 2) : 9).map(([texte, dx, dy, fond], n) => {
    const li = document.createElement("li");
    const trait = document.createElement("i");
    const mot = document.createElement("span");
    mot.textContent = texte;
    if (dx < -0.045) mot.style.textAlign = "right";
    li.style.setProperty("--n", n);
    li.append(trait, mot);
    return { dx, dy, fond, li, trait, mot };
  });
  liste.replaceChildren(...legendes.map((l) => l.li));
  for (const l of legendes) {
    l.l = l.mot.offsetWidth;
    l.h = l.mot.offsetHeight;
  }
  liste.classList.add("on");
}

function legender(enRoute) {
  if (enRoute || ouverte || !en3D() || Math.abs(place.x - but) > 0.03) {
    if (legendee < 0) return;
    legendee = -1;
    liste.classList.remove("on");
    return;
  }
  if (vue?.but !== but || !vue.points) return;
  if (legendee !== but) preparerLegendes();
  if (!legendes.length) return;
  const L = canvas.clientWidth;
  const H = canvas.clientHeight;
  const serre = etroit.matches;
  const texte = etapes[but];
  const hautTexte = texte.offsetTop - 10;
  const droiteTexte = texte.offsetLeft + texte.offsetWidth + 16;
  const { globe } = vue;
  const echelle = Math.max(H, 620) * (serre ? 0.72 : 1);
  const posees = [];
  for (const [n, l] of legendes.entries()) {
    const [ax, ay, devant] = vue.points[n];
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

// ---------- la boucle ----------
let places = [];
let zones = [];
function mesurerPlan() {
  // la place laissée libre entre l'en-tête et le texte, pour chaque étape
  const H = canvas.clientHeight;
  zones = etapes.map((e) => [$(".tete").offsetHeight / H, (e.offsetTop - 6) / H]);
  moteur?.dire({ type: "taille", L: canvas.clientWidth, H, zones });
  if (!en3D()) caler();
  const cadre = plan.getBoundingClientRect();
  places = boutonsPlan.map((b) => {
    const r = b.getBoundingClientRect();
    return r.left - cadre.left + r.width / 2;
  });
}

const souris = { x: 0, y: 0 };
addEventListener(
  "pointermove",
  (e) => {
    souris.x = (e.clientX / innerWidth) * 2 - 1;
    souris.y = (e.clientY / innerHeight) * 2 - 1;
  },
  { passive: true },
);

let derniere = 0;
let ordre = "";
function boucle(maintenant) {
  requestAnimationFrame(boucle);
  const ms = maintenant - derniere;
  if (ms < 7) return;
  derniere = maintenant;
  deplacer(Math.min(ms / 1000, 0.05), maintenant);

  const i = borner(Math.floor(place.x), 0, DERNIERE - 1);
  const ici = `translateX(${(places[i] + (places[i + 1] - places[i]) * (place.x - i)).toFixed(1)}px)`;
  if (repere.style.transform !== ici) repere.style.transform = ici;

  partir();
  // le film n'a pas pu jouer : l'image fixe le remplace
  if (film && !film.isConnected) {
    film = null;
    poserAffiche();
  }
  if (!moteur) return;
  if (ouverte || tire) geste = true;
  const m = {
    type: "ordre",
    but: cible,
    vise: but,
    attend: enCoulisse(),
    tire,
    doigt: !!appui?.doigt,
    mainX: main.x,
    mainY: main.y,
    sourisX: souris.x,
    sourisY: souris.y,
    cote: ouverte ? 0.085 : 0,
    bouge: main.tourne || Math.abs(main.x - main.versX) > 0.004 || !!appui?.doigt,
    gel: voile.classList.contains("mis"),
    dort: !!ouverte && etroit.matches,
  };
  const cle = JSON.stringify(m);
  if (cle !== ordre) moteur.dire(m);
  ordre = cle;
  moteur.image?.(maintenant);
  // navigateur sans suivi image par image : l'heure du film suffit
  if (film && !film.requestVideoFrameCallback && !film.paused && !en3D())
    moteur?.dire({ type: "horloge", debut: performance.timeOrigin + maintenant - film.currentTime * 1000, duree: film.duration * 1000 });
}
// La 3D reste cachée derrière le film tant qu'elle travaille encore, sauf si le visiteur avance ou attrape la Terre
function enCoulisse() {
  if (!film || calme || en3D()) return false;
  if (but) return !(textes[0] && (but === DERNIERE || textes[but]));
  return !geste && !complet && !film.ended && !(film.duration - film.currentTime < 1.5);
}
function deplacer(dt, maintenant) {
  const vise = cible + tire;
  if (calme) place.x = vise;
  else if (!voile.classList.contains("mis")) ressort(place, vise, dt, !!appui?.doigt);
  if (main.tourne) return;
  if (main.relache && maintenant > main.relache) {
    main.relache = 0;
    main.versX = 0;
    main.x = Math.atan2(Math.sin(main.x), Math.cos(main.x));
  }
  const k = 1 - Math.exp(-dt * (place.x !== vise ? 10 : 3));
  main.x += (main.versX - main.x) * k;
  main.y += (main.versY - main.y) * k;
}

// ---------- la 3D ----------
// derrière le film, la 3D s'échauffe : elle passe devant une fois ses images régulières
const chauffe = { debut: 0, avant: 0, suite: 0 };
function reguliere() {
  const t = performance.now();
  chauffe.debut ||= t;
  chauffe.suite = t - chauffe.avant < 60 ? chauffe.suite + 1 : 0;
  chauffe.avant = t;
  return !film || chauffe.suite > (geste || but ? 1 : 5) || t - chauffe.debut > 1500;
}
let releve = false;
function relever() {
  if (!cible || calme) {
    racine.classList.add("pret");
    moteur.dire({ type: "relais" });
    // le voyage commence aussitôt : pas de fondu, les deux images sont identiques
    if (cible !== but) {
      racine.classList.add("net");
      setTimeout(() => racine.classList.remove("net"), 100);
    }
    setTimeout(rangerFilm, 600);
    return;
  }
  // une image fixe d'un monde qui a bougé depuis : un voile entre les deux, pour ne jamais voir double
  releve = true;
  const numero = ++saut;
  voile.style.setProperty("--voile", HORIZONS[cible]);
  voile.classList.add("mis");
  setTimeout(() => {
    releve = false;
    if (numero !== saut) return;
    if (moteur && montrable(cible)) racine.classList.add("pret", "net");
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        racine.classList.remove("net");
        if (numero === saut) voile.classList.remove("mis");
      }),
    );
  }, 240);
}
function ecouter(m) {
  if (m.type === "image") {
    vue = m;
    // la bonne image est dessinée : l'image fixe peut s'effacer
    if (!en3D() && !releve && m.but === cible && montrable(cible) && Math.abs(m.x - cible) < 0.01 && reguliere()) relever();
    if (en3D()) legender(main.tourne ? false : Math.abs(m.x - but - tire) > 0.03);
  } else if (m.type === "complet") complet = true;
  else if (m.type === "pret") textes[m.etape] = m.legendes;
  else if (m.type === "echec") renoncer(m.raison);
  else if (m.type === "perdu") sans3D();
}
const depart = () => ({
  type: "depart",
  L: canvas.clientWidth,
  H: canvas.clientHeight,
  zones,
  maxi: Math.min(devicePixelRatio || 1, 2),
  calme,
  but: cible,
  film: vueFilm(),
});
// Dans un fil séparé si le navigateur le permet : la page répond toujours, même quand la 3D travaille
function demarrerAPart() {
  const fil = new Worker(new URL("./scene/atelier.js", import.meta.url), { type: "module" });
  moteur = { dire: (m) => fil.postMessage(m), arreter: () => fil.terminate(), aPart: true };
  fil.onmessage = ({ data }) => moteur?.aPart && ecouter(data);
  fil.onerror = (e) => {
    e.preventDefault();
    if (moteur?.aPart) renoncer(e.message);
  };
  const toile = canvas.transferControlToOffscreen();
  fil.postMessage({ ...depart(), canvas: toile }, [toile]);
}
async function demarrerIci() {
  try {
    const { demarrer } = await import("./scene/moteur.js");
    const m = await demarrer(canvas, depart(), ecouter);
    moteur = { dire: m.recevoir, image: m.image };
    ordre = "";
    mesurerPlan();
  } catch (e) {
    sans3D(e);
  }
}
function renoncer(raison) {
  if (!moteur?.aPart) return sans3D(raison);
  // le fil séparé n'a pas pu démarrer : second essai dans la page, sur une toile neuve
  moteur.arreter();
  moteur = null;
  vue = null;
  complet = false;
  textes.length = 0;
  racine.classList.remove("pret");
  if (!film) cible = but;
  const neuve = canvas.cloneNode();
  canvas.replaceWith(neuve);
  canvas = neuve;
  poserAffiche();
  demarrerIci();
}
function sans3D(raison) {
  if (raison) console.warn("La 3D n’est pas disponible, les images fixes prennent le relais.", raison);
  moteur = null;
  textes.length = 0;
  racine.classList.remove("pret");
  racine.classList.add("sans-3d");
  cible = but;
  poser(but);
  poserAffiche();
  legender(true);
}

// ---------- départ ----------
addEventListener("popstate", lireAdresse);
addEventListener("resize", () => {
  // le film est cadré pour un seul sens d'écran
  if (film && film.dataset.haut !== String(debout.matches)) rangerFilm();
  mesurerPlan();
  legendee = -1;
  if (ouverte) isoler(true);
  poserAffiche();
});
document.fonts.ready.then(mesurerPlan);
fiche.inert = true;
mesurerPlan();
afficher();
lireAdresse();
requestAnimationFrame(boucle);
let lance = false;
function lancer() {
  if (lance) return;
  lance = true;
  if (canvas.transferControlToOffscreen && window.Worker) demarrerAPart();
  else demarrerIci();
}
// d'abord la première image de la Terre qui tourne, ensuite le gros du travail
if (film?.requestVideoFrameCallback) {
  film.requestVideoFrameCallback((...a) => {
    donnerHeure(...a);
    setTimeout(lancer, 60);
  });
  setTimeout(lancer, 1000);
} else lancer();
