import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read=p=>readFile(new URL(p,import.meta.url),'utf8');

test('le manifeste déclare un point d’entrée HTML valide',async()=>{
 const m=await read('../manifest.txt');
 assert.match(m,/^TYPE=web$/m);
 assert.match(m,/^ENTRYPOINT=index\.html$/m);
});
test('le jeu charge le soldat Quaternius et les modèles GLB',async()=>{
 const s=await read('../game/src/main.js');
 assert.match(s,/GLTFLoader/);
 assert.match(s,/player\.glb/);
 assert.match(s,/enemyRoster/);
 assert.match(s,/assets\/weapons\/blaster\.glb/);
 assert.match(s,/function resetInputs/);
 assert.match(s,/lostpointercapture/);
 assert.match(s,/function playAction\(next,actor='player',owner=null\)/);
 assert.match(s,/animations/);
 assert.doesNotMatch(s,/new THREE\.(?:BoxGeometry|CapsuleGeometry)\(/);
});
test('les contrôles tactiles et PC sont présents',async()=>{
 const h=await read('../game/index.html');
 assert.match(h,/id="minimap"/);
 const s=await read('../game/src/main.js');
 for(const id of ['joystick','look-pad','shoot','jump','reload','dodge','weapon'])assert.ok(h.includes('id="'+id+'"'));
 assert.match(s,/KeyW/);assert.match(s,/pointermove/);assert.match(s,/pointerdown/);
});
test('les deux modèles distribués sont des GLB valides',async()=>{
 for(const name of ['player','enemy']){
  const b=await readFile(new URL('../game/assets/characters/'+name+'.glb',import.meta.url));
  assert.equal(b.toString('ascii',0,4),'glTF',name+' doit être un GLB valide');
  assert.equal(b.readUInt32LE(4),2,name+' doit être glTF 2.0');
  const jsonLength=b.readUInt32LE(12);
  const doc=JSON.parse(b.toString('utf8',20,20+jsonLength).replace(/\0+$/,''));
  if(name==='player')assert.ok(doc.meshes?.length>0,'le soldat doit contenir un vrai maillage 3D');
 }
});

test('le paquet exige une arme 3D hors-ligne',async()=>{
 const p=await read('../scripts/package.mjs');
 const a=await read('../scripts/fetch-assets.mjs');
 assert.match(p,/assets\/weapons\/blaster\.glb/);
 assert.match(a,/k-blaster-blaster-a\.glb/);
});

test('le catalogue embarque un monde 3D varié, des armes et des créatures',async()=>{
 const a=await read('../scripts/fetch-assets.mjs');
 const s=await read('../game/src/main.js');
 assert.match(a,/const worldModels=/);
 assert.match(a,/enemy-alien/);
 assert.match(a,/weapon-rifle/);
 assert.match(a,/sci-gate-lasers/);
 assert.match(a,/sci-hangar/);
 assert.match(a,/monster-dragon/);
 assert.match(s,/sci-spaceship-a/);
 assert.match(s,/enemyRoster/);
 assert.match(s,/enemyActors/);

 assert.match(s,/weaponSpecs/);
 assert.match(s,/spawnPickups/);
 assert.match(s,/spawnEnemyDrop/);
 assert.match(s,/function reload/);
 assert.match(s,/function dodge/);
 assert.match(s,/spawnEnemyBolt/);
 assert.match(s,/updateEnemyBolts/);
 assert.match(s,/unlockedWeapons/);
 assert.match(s,/function cycleWeapon/);
 assert.match(s,/unlockedWeapons\.add\(p\.weapon\)/,'une arme ramassée doit être déverrouillée');
 assert.match(s,/async function selectWeaponVisual/,'chaque arme débloquée doit avoir son modèle 3D visible');
 assert.ok(s.includes("defeatedEnemies+'/'+enemyActors.length"),'le compteur de mission doit utiliser le nombre réel d’ennemis');
 assert.match(s,/const CHUNK_SIZE=160/);
 assert.match(s,/function buildBiomes/);
 assert.match(s,/Forêt boréale/);
 assert.match(s,/Canyon rouge/);
 assert.match(s,/Complexe orbital/);
 assert.match(s,/function updateInfiniteWorld/);
 assert.match(s,/const idle=chooseAction\(actions,\['idle','stand','breath'\]\)/);
 assert.match(s,/function spawnEnemyImpact/);
 assert.match(s,/idle_shoot/,'le joueur doit utiliser l’animation de tir à l’arrêt');
 assert.match(s,/run_shoot/,'le joueur doit utiliser l’animation de tir en déplacement');
 assert.match(s,/function findAimTarget/,'la visée doit rechercher automatiquement une cible');
 assert.match(s,/distance>=nearestDistance/,'la cible automatique doit être l’ennemi visible le plus proche');
 assert.match(s,/function getActorAimPoint/,'la visée doit viser le centre du corps ennemi');
 assert.match(s,/crosshair\.style\.left=sx\+'px'/,'le viseur doit se déplacer visuellement sur la cible');
 assert.match(s,/function aimWeaponAt/,'le modèle 3D de l’arme doit pivoter vers la cible');
 assert.match(s,/weaponAimWorldQ\.setFromUnitVectors/,'le canon de l’arme doit être aligné avec la direction de visée');
 assert.match(s,/muzzleFlash\.getWorldPosition\(origin\)/,'le projectile doit partir de la bouche réelle de l’arme');
 assert.match(s,/function updateAimAssist/,'l’assistance de visée doit rester active');
 const aimBlock=s.slice(s.indexOf('function updateAimAssist'),s.indexOf('function aimWeaponAt'));
 assert.doesNotMatch(aimBlock,/camera\.quaternion\.slerp|aimHelper\.lookAt/,'l’assistance de visée ne doit jamais faire pivoter brutalement la caméra');
 assert.match(aimBlock,/crosshair\.style\.left=sx\+'px'/,'le viseur doit continuer à suivre visuellement la cible');
 assert.match(s,/camera\.position\.lerp\(desired/,'la caméra doit conserver son suivi doux derrière le joueur');
 assert.match(s,/findAimTarget\(30\)/,'la visée automatique doit atteindre 30 mètres');
 assert.match(s,/raycaster\.far=420/,'le tir manuel conserve sa portée longue');
 assert.match(s,/∞ MUNITIONS/,'les munitions doivent être illimitées');
 assert.match(s,/enemySeeds\.flatMap/,'les créatures initiales sont déployées par biome');
 assert.match(s,/length:1/,'le déploiement initial reste léger avant les renforts progressifs');
 assert.match(s,/function spawnReinforcement/,'les renforts doivent apparaître progressivement');
 assert.match(s,/function createBeeEnemy/,'les abeilles géantes doivent être générées en 3D sans fichier externe');
 assert.match(s,/enemy-bee/,'les abeilles géantes doivent être des ennemis actifs');
 assert.match(s,/spawnSites/,'les renforts doivent provenir de plusieurs zones de la carte');
 assert.match(s,/mission-menu-button/,'un bouton menu doit ouvrir les missions');
 assert.match(s,/SURVIE/,'le menu doit proposer des missions');
 assert.match(s,/function resolveWorldCollision/,'les objets solides doivent bloquer le joueur');
 assert.match(s,/function moveWithCollision/,'les déplacements doivent être sous-divisés pour éviter de traverser les objets');
 assert.match(s,/worldOccluders\.push/,'les obstacles doivent aussi bloquer les tirs');
 assert.match(s,/function drawMinimap/,'la mini-carte doit montrer le voisinage et les ennemis');
 assert.match(s,/shootHeld\)fire\(\)/,'le tir doit fonctionner en continu tant que le bouton est maintenu');
 assert.match(s,/triggerShootAnimation/,'le tir doit déclencher une animation dédiée');
 assert.match(s,/colorSpace=THREE\.SRGBColorSpace/,'les textures GLB doivent conserver leurs couleurs originales');
 assert.match(s,/\['car-sedan',\[14,0,-25\],3\.1\]/,'la petite voiture doit être agrandie');
 assert.match(s,/worldColliders\.push/,'les obstacles du monde doivent être enregistrés');
 assert.match(s,/aggressiveSpeed=actor\.speed\*\(dist<16\?2\.65:1\.65\)/,'les monstres doivent foncer vers le joueur');
 assert.match(s,/spawnEnemyBolt\(actor\)/);
 assert.match(s,/CHARGE AGRESSIVE/);
 assert.match(s,/ATTAQUE — /);
 assert.match(s,/distance\/88/,'les projectiles doivent être visibles et ralentis');
 assert.match(s,/function terrainHeight/,'le relief doit être généré avec des hauteurs variables');
 assert.match(s,/const CHUNK_SIZE=160/,'le terrain est découpé en zones infinies');
 assert.match(s,/templates=new Map/);
 assert.match(s,/index%7!==0/);
 assert.match(s,/enemy-yeti/);
 assert.match(s,/enemy-skeleton/);
 assert.match(s,/function enemyCanSeePlayer/,'chaque ennemi doit utiliser son propre champ de vision');
 assert.match(s,/sightRange:30/,'la vision frontale doit atteindre 30 mètres');
 assert.match(s,/sightFov:110/,'la vision frontale doit être limitée par un angle');
 assert.match(s,/proximityRadius:4\.2/,'une petite zone de proximité doit détecter les joueurs proches');
 assert.match(s,/investigationDuration:4\.5/,'un ennemi doit rechercher brièvement la dernière position connue');
 assert.match(s,/actor\.aiState==='investigate'/,'un ennemi perdant le joueur doit enquêter puis se calmer');
 assert.match(s,/raycaster\.far=length/,'les murs et bâtiments doivent bloquer la vision');
 assert.match(s,/spawnClock<=0/,'les vagues doivent continuer à apparaître au fil du temps');
 assert.match(a,/CC0/);
});

test('les abeilles géantes, objectifs, collisions et sauvegarde sont intégrés',async()=>{
 const s=await read('../game/src/main.js');
 assert.match(s,/root\.scale\.setScalar\(2\.25\)/,'les abeilles doivent être nettement plus grandes');
 assert.match(s,/health:260,maxHealth:260/,'une abeille doit résister à de nombreux tirs de blaster');
 assert.match(s,/waveSpawnCount%2===0/,'les essaims doivent apparaître plus fréquemment');
 assert.match(s,/PIQÛRE DE L’ABEILLE GÉANTE/,'les abeilles doivent effectuer une attaque de piqûre');
 assert.match(s,/function makeObjectLabel/,'les objets du monde doivent recevoir un numéro visible');
 assert.match(s,/INDEX DES OBJETS 3D/,'un index doit permettre de signaler les objets par numéro');
 assert.match(s,/mission-objective/,'chaque mission doit afficher son objectif et sa progression');
 assert.match(s,/function showGameOver/,'une fin de partie doit apparaître à zéro PV');
 assert.match(s,/SAVE_KEY/,'la progression doit être sauvegardée localement');
 assert.match(s,/localStorage\.setItem/,'la sauvegarde doit être écrite sur l’appareil');
 assert.match(s,/tree-procedural/,'les arbres générés doivent aussi bloquer le joueur');
 assert.match(s,/function resolveWorldCollision/,'les déplacements doivent vérifier les collisions du monde');
 assert.match(s,/mapCtx\.fillText\('PV '/,'la mini-carte doit afficher les points de vie');
 assert.match(s,/function ensureAudio\(/,'les effets sonores doivent initialiser Web Audio après une interaction');
 assert.match(s,/function playSfx\(kind,position=null\)/,'le moteur audio doit gérer des effets localisés');
 for(const sound of ['menuOpen','menuClose','menuSelect','uiClick','monsterGrowl','monsterStep','monsterAttack','monsterHit','monsterDeath','beeBuzz','beeAttack','enemyProjectile','playerHurt','pickup','missionComplete','gameOver'])assert.ok(s.includes("kind==='"+sound+"'"),'effet sonore manquant : '+sound);
 assert.match(s,/playSfx\('monsterAttack',actor\.root\.position\)/,'les attaques des monstres doivent être sonorisées');
 assert.match(s,/playSfx\('beeAttack',actor\.root\.position\)/,'les piqûres des abeilles doivent avoir un son dédié');
 assert.match(s,/playSfx\('monsterStep',actor\.root\.position\)/,'les déplacements des monstres doivent être sonorisés');
 assert.match(s,/playSfx\(menuPanel\.hidden\?'menuClose':'menuOpen'\)/,'l’ouverture et la fermeture des menus doivent avoir un son');
 assert.match(s,/playSfx\('missionComplete'/,'la réussite d’une mission doit avoir un son');
 assert.match(s,/playSfx\('playerHurt'/,'les dégâts reçus doivent avoir un son');

 assert.match(s,/0x7c39ff/,'projectiles neon');
 assert.match(s,/function buildTerrainChunk/,'chunks terrain infini');
 assert.match(s,/weapon.getWorldQuaternion\(weaponAimWorldQ\)/,'tir axe canon');
 assert.doesNotMatch(s,/findAimTarget\(15\)/,'viseur 30 metres');
 assert.doesNotMatch(await read('../game/index.html'),/id="crosshair"/,'plus retire');

 assert.match(s,/playSfx\('walk'\)/,'la marche doit avoir un son');
 assert.match(s,/playSfx\('jump'\)/,'le saut doit avoir un son');
 assert.match(s,/playSfx\('shoot'\)/,'le tir doit avoir un son');
 assert.match(s,/playSfx\('dodge'\)/,'l’esquive doit avoir un son');
 assert.match(s,/function spawnDodgeWind\(/,'l’esquive doit générer un effet de vent qui suit le déplacement');
 assert.match(s,/const materialPalette=/,'les modèles sans texture ni couleur doivent recevoir une palette de secours');
 assert.match(s,/const maxLive=isTouch\?48:72/,'le nombre maximal d’ennemis doit augmenter selon les capacités de l’appareil');
 assert.match(s,/const batch=Math\.min\(maxLive-live/,'les vagues doivent grossir progressivement');
 assert.match(s,/spawnRamp=Math\.min\(30,spawnRamp\+1\)/,'chaque ennemi éliminé doit accélérer les renforts');
 assert.match(s,/reinforcementSpawner\?\.\(\)/,'le chronomètre doit déclencher les vagues');
});
