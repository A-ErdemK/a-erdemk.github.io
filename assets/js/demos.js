// Les démos à essayer, dans les fiches des projets. Chacune démarre à la première ouverture de sa fiche.
const calme = matchMedia("(prefers-reduced-motion: reduce)").matches;
const deux = (n) => String(n).padStart(2, "0");
const entier = (n) => n.toLocaleString("fr-FR");

function creer(balise, classe, texte) {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  if (texte != null) e.textContent = texte;
  return e;
}

function script(url) {
  return new Promise((ok, erreur) => {
    const s = document.createElement("script");
    s.src = url;
    s.onload = ok;
    s.onerror = erreur;
    document.head.append(s);
  });
}

// ---------- Portail Infra : rôles, AES-256-CBC et journal d'audit ----------
function portail(demo) {
  const $ = (s) => demo.querySelector(s);
  const roles = [...demo.querySelectorAll("[data-role]")];
  const bouton = $("[data-reveal]");
  const motDePasse = $("[data-pwd]");
  const stocke = $("[data-pwd-cipher]");
  const raison = $("[data-why]");
  const audit = $("[data-audit]");
  const base64 = (octets) => btoa(String.fromCharCode(...new Uint8Array(octets)));
  let role = "Administrateur";
  let coffre = null;

  // Le mot de passe inventé est vraiment chiffré, comme il le serait en base
  (async () => {
    try {
      const cle = await crypto.subtle.generateKey({ name: "AES-CBC", length: 256 }, false, ["encrypt", "decrypt"]);
      const iv = crypto.getRandomValues(new Uint8Array(16));
      const data = await crypto.subtle.encrypt({ name: "AES-CBC", iv }, cle, new TextEncoder().encode("Demo-Sauvegarde-26"));
      coffre = { cle, iv, data };
      stocke.textContent = `${base64(iv)}:${base64(data)}`;
    } catch {
      stocke.textContent = "Ce navigateur bloque le chiffrement sur cette page.";
    }
  })();

  function noter(texte) {
    const maintenant = new Date();
    const ligne = creer("li");
    ligne.append(creer("time", "", `${deux(maintenant.getHours())}:${deux(maintenant.getMinutes())}`), creer("span", "", texte));
    audit.prepend(ligne);
    while (audit.children.length > 4) audit.lastElementChild.remove();
  }

  audit.replaceChildren();
  noter("Administrateur s’est connecté");

  function masquer() {
    motDePasse.textContent = "••••••••••••";
    bouton.textContent = "Afficher le mot de passe";
    bouton.setAttribute("aria-pressed", "false");
  }

  for (const b of roles) {
    b.addEventListener("click", () => {
      if (b.dataset.role === role) return;
      role = b.dataset.role;
      roles.forEach((r) => r.setAttribute("aria-pressed", String(r === b)));
      masquer();
      const lecteur = role === "Lecteur";
      bouton.disabled = lecteur;
      raison.textContent = lecteur ? "Un lecteur voit la liste des comptes, jamais leurs mots de passe." : "";
      noter(`${role} s’est connecté`);
    });
  }

  bouton.addEventListener("click", async () => {
    if (bouton.getAttribute("aria-pressed") === "true") return masquer();
    if (!coffre) return;
    const clair = await crypto.subtle.decrypt({ name: "AES-CBC", iv: coffre.iv }, coffre.cle, coffre.data);
    motDePasse.textContent = new TextDecoder().decode(clair);
    bouton.textContent = "Masquer";
    bouton.setAttribute("aria-pressed", "true");
    noter(`${role} a affiché le mot de passe de svc_sauvegarde`);
  });
}

