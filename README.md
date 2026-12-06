# NÉBULA: REBORN

Jeu d'action-aventure 3D à la troisième personne, conçu pour fonctionner sur PC et Android paysage, puis être distribué comme application Web **.MDC** dans GeniOS.

## Principes non négociables
- Les personnages sont chargés depuis de vrais fichiers **GLB** avec squelette et animations. Aucun personnage humanoïde n'est fabriqué avec des primitives JavaScript.
- Le jeu doit fonctionner hors ligne : dépendances JavaScript et modèles sont intégrés au paquet.
- Contrôles PC (clavier/souris) et Android (joystick tactile + boutons).
- Le paquet final est un ZIP renommé en `.MDC`, avec `manifest.txt` et `index.html`.
- Le dépôt GeniOS n'est pas modifié par ce projet.

## État du projet
**Milestone 0 — fondation jouable en cours.** Le dépôt est neuf. Cette première base met en place le moteur Three.js, le chargement obligatoire des modèles GLB, les contrôles multiplateformes et la fabrication automatisée du paquet MDC. Les modèles de démonstration de cette étape servent à valider le pipeline ; ils ne constituent pas encore la direction artistique finale.

## Développement local
```bash
npm install
npm run assets
npm run build
npm test
```
Puis servir le dossier `game/` avec un serveur HTTP local. Le fichier source `.MDC` est généré dans `dist/NebulaReborn.MDC`.

## Contrôles
- PC : WASD / flèches pour bouger, souris pour orienter la caméra, clic gauche ou Espace pour tirer.
- Android : paysage, joystick gauche pour bouger, glisser à droite pour orienter la caméra, boutons TIR et SAUT.

## Modèles et licences
Les fichiers GLB de validation sont récupérés depuis les dépôts publics Quaternius Toon Shooter Game Kit et Three.js. Les licences et attributions de chaque modèle doivent rester avec les fichiers et seront documentées dans `ASSET_CREDITS.md`. Ces modèles sont provisoires, en attendant les modèles finaux de qualité jeu.

## Structure
- `game/index.html` : interface et zone de rendu.
- `game/styles.css` : interface PC/mobile.
- `game/src/main.js` : scène, caméra, contrôles, animations et combat de prototype.
- `game/assets/characters/` : modèles GLB.
- `scripts/package.mjs` : création du paquet MDC.
- `.github/workflows/build.yml` : tests et compilation CI.

## Intégration GeniOS
Le runtime GeniOS documenté dans son dépôt utilise une application HTML/CSS/JavaScript dans un paquet ZIP renommé en `.MDC`, avec un manifeste texte. Le runtime WebView Linux est documenté ; la compatibilité avec le APK Android devra être vérifiée séparément dans le code Android réel avant de la déclarer acquise.
