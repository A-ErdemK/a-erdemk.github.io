# a-erdemk.github.io

Mon portfolio, en ligne sur https://a-erdemk.github.io.

Chaque projet est un petit monde en 3D. On passe de l'un à l'autre avec la molette, le doigt ou le clavier, et une fiche donne le détail. C'est un site statique pour GitHub Pages : HTML, CSS, JavaScript et three.js, sans étape de build.

## Organisation

| Fichier | Rôle |
| --- | --- |
| `index.html` | Tout le contenu : les neuf étapes et les fiches |
| `assets/js/site.js` | La visite : gestes, clavier, fiches, légendes |
| `assets/js/ressort.js` | Le mouvement entre deux étapes |
| `assets/js/demos.js` | Les démos à essayer dans les fiches |
| `assets/js/data.js` | Les données réelles des démos |
| `assets/js/scene/atelier.js` | Le fil séparé où travaille la 3D |
| `assets/js/scene/moteur.js` | Le moteur : construction des mondes, images, finesse |
| `assets/js/scene/stage.js` | Le rendu : ombres, lissage, outils de géométrie |
| `assets/js/scene/matiere.js` | Les matières, le ciel et les nuages |
| `assets/js/scene/objets.js`, `voiture.js` | Les objets posés sur les mondes |
| `assets/js/scene/mondes.js` | La Terre, les sept mondes et la caméra |
| `assets/img/etapes/` | Une image fixe par étape, en version large et téléphone |

Les mondes sont construits en code, sans modèle 3D à télécharger. Toute la 3D tourne dans un Web Worker avec OffscreenCanvas : la page répond toujours, même pendant la construction. La Terre est prête en premier, les autres mondes se bâtissent ensuite, un petit morceau après chaque image. Si le navigateur ne permet pas ce fil séparé, le même moteur tourne dans la page. À l'arrivée, un court film de la Terre joue pendant que la 3D se prépare ; elle reprend ensuite à la même seconde et au même cadrage.

L'image est calculée à la définition réelle de l'écran, un peu moins pendant les déplacements si la carte graphique peine. L'image fixe de l'étape s'affiche pendant le chargement, ou à la place de la 3D si l'appareil n'a pas de quoi la dessiner. Sans JavaScript, la page se lit de haut en bas.

## Démos

- Portail Infra : trois rôles, un mot de passe chiffré en AES-256-CBC et déchiffré à la demande, un journal d'audit.
- Échecs en réseau : une partie contre le serveur, coups vérifiés par chess.js, clé échangée en ECDH et messages chiffrés en AES-GCM.
- Chaîne CI/CD : deux vrais déploiements GitHub Actions du 12 octobre 2026 rejoués en accéléré, un réussi et un en échec.
- Parc du Jurassique : composition d'un échantillon d'ADN tiré au hasard ou d'un fichier du visiteur.
- Robot de trading : la courbe des 301 trades du test sur données passées.

## Lancer en local

```bash
python -m http.server 8000
```

Puis ouvrir http://localhost:8000.

## Crédits

three.js (MIT), chess.js (BSD-2), police Archivo (OFL). Les licences sont à côté des fichiers. Les pièces d'échecs viennent du projet SAE 3.01.