// ---------- Échecs : contre le serveur, chaque coup chiffré dans les deux sens ----------
async function echecs(demo) {
  await script(new URL("../vendor/chess.global.js", import.meta.url).href);
  const $ = (s) => demo.querySelector(s);
  const FICHIERS = { p: "pawn", r: "rook", n: "knight", b: "bishop", q: "queen", k: "king" };
  const NOMS = { p: "pion", r: "tour", n: "cavalier", b: "fou", q: "dame", k: "roi" };
  const plateau = $("[data-board]");
  const clairSortie = $("[data-plain]");
  const chiffreSortie = $("[data-cipher]");
  const reponse = $("[data-reply]");
  const cases = {};
  let jeu = new window.Chess();
  let choisie = null;
  let cibles = [];
  let dernier = [];
  let attente = false;
  let partie = 0;

  for (let rang = 8; rang >= 1; rang--) {
    for (let col = 0; col < 8; col++) {
      const nom = "abcdefgh"[col] + rang;
      const b = creer("button");
      b.type = "button";
      b.dataset.case = nom;
      plateau.append(b);
      cases[nom] = { b, noire: (rang + col) % 2 === 1 };
    }
  }

  function dessiner() {
    for (const [nom, { b, noire }] of Object.entries(cases)) {
      const piece = jeu.get(nom);
      const cible = cibles.includes(nom);
      b.className = [noire && "noire", piece && "piece", nom === choisie && "prise", cible && "possible", dernier.includes(nom) && "jouee"]
        .filter(Boolean)
        .join(" ");
      b.replaceChildren();
      let texte = `${nom}, ${cible ? "coup possible" : "vide"}`;
      if (piece) {
        const blanc = piece.color === "w";
        const img = creer("img");
        img.src = new URL(`../img/pieces/${blanc ? "white" : "black"}-${FICHIERS[piece.type]}.png`, import.meta.url).href;
        img.alt = "";
        img.draggable = false;
        b.append(img);
        texte = `${nom}, ${NOMS[piece.type]} ${blanc ? "blanc" : "noir"}${cible ? ", prise possible" : ""}`;
      }
      b.setAttribute("aria-label", texte);
    }
  }

  // Une clé pour vous, une pour le serveur : chacun calcule de son côté la même clé AES
  const cles = (async () => {
    const courbe = { name: "ECDH", namedCurve: "P-256" };
    const aes = { name: "AES-GCM", length: 256 };
    const [vous, serveur] = await Promise.all([
      crypto.subtle.generateKey(courbe, false, ["deriveKey"]),
      crypto.subtle.generateKey(courbe, false, ["deriveKey"]),
    ]);
    const deriver = (publique, privee) =>
      crypto.subtle.deriveKey({ name: "ECDH", public: publique }, privee, aes, false, ["encrypt", "decrypt"]);
    return { vous: await deriver(serveur.publicKey, vous.privateKey), serveur: await deriver(vous.publicKey, serveur.privateKey) };
  })();
  cles.catch(() => {});

  const hexa = (octets) => [...new Uint8Array(octets)].map((o) => deux(o.toString(16))).join("");
  async function chiffrer(cle, texte) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    return { iv, data: await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cle, new TextEncoder().encode(texte)) };
  }
  const dechiffrer = async (cle, { iv, data }) => new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, cle, data));
  const message = (coup) => JSON.stringify({ type: "coup", de: coup.from, vers: coup.to, piece: NOMS[coup.piece] });

  function fin() {
    if (jeu.isCheckmate()) return jeu.turn() === "w" ? "Échec et mat, le serveur gagne." : "Échec et mat, vous avez gagné !";
    return jeu.isGameOver() ? "Partie nulle." : "";
  }

  async function tourDuServeur(numero) {
    reponse.textContent = "Le serveur déchiffre votre coup, le vérifie et répond…";
    await new Promise((ok) => setTimeout(ok, calme ? 150 : 700));
    if (numero !== partie) return;
    const coups = jeu.moves({ verbose: true });
    const prises = coups.filter((c) => c.captured);
    const panier = prises.length && Math.random() < 0.7 ? prises : coups;
    const tire = panier[Math.floor(Math.random() * panier.length)];
    const coup = jeu.move({ from: tire.from, to: tire.to, promotion: "q" });
    dernier = [coup.from, coup.to];
    try {
      const cle = await cles;
      const boite = await chiffrer(cle.serveur, message(coup));
      const clair = await dechiffrer(cle.vous, boite);
      if (numero !== partie) return;
      reponse.textContent = `Reçu : ${hexa(boite.data).slice(0, 32)}…\nDéchiffré : ${clair}`;
    } catch {
      reponse.textContent = `Le serveur joue ${coup.from} vers ${coup.to}.`;
    }
    attente = false;
    dessiner();
    if (fin()) clairSortie.textContent = fin();
    else if (jeu.inCheck()) clairSortie.textContent = "Échec ! Protégez votre roi.";
  }

  async function jouer(vers) {
    const coup = jeu.move({ from: choisie, to: vers, promotion: "q" });
    const numero = partie;
    const texte = message(coup);
    choisie = null;
    cibles = [];
    dernier = [coup.from, coup.to];
    attente = true;
    dessiner();
    clairSortie.textContent = texte;
    try {
      const cle = await cles;
      const boite = await chiffrer(cle.vous, texte);
      await dechiffrer(cle.serveur, boite);
      if (numero !== partie) return;
      chiffreSortie.textContent = hexa(boite.iv) + hexa(boite.data);
    } catch {
      chiffreSortie.textContent = "Ce navigateur bloque le chiffrement sur cette page.";
    }
    if (jeu.isGameOver()) {
      attente = false;
      reponse.textContent = fin();
    } else tourDuServeur(numero);
  }

  plateau.addEventListener("click", (e) => {
    const nom = e.target.closest("button")?.dataset.case;
    if (!nom || attente || jeu.isGameOver()) return;
    if (choisie && cibles.includes(nom)) return jouer(nom);
    const piece = jeu.get(nom);
    choisie = piece?.color === "w" && nom !== choisie ? nom : null;
    cibles = choisie ? jeu.moves({ square: nom, verbose: true }).map((c) => c.to) : [];
    if (choisie && !cibles.length) clairSortie.textContent = "Cette pièce ne peut pas bouger pour l’instant.";
    dessiner();
  });

  $("[data-reset]").addEventListener("click", () => {
    partie++;
    jeu = new window.Chess();
    choisie = null;
    cibles = [];
    dernier = [];
    attente = false;
    clairSortie.textContent = "Choisissez une pièce blanche, les cases possibles s’allument.";
    chiffreSortie.textContent = "Rien pour l’instant.";
    reponse.textContent = "En attente de votre coup.";
    dessiner();
  });
  dessiner();
}

