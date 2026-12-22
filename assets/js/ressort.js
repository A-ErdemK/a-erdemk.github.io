// Le mouvement entre deux étapes : un ressort amorti. Le doigt est suivi de près, le reste arrive en douceur.
export function ressort(place, vise, dt, doigt) {
  const w = doigt ? 13 : 4.5;
  const n = Math.max(1, Math.ceil(dt / 0.012));
  for (let k = 0; k < n; k++) {
    place.v += ((w * w * (vise - place.x) - 2 * w * place.v) * dt) / n;
    place.x += (place.v * dt) / n;
  }
  if (Math.abs(vise - place.x) < 0.0008 && Math.abs(place.v) < 0.003) {
    place.x = vise;
    place.v = 0;
  }
}
