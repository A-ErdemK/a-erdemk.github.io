// Le fil séparé : toute la 3D travaille ici, la page reste libre de répondre.
// Les modules sont nommés d'un bloc pour être téléchargés ensemble.
import "../../vendor/three/three.module.min.js";
import "../../vendor/three/postprocessing/UnrealBloomPass.js";
import "../../vendor/three/utils/BufferGeometryUtils.js";
import "./stage.js";
import "./matiere.js";
import "./objets.js";
import "./voiture.js";
import "./mondes.js";
import { demarrer } from "./moteur.js";

let moteur = null;
let avant = []; // les ordres arrivés pendant la préparation

self.onmessage = async ({ data }) => {
  if (data.type !== "depart") return moteur ? moteur.recevoir(data) : avant.push(data);
  try {
    moteur = await demarrer(data.canvas, data, (m) => self.postMessage(m));
    avant.forEach((m) => moteur.recevoir(m));
    avant = null;
    const boucle = (t) => {
      requestAnimationFrame(boucle);
      moteur.image(t);
    };
    requestAnimationFrame(boucle);
  } catch (e) {
    self.postMessage({ type: "echec", raison: String(e?.stack || e) });
  }
};
