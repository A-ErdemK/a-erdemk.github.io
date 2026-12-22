// Le moteur : il bâtit les mondes, suit la visite et rend les images.
// Il ne touche jamais à la page. Il reçoit des ordres et répond par messages, ce qui lui permet de tourner dans un fil séparé.
import { Stage, pause, ceder, tranche } from "./stage.js";
import mondes from "./mondes.js";
import { ressort } from "../ressort.js";

const borner = (v, a, b) => Math.min(b, Math.max(a, v));

export async function demarrer(canvas, { L, H, zones, maxi, calme, but, film }, dire) {
  const stage = new Stage(canvas, L, H, maxi);
  stage.zones = zones;
  stage.film = film;
  const monde = await mondes(stage);
  stage.use(monde);
  const N = monde.worlds.length;
  const main = { x: 0, y: 0 };
  stage.hand = main;

  let ordre = { but, tire: 0, doigt: false, mainX: 0, mainY: 0, sourisX: 0, sourisY: 0, cote: 0, bouge: false, gel: false, dort: false };
  const place = { x: but, v: 0 };
  const prets = new Set();
  let naissance = 0; // le moment de la première image
  // le contact réunit tous les mondes ; en cours de visite, la Terre suffit et les autres arrivent ensuite
  const montrable = (i) => (i === N ? prets.size === N || (naissance > 0 && prets.has(0)) : prets.has(i));
  let complet = false; // tous les mondes sont construits
  let sale = true; // quelque chose a changé depuis la dernière image
  let perdu = false;

  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    perdu = true;
    dire({ type: "perdu" });
  });

  // ---------- finesse de l'image : nette à l'arrêt, plus légère en mouvement si la carte graphique peine ----------
  // « maxi » est la définition réelle de l'écran : c'est elle qu'on vise dès que la caméra est posée
  const finesse = { route: maxi * 0.8, arret: maxi, mode: "", images: 0, ms: 0, cadence: 29 };
  // Le temps que met la carte graphique, relevé sans la bloquer sur quelques images au calme
  const temps = [];
  let mesures = 0;
  async function chronometrer() {
    mesures++;
    const depart = performance.now();
    await stage.finir(() => new Promise((r) => setTimeout(r)));
    temps.push(performance.now() - depart);
    if (temps.length < 8) return;
    const image = temps.sort((a, b) => a - b)[2];
    dire({ type: "mesure", image, ...finesse });
    if (image > 12) return;
    // assez de marge : la définition réelle partout, à soixante images par seconde
    finesse.route = finesse.arret;
    finesse.cadence = 13;
    finesse.mode = "";
  }
  function regler(mode) {
    if (mode === finesse.mode) return;
    finesse.mode = mode;
    finesse.images = finesse.ms = 0;
    if (Math.abs(finesse[mode] - stage.ratio) < 0.02) return;
    stage.affiner(finesse[mode]);
  }
  // filet de sécurité si la carte graphique peine plus que prévu
  let penibles = 0;
  function surveiller(ms) {
    // vraiment trop lent, longtemps : on rend la main aux images fixes
    penibles = complet && ms > 160 ? penibles + 1 : 0;
    if (penibles > 14) {
      perdu = true;
      dire({ type: "perdu" });
    }
    if (++finesse.images < 7 || ms > 250) return;
    finesse.ms = finesse.ms ? finesse.ms * 0.9 + ms * 0.1 : ms;
    if (finesse.images < 27) return;
    const [limite, mini] = finesse.mode === "route" || finesse.cadence < 20 ? [25, maxi * 0.55] : [45, maxi * 0.62];
    // pendant la construction, un ralentissement est normal
    if (finesse.ms > (complet ? limite : limite * 2) && finesse[finesse.mode] > mini) {
      finesse[finesse.mode] *= 0.87;
      finesse.mode = "";
    }
  }

  // ---------- une image ----------
  let derniere = 0;
  let neuf = 0; // la première image
  let horloge = {};
  let repos = 1; // depuis combien de temps la caméra est posée
  // une image, puis un morceau de construction : jamais l'inverse
  function image(maintenant) {
    const faite = dessiner(maintenant);
    // les premières images ont toute la place : c'est là que la 3D prend le relais du film
    // et tant que l'étape demandée n'est pas prête, rien à montrer : on bâtit à plein
    if (naissance ? maintenant - neuf > 900 : prets.size && !montrable(ordre.but)) tranche(faite ? 7 : 11);
  }
  function dessiner(maintenant) {
    const ms = maintenant - derniere;
    if (ms < (finesse.mode === "arret" ? finesse.cadence : 13)) return;
    derniere = maintenant;
    const dt = Math.min(ms / 1000, 0.05);
    const vise = ordre.but + ordre.tire;
    if (calme) place.x = vise;
    else if (!ordre.gel) ressort(place, vise, dt, ordre.doigt);
    if (perdu || ordre.dort || !montrable(ordre.but)) return;
    if (calme && !sale) return;
    sale = false;
    if (!naissance) {
      // si un film de la Terre tourne déjà, on reprend là où il en est
      const { debut, duree } = horloge;
      const deja = debut ? borner(performance.timeOrigin + maintenant - debut, 0, duree) : 0;
      naissance = maintenant - deja;
      neuf = maintenant;
    }

    // le relais du film : même cadrage, puis un glissement jusqu'à celui de la fenêtre
    const { film } = stage;
    if (film?.fin) {
      const k = borner((maintenant - film.fin) / 1800, 0, 1);
      film.part = 1 - k * k * (3 - 2 * k);
      if (k === 1) stage.film = null;
    }

    // une fiche ouverte pousse la scène du côté resté libre
    stage.shift += (ordre.cote - stage.shift) * (calme ? 1 : 1 - Math.exp(-dt * 6));
    if (Math.abs(stage.shift - ordre.cote) < 0.0005) stage.shift = ordre.cote;
    main.x = ordre.mainX;
    main.y = ordre.mainY;
    stage.mouse.set(ordre.sourisX, ordre.sourisY);

    const bouge = place.x !== vise || ordre.bouge || stage.shift !== ordre.cote;
    repos = bouge ? 0 : repos + dt;
    regler(!calme && (bouge || repos < 0.18) ? "route" : "arret");
    stage.render(calme ? 2 : (maintenant - naissance) / 1000 + 2, calme ? 0 : dt, borner(place.x / N, 0, 1));
    raconter();
    surveiller(ms);
    // tout est construit et la caméra est posée : bon moment pour mesurer
    if (complet && repos > 0.5 && mesures < 8) chronometrer();
    return true;
  }
  // où sont les choses à l'écran, pour les légendes et la souris
  function raconter() {
    const i = ordre.but;
    const vue = { type: "image", but: i, x: place.x };
    if (Math.abs(place.x - i) < 0.03) {
      vue.globe = i < N ? monde.disque(i, stage.camera, stage.L, stage.H) : null;
      vue.points = monde.legendes(i).map(([point]) => {
        const p = point.v.clone();
        if (point.o) p.applyMatrix4(point.o.matrixWorld);
        const devant = monde.visible(i, p, stage.camera);
        p.project(stage.camera);
        return [(p.x * 0.5 + 0.5) * stage.L, (0.5 - p.y * 0.5) * stage.H, devant];
      });
      if (i === N)
        vue.mondes = monde.worlds.map((w, j) => ({
          ...monde.disque(j, stage.camera, stage.L, stage.H),
          loin: w.g.position.distanceTo(stage.camera.position),
        }));
    }
    dire(vue);
  }

  // ---------- la construction : le monde demandé d'abord, puis les plus proches ----------
  async function batir() {
    const traduction = stage.traduire(monde.matieres());
    const reste = new Set(monde.worlds.keys());
    while (reste.size) {
      const vise = Math.min(ordre.but, N - 1);
      const i = [...reste].sort((a, b) => Math.abs(a - vise) - Math.abs(b - vise) || b - a)[0];
      reste.delete(i);
      await monde.batir(i);
      if (!prets.size) await traduction;
      await stage.chauffer(monde.worlds[i].g, i / N);
      prets.add(i);
      if (montrable(ordre.but)) ceder();
      sale = true;
      dire({ type: "pret", etape: i, legendes: monde.legendes(i).map(([, ...reste]) => reste) });
      await pause();
    }
    complet = true;
    dire({ type: "complet" });
  }
  batir().catch((e) => dire({ type: "echec", raison: String(e?.stack || e) }));

  return {
    image,
    recevoir(m) {
      sale = true;
      if (m.type === "ordre") ordre = m;
      else if (m.type === "horloge") horloge = m;
      else if (m.type === "film") stage.film = m.film;
      else if (m.type === "relais" && stage.film) stage.film.fin = derniere + 350;
      else if (m.type === "poser") {
        place.x = m.x;
        place.v = 0;
      } else if (m.type === "taille") {
        stage.zones = m.zones;
        if (m.L === stage.L && m.H === stage.H) return;
        stage.L = m.L;
        stage.H = m.H;
        stage.resize();
      }
    },
  };
}