// ---------- CI/CD : deux vrais déploiements rejoués ----------
async function cicd(demo) {
  const { DONNEES } = await import("./data.js");
  const $ = (s) => demo.querySelector(s);
  const chaine = $("[data-flow]");
  const sortie = $("[data-flow-log]");
  const horloge = $("[data-flow-clock]");
  const total = $("[data-flow-total]");
  const lancer = $("[data-run-play]");
  const choix = [...demo.querySelectorAll("[data-run-pick]")];
  const COLONNES = [["securite", "api", "front"], ["publier"], ["deployer-test"], ["deployer-prod"]];
  const minutes = (s) => `${Math.floor(s / 60)}:${deux(Math.floor(s % 60))}`;
  const duree = (s) => (s >= 60 ? `${Math.floor(s / 60)} min ${deux(s % 60)} s` : `${s} s`);
  let run = DONNEES.ci.ok;
  let image = 0;
  let taches = {};

  function preparer() {
    cancelAnimationFrame(image);
    taches = {};
    chaine.replaceChildren(
      ...COLONNES.map((ids) => {
        const colonne = creer("div", "chaine__col");
        for (const id of ids) {
          const t = run.jobs.find((j) => j.id === id);
          const e = creer("div", "tache");
          e.append(creer("b", "", t.name), creer("span", "", duree(t.d)));
          taches[id] = e;
          colonne.append(e);
        }
        return colonne;
      }),
    );
    const heure = new Date(run.date)
      .toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" })
      .replace(":", " h ");
    total.textContent = minutes(run.total);
    horloge.textContent = "0:00";
    sortie.textContent = `Déploiement de ${heure}, version ${run.sha}.`;
    lancer.disabled = false;
    lancer.textContent = "Lancer";
  }

  function montrer(t) {
    const lignes = [];
    for (const j of run.jobs) {
      const etat = t < j.s ? "" : t < j.s + j.d ? "court" : j.ok ? "bon" : "rate";
      taches[j.id].className = `tache ${etat}`;
      const pas = etat === "court" && j.steps.filter((s) => s.s <= t).pop();
      if (pas) lignes.push(`${j.name} : ${pas.n}`);
    }
    horloge.textContent = minutes(Math.min(t, run.total));
    if (lignes.length) sortie.textContent = lignes.join("\n");
  }

  lancer.addEventListener("click", () => {
    const vitesse = run.total / (calme ? 3 : 14);
    const depart = performance.now();
    lancer.disabled = true;
    lancer.textContent = "En cours…";
    const avancer = (maintenant) => {
      const t = ((maintenant - depart) / 1000) * vitesse;
      montrer(t);
      if (t < run.total) {
        image = requestAnimationFrame(avancer);
        return;
      }
      montrer(run.total + 1);
      lancer.disabled = false;
      lancer.textContent = "Rejouer";
      sortie.textContent = run.ok
        ? `En ligne après ${duree(run.total)}. Le dernier test confirme que l’application répond.`
        : `Arrêt : le dernier test a échoué en production.\n« ${run.error} »\nLa version suivante est passée.`;
    };
    image = requestAnimationFrame(avancer);
  });

  for (const b of choix) {
    b.addEventListener("click", () => {
      run = DONNEES.ci[b.dataset.runPick];
      choix.forEach((c) => c.setAttribute("aria-pressed", String(c === b)));
      preparer();
    });
  }
  preparer();
}

