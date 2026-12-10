import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';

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
 assert.match(s,/const enemyRoster=\[\s*\{id:'enemy-alien',pos:\[0,0,-27\]/,'un seul ennemi doit être déployé au départ');
 assert.match(s,/aiState:'chase',lastKnownPlayerPosition:player\.position\.clone\(\)/,'le premier ennemi doit attaquer immédiatement');
 assert.match(s,/pendingReinforcements\+=3/,'trois renforts doivent être programmés après chaque élimination');
 assert.match(s,/reinforcementBusy\|\|pendingReinforcements<=0/,'les renforts doivent arriver un par un');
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
 assert.match(s,/aggressiveSpeed=actor\.speed\*\(dist<16\?3\.05:2\.15\)/,'les monstres doivent foncer plus agressivement vers le joueur');
 assert.match(s,/spawnEnemyBolt\(actor\)/);
 assert.match(s,/CHARGE — /,'la charge ennemie doit afficher son type d’attaque');
 assert.match(s,/ATTAQUE — /);
 assert.match(s,/distance\/88/,'les projectiles doivent être visibles et ralentis');
 assert.match(s,/function terrainHeight/,'le relief doit être généré avec des hauteurs variables');
 assert.match(s,/const CHUNK_SIZE=160/,'le terrain est découpé en zones infinies');
 assert.match(s,/templates=new Map/);
 assert.match(s,/index<24\|\|index%3===0/);
 assert.match(s,/enemy-yeti/);
 assert.match(s,/enemy-skeleton/);
 assert.match(s,/function enemyCanSeePlayer/,'chaque ennemi doit utiliser son propre champ de vision');
 assert.match(s,/cachedCanSeePlayer/,'la détection des ennemis doit être temporisée pour économiser le processeur');
 assert.match(s,/function registerWorldOccluder\(/,'les grands modèles doivent masquer le joueur aux ennemis');
 assert.match(s,/sightRange:105/,'les ennemis doivent détecter le joueur à grande distance');
 assert.match(s,/sightFov:250/,'les ennemis doivent détecter le joueur avec un large champ directionnel');
 assert.match(s,/proximityRadius:7/,'les ennemis doivent détecter de près sans voir à travers les murs');
 assert.match(s,/investigationDuration:26/,'les ennemis doivent poursuivre longtemps la dernière position connue');
 assert.match(s,/actor.aiState==='search'/,'les ennemis doivent fouiller la dernière position connue avant d’abandonner');
 assert.match(s,/actor\.aiState==='investigate'/,'un ennemi perdant le joueur doit enquêter puis se calmer');
 assert.match(s,/raycaster\.far=maxDistance/,'les murs et bâtiments doivent bloquer la vision avec une distance bornée');
 assert.match(s,/spawnClock<=0/,'les vagues doivent continuer à apparaître au fil du temps');
 assert.match(a,/CC0/);
});

test('les abeilles géantes, objectifs, collisions et sauvegarde sont intégrés',async()=>{
 const s=await read('../game/src/main.js');
 const a=await read('../scripts/fetch-assets.mjs');
 const h=await read('../game/index.html');
 assert.match(s,/root\.scale\.setScalar\(2\.25\)/,'les abeilles doivent être nettement plus grandes');
 assert.match(s,/health:360,maxHealth:360/,'une abeille doit résister à de nombreux tirs de blaster');
 assert.match(s,/waveSpawnCount%4===0/,'les abeilles géantes doivent rejoindre progressivement les vagues');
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
 assert.match(s,/function chooseAttackAction\(actor\)/,'les monstres doivent choisir une vraie animation d’attaque du modèle');
 assert.match(s,/attack\.setLoop\(THREE\.LoopOnce,1\)/,'les attaques animées doivent jouer une seule fois');
 assert.match(s,/actor\.attackWindup/,'les dégâts doivent suivre le temps de préparation de l’animation');
 assert.match(s,/monster-dragon/,'un dragon animé doit rejoindre les ennemis');
 assert.match(s,/monster-slime/,'un monstre visqueux doit rejoindre les ennemis');
 assert.match(s,/monster-bat/,'une chauve-souris géante doit rejoindre les ennemis');
 assert.match(s,/const MAX_HEALTH=100/,'la santé maximale doit rester limitée');
 assert.match(s,/health=85/,'la partie commence avec une santé plus modérée');
 assert.match(s,/health\+35/,'les kits médicaux restaurent une quantité raisonnable de santé');
 assert.match(s,/Math\.random\(\)<\.38/,'les ennemis peuvent laisser tomber des kits médicaux');
 assert.match(s,/function getSupportHeight/,'le joueur peut prendre appui sur les surfaces 3D');
 assert.match(s,/worldCollisionMeshes/,'les collisions utilisent les maillages réels');
 assert.match(s,/toneMappingExposure=1\.16/,'l’exposition doit éclaircir davantage la scène');
 assert.match(s,/Math\.sin\(yaw\)\*cameraDistance/,'la caméra doit être réglable depuis le menu');
 assert.match(s,/player\.rotation\.y=yaw\+Math\.PI/,'le tir manuel doit toujours partir devant le personnage');
 assert.match(s,/new THREE\.CylinderGeometry\(\.025,\.09,\.82,8\)/,'les projectiles doivent laisser une traînée plasma lumineuse');
 assert.match(s,/p\.group\.scale\.setScalar/,'les projectiles doivent pulser pendant leur trajet');
 assert.match(s,/registerWorldCollisionMesh\(rocks\)/,'les rochers doivent utiliser leur maillage réel pour les collisions');
 assert.match(s,/Number\.isFinite\(c\.radius\)/,'les troncs doivent avoir une collision circulaire');
 assert.doesNotMatch(s,/findAimTarget\(15\)/,'viseur 30 metres');
 assert.match(await read('../game/index.html'),/id="crosshair"/,'le viseur doit apparaître automatiquement près des ennemis');

 assert.match(s,/playSfx\('walk'\)/,'la marche doit avoir un son');
 assert.match(s,/playSfx\('jump'\)/,'le saut doit avoir un son');
 assert.match(s,/playSfx\('shoot'\)/,'le tir doit avoir un son');
 assert.match(s,/playSfx\('dodge'\)/,'l’esquive doit avoir un son');
 assert.match(s,/function spawnDodgeWind\(/,'l’esquive doit générer un effet de vent qui suit le déplacement');
 assert.match(s,/const materialPalette=/,'les modèles sans texture ni couleur doivent recevoir une palette de secours');
 assert.match(s,/live>=4/,'le joueur ne doit affronter que quatre ennemis au maximum à la fois');
 assert.match(s,/reinforcementBusy\|\|pendingReinforcements<=0/,'les renforts doivent apparaître un par un');
 assert.match(s,/spawnRamp=Math\.min\(30,spawnRamp\+1\)/,'chaque ennemi éliminé doit accélérer les renforts');
 assert.match(s,/reinforcementSpawner\?\.\(\)/,'le chronomètre doit déclencher les vagues');
 assert.match(s,/async function spawnRiftBoss\(/,'un boss Titan doit apparaître lors des failles');
 assert.match(s,/health:2400,maxHealth:2400/,'le Titan doit avoir une barre de vie de boss');
 assert.match(s,/function updateCombatHud\(/,'le HUD doit afficher rang, XP et combo');
 assert.match(s,/killCombo>=10\?3:killCombo>=5\?2:1/,'les éliminations en série doivent augmenter le score');
 assert.match(s,/bossClock<=0&&!bossActive/,'les failles doivent déclencher les boss à intervalles');
 assert.match(s,/TITAN ABATTU/,'vaincre le boss doit donner une récompense');
 assert.match(a,/player-hazmat\.glb/,'le hazmat doit être téléchargé dans le paquet');
 assert.match(h,/id="crosshair"/,'le viseur doit exister dans le HUD');
 assert.match(s,/playerTorch/,'un éclairage directionnel doit suivre le joueur');
 assert.match(s,/for\(let i=0;i<375;i\+\+\)/,'la densité des arbres doit être fortement augmentée');
 assert.match(s,/materialVariants=new Map/,'les matériaux des modèles doivent être partagés pour limiter la RAM');
 assert.match(s,/collisionMin=id==='sci-room-large'\?2\.8:occluderMin/,'les collisions des petits maillages sont filtrées pour réduire les ralentissements');
 assert.match(s,/crosshair\.style\.display='block'/,'le viseur automatique doit apparaître près des ennemis');
 assert.match(s,/player-runner-female\.glb/,'une deuxième apparence alternative doit être incluse');
 assert.match(s,/player-hazmat\.glb/,'un personnage alternatif doit être inclus');
 assert.match(s,/const enemyRoster=\[\s*\{id:'enemy-alien',pos:\[0,0,-27\]/,'un seul ennemi 3D doit apparaître au démarrage');
 assert.match(s,/sightFov:250/,'les ennemis doivent avoir un large champ de vision directionnel');
 assert.match(s,/inventoryPanel/,'un sac à dos doit être accessible à côté du menu');
 assert.match(s,/function useInventory/,'le sac doit permettre d’utiliser les objets ramassés');
 assert.match(s,/cameraDistance/,'la distance de caméra doit être réglable');
 assert.match(s,/function spawnEnemyExplosion/,'les ennemis doivent exploser à leur mort');
 assert.match(s,/function addEnemyFireflies/,'les ennemis doivent être entourés de lucioles');
 assert.match(s,/jumpsRemaining=2/,'le joueur possède un double saut');
});

test('la carte forêt infinie est procédurale et le moteur Three.js est embarqué hors ligne',async()=>{
 const h=await read('../game/index.html');
 const source=await read('../game/src/main.js');
 const p=await read('../scripts/package.mjs');
 assert.ok(h.includes('./dist/game.js'),'le jeu doit charger son moteur local');
 assert.doesNotMatch(h,/https?:\/\//,'aucune bibliothèque distante ne doit être chargée par la page');
 assert.ok(source.includes('function perlin2('),'le relief doit utiliser un bruit continu de type Perlin');
 assert.ok(source.includes('function fbm('),'le terrain doit combiner plusieurs échelles de relief');
 assert.ok(source.includes('const treeCount=isTouch?10:18'),'les chunks doivent générer des arbres adaptés au mobile et au PC');
 assert.ok(source.includes('fernCount=isTouch?28:52'),'le sous-bois doit contenir des fougères');
 assert.ok(source.includes('new THREE.FogExp2'),'la forêt doit conserver une atmosphère sombre et brumeuse');
 assert.ok(p.includes('bundle:true'),'Three.js doit être intégré dans le bundle final');
});


test('l’éclairage, les lucioles et les optimisations de la forêt sont actifs',async()=>{
 const source=await read('../game/src/main.js');
 assert.ok(source.includes('new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw))'),'la lampe du joueur doit éclairer devant lui');
 assert.ok(source.includes('new THREE.FogExp2(0x202d2c,isTouch ? 0.00225 : 0.00195)'),'la forêt doit être légèrement plus claire');
 assert.ok(source.includes('new THREE.Points(fireflyGeo'),'des lucioles néon doivent être réparties dans les chunks');
 assert.ok(source.includes('worldColliderGrid=new Map'),'les collisions doivent être réparties dans une grille spatiale');
 assert.ok(source.includes('nearbyWorldColliders(position.x,position.z,radius+1)'),'le joueur et les ennemis ne doivent tester que les collisions proches');
 assert.ok(source.includes('Array.from({length:isTouch?2:4},worker)'),'les modèles lourds doivent être chargés avec une concurrence limitée');
 assert.ok(source.includes('index<24||index%3===0'),'le mobile doit charger moins de modèles décoratifs');
 assert.ok(source.includes('flankPhase'),'les ennemis doivent varier leur trajectoire pendant la poursuite');
});


test('le modèle 3D n°79 est allégé et les raycasts utilisent une grille spatiale',async()=>{
 const source=await read('../game/src/main.js');
 const start=source.indexOf('const worldAssets=['),end=source.indexOf('\n];',start);
 const assets=source.slice(start,end);
 const entries=[...assets.matchAll(/\['([^']+)',\s*\[([^\]]+)\],\s*([\d.]+)\]/g)];
 assert.equal(entries[78]?.[1],'sci-room-large','le modèle 79 correspond au grand module spatial');
 assert.ok(source.includes("if(id==='sci-room-large'){model.updateMatrixWorld(true);"),'le modèle 79 doit être allégé avant son ajout à la scène');
 assert.ok(source.includes("o.receiveShadow=!isTouch&&id!=='sci-room-large'"),'le modèle 79 ne doit pas recevoir les ombres coûteuses');
 assert.ok(source.includes("id==='sci-room-large'?(isTouch?2.4:1.35)"),'les petits éléments du modèle 79 ne doivent pas devenir des obstacles de raycast');
 assert.ok(source.includes('const worldOccluderGrid=new Map()'),'les obstacles visuels doivent être indexés spatialement');
 assert.ok(source.includes('function intersectWorldOccluders('),'les tirs et la vision doivent interroger uniquement les obstacles sur leur secteur');
 assert.doesNotMatch(source,/intersectObjects\(worldOccluders/,'aucun raycast ne doit parcourir tous les obstacles du monde');
});


test('le Titan de la faille apparaît devant le joueur avec un portail lumineux',async()=>{
 const source=await read('../game/src/main.js');
 assert.ok(source.includes('let bossClock=28,bossSpawnPending=false'),'le Titan doit arriver assez tôt');
 assert.ok(source.includes('const forward=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw))'),'le Titan doit apparaître dans le champ avant du joueur');
 assert.ok(source.includes("loadActor('./assets/world/monster-dragon.glb',spawnPosition,10.5)"),'le modèle du Titan doit être chargé à une taille visible');
 assert.ok(source.includes('addEnemyFireflies(actor.root)'),'le Titan doit être entouré de lumières');
 assert.ok(source.includes('new THREE.PointLight(0xff315d'),'le Titan doit avoir une aura lumineuse rouge');
 assert.ok(source.includes('new THREE.TorusGeometry(4.2,.16,10,48)'),'un portail de faille visible doit accompagner le Titan');
 assert.ok(source.includes('new THREE.HemisphereLight(0xb9d7ed,0x354a32,1.08)'),'la lumière ambiante doit éclaircir la forêt');
 assert.ok(source.includes('new THREE.SpotLight(0xffedcf,isTouch?76:88,43'),'la lampe du joueur doit éclairer plus loin et plus fort');
 assert.ok(source.includes('hand?-.055:1.12'),'le modèle 3D doit être décalé de la paume pour éviter de se confondre avec la main');
 assert.ok(source.includes('renderer.toneMappingExposure=1.16'),'l’exposition générale doit être renforcée');
});

test('tous les GLB distribués embarquent leurs textures pour WebView Android hors ligne',async()=>{
 const root=new URL('../game/assets/',import.meta.url);
 async function collect(dir){
  const entries=await readdir(dir,{withFileTypes:true});const files=[];
  for(const entry of entries){const full=new URL(entry.name+(entry.isDirectory()?'/':''),dir);if(entry.isDirectory())files.push(...await collect(full));else if(entry.name.toLowerCase().endsWith('.glb'))files.push(full);}
  return files;
 }
 const files=await collect(root);assert.ok(files.length>=20,'le catalogue GLB doit être présent');
 for(const file of files){
  const b=await readFile(file);assert.equal(b.toString('ascii',0,4),'glTF',String(file));
  let offset=12,doc=null;
  while(offset+8<=b.length){const length=b.readUInt32LE(offset),type=b.readUInt32LE(offset+4);offset+=8;if(offset+length>b.length)throw new Error('Chunk GLB tronqué : '+file);if(type===0x4e4f534a){doc=JSON.parse(b.toString('utf8',offset,offset+length).replace(/[\\0 ]+$/,''));break;}offset+=length;}
  assert.ok(doc,'JSON GLB manquant : '+file);
  for(const image of doc.images||[])assert.ok(!image.uri||/^(data:|blob:)/i.test(image.uri),'Texture externe non embarquée : '+file+' -> '+image.uri);
 }
});