// ---------- Jurassique : composition d'un échantillon d'ADN ----------
function jurassique(demo) {
  const $ = (s) => demo.querySelector(s);
  const barres = [...demo.querySelectorAll("[data-dna-bars] > div")];
  const bouton = $("[data-dna]");
  const fichier = $("[data-dna-input]");
  const avis = $("[data-dna-msg]");
  let numero = 0;

  function analyser(nom, sequence, ignores) {
    const comptes = [..."ACGT"].map((base) => sequence.split(base).length - 1);
    const total = comptes.reduce((a, b) => a + b, 0);
    const maxi = Math.max(...comptes);
    barres.forEach((barre, i) => {
      barre.querySelector("i").style.setProperty("--v", comptes[i] / maxi);
      barre.querySelector("b").textContent = `${((comptes[i] * 100) / total).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;
    });
    $("[data-dna-file]").textContent = `${nom}, ${entier(total)} bases`;
    $("[data-dna-seq]").textContent = sequence.slice(0, 200) + (sequence.length > 200 ? "…" : "");
    avis.textContent = ignores ? `${entier(ignores)} caractères autres que A, C, G et T ont été ignorés.` : "";
  }

  bouton.addEventListener("click", () => {
    const poids = [..."ACGT"].map(() => 0.8 + Math.random() * 0.4);
    const somme = poids.reduce((a, b) => a + b, 0);
    let sequence = "";
    for (let i = 0; i < 1000; i++) {
      let x = Math.random() * somme;
      let k = 0;
      while (x > poids[k] && k < 3) x -= poids[k++];
      sequence += "ACGT"[k];
    }
    analyser(`echantillon_${deux(++numero)}.adn`, sequence, 0);
    bouton.textContent = "Analyser un autre échantillon";
  });

  fichier.addEventListener("change", async () => {
    const f = fichier.files[0];
    fichier.value = "";
    if (!f) return;
    if (f.size > 20 * 1024 * 1024) {
      avis.textContent = "Ce fichier dépasse 20 Mo. Essayez avec un fichier plus petit.";
      return;
    }
    const lignes = (await f.text()).split(/\r?\n/).filter((l) => !l.startsWith(">"));
    const texte = lignes.join("").replace(/\s/g, "").toUpperCase();
    const bases = texte.replace(/[^ACGT]/g, "");
    if (bases) analyser(f.name, bases, texte.length - bases.length);
    else avis.textContent = "Aucune base A, C, G ou T dans ce fichier. Essayez avec un fichier de séquence.";
  });
}

// ---------- Robot : courbe des tests ----------
async function bot(demo) {
  const { DONNEES } = await import("./data.js");
  const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  const svg = demo.querySelector("[data-chart-svg]");
  const bulle = demo.querySelector("[data-chart-tip]");
  const points = DONNEES.bot.curve;
  const debut = 2022;
  const finAxe = 2026.85;
  const bas = -20;
  const haut = 125;
  const G = 56;
  const D = 10;
  const H = 14;
  const B = 196;
  let W = 0;
  let trait, rond;
  let place = points.length - 1;
  let visible = false;
  const X = (v) => G + ((v - debut) / (finAxe - debut)) * (W - G - D);
  const Y = (v) => H + (1 - (v - bas) / (haut - bas)) * (B - H);

  demo.querySelector("[data-chart-aide]").textContent = matchMedia("(pointer: coarse)").matches
    ? "Glissez le doigt sur la courbe pour lire les valeurs."
    : "Survolez la courbe pour lire les valeurs.";
  svg.setAttribute("tabindex", "0");

  function ajouter(nom, attributs, texte) {
    const e = document.createElementNS("http://www.w3.org/2000/svg", nom);
    for (const [cle, valeur] of Object.entries(attributs)) e.setAttribute(cle, valeur);
    if (texte != null) e.textContent = texte;
    svg.append(e);
    return e;
  }

  // Dessiné à la taille réelle du cadre : les textes restent lisibles partout
  function dessiner() {
    W = Math.max(260, Math.round(svg.parentElement.clientWidth));
    svg.replaceChildren();
    svg.setAttribute("viewBox", `0 0 ${W} 226`);
    svg.setAttribute("height", 226);
    for (const v of [0, 40, 80, 120]) {
      ajouter("line", { x1: G, x2: W - D, y1: Y(v), y2: Y(v), class: "grille" });
      ajouter("text", { x: G - 9, y: Y(v) + 5, "text-anchor": "end" }, `${v ? "+" : ""}${v} R`);
    }
    for (const an of [2022, 2023, 2024, 2025, 2026]) ajouter("text", { x: X(an + 0.45), y: B + 24, "text-anchor": "middle" }, an);
    ajouter("path", { d: points.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(""), class: "ligne" });
    trait = ajouter("line", { y1: H, y2: B, class: "curseur", visibility: "hidden" });
    rond = ajouter("circle", { r: 5, class: "point", visibility: "hidden" });
    if (visible) lire(place);
  }

  function lire(i) {
    visible = true;
    place = Math.max(0, Math.min(points.length - 1, i));
    const [t, v] = points[place];
    const x = X(t);
    const y = Y(v);
    const an = Math.floor(t);
    trait.setAttribute("x1", x);
    trait.setAttribute("x2", x);
    rond.setAttribute("cx", x);
    rond.setAttribute("cy", y);
    [trait, rond].forEach((e) => e.setAttribute("visibility", "visible"));
    bulle.textContent = `${MOIS[Math.min(11, Math.floor((t - an) * 12))]} ${an}, trade ${place + 1} : ${v >= 0 ? "+" : "−"}${Math.abs(Math.round(v))} R`;
    bulle.hidden = false;
    const l = bulle.offsetWidth;
    bulle.style.transform = `translate(${Math.min(Math.max(x - l / 2, 0), W - l)}px, ${Math.max(y - 48, 0)}px)`;
  }

  function cacher() {
    visible = false;
    [trait, rond].forEach((e) => e.setAttribute("visibility", "hidden"));
    bulle.hidden = true;
  }

  svg.addEventListener("pointermove", (e) => {
    const cadre = svg.getBoundingClientRect();
    const t = debut + (((e.clientX - cadre.left) * (W / cadre.width) - G) / (W - G - D)) * (finAxe - debut);
    let proche = 0;
    points.forEach((p, i) => {
      if (Math.abs(p[0] - t) < Math.abs(points[proche][0] - t)) proche = i;
    });
    lire(proche);
  });
  svg.addEventListener("pointerleave", cacher);
  svg.addEventListener("focus", () => svg.matches(":focus-visible") && lire(place));
  svg.addEventListener("blur", cacher);
  svg.addEventListener("keydown", (e) => {
    const pas = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!pas) return;
    e.preventDefault();
    e.stopPropagation();
    lire(place + pas * (e.shiftKey ? 10 : 1));
  });
  dessiner();
  new ResizeObserver(() => Math.round(svg.parentElement.clientWidth) !== W && svg.parentElement.clientWidth && dessiner()).observe(
    svg.parentElement,
  );
}

export const demos = { portail, echecs, cicd, jurassique, bot };
