import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { InfiniteWorld } from './infinite-world.js';

const canvas=document.querySelector('#game-canvas');
const boot=document.querySelector('#boot');
const status=document.querySelector('#boot-status');
const hud=document.querySelector('#hud');
const fatal=document.querySelector('#fatal');
const fatalText=document.querySelector('#fatal-text');
const characterMenu=document.querySelector('#character-menu');
let xonoticCatalog={player:null,enemies:[]};
let selectedCharacter='default';
const message=document.querySelector('#message');
const isTouch=matchMedia('(pointer: coarse)').matches||navigator.maxTouchPoints>0||('ontouchstart' in window)||/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
document.documentElement.classList.toggle('touch-device',isTouch);
function requestLandscape(){
 try{
  const orientation=screen.orientation;
  if(orientation&&typeof orientation.lock==='function'){
   const result=orientation.lock('landscape');
   if(result&&typeof result.catch==='function')result.catch(()=>{});
  }
 }catch(error){console.debug('[NÉBULA] Verrouillage paysage confié au conteneur Android.',error);}
}
const clock=new THREE.Clock();
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x91b8d0);
scene.fog=new THREE.Fog(0x91b8d0,90,430);
const camera=new THREE.PerspectiveCamera(65,innerWidth/innerHeight,.1,760);
const renderer=new THREE.WebGLRenderer({canvas,antialias:!isTouch,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,isTouch?1.35:1.8));
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=!isTouch;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.18;
scene.add(new THREE.HemisphereLight(0xc9eaff,0x34404b,2.1));
const sun=new THREE.DirectionalLight(0xffe4c1,3.0);
sun.position.set(-35,65,25);sun.castShadow=!isTouch;sun.shadow.mapSize.set(1024,1024);scene.add(sun);

const worldPosition=document.querySelector('#world-position');
const worldChunk=document.querySelector('#world-chunk');
const worldChunkCount=document.querySelector('#world-chunks');
const infiniteWorld=new InfiniteWorld(THREE,scene,isTouch,stats=>{
 if(worldPosition)worldPosition.textContent='X '+stats.x.toFixed(1)+' · Z '+stats.z.toFixed(1);
 if(worldChunk)worldChunk.textContent=stats.chunkX+', '+stats.chunkZ+' · '+stats.biome;
 if(worldChunkCount)worldChunkCount.textContent=String(stats.count);
});
const arena=new THREE.Group();scene.add(arena);
for(let i=0;i<88;i++){
 const angle=i/88*Math.PI*2,r=286+(i%4)*4;
 const h=8+(i*17%19),w=5+(i*7%8);
 const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(1,0),new THREE.MeshStandardMaterial({color:i%3===0?0x586b72:0x687a70,roughness:1}));
 rock.position.set(Math.cos(angle)*r,h/2-1,Math.sin(angle)*r);rock.scale.set(w,h,w);rock.rotation.set(i*.31,i*.71,i*.19);rock.castShadow=true;arena.add(rock);
}
const glow=new THREE.PointLight(0x47caff,24,38);glow.position.set(0,5,-12);scene.add(glow);
const loader=new GLTFLoader();
const mixers=[];
const worldColliders=[];
const worldOccluders=[];
const actorAssetCache=new Map();
let aimTarget=null,shootHeld=false;
const aimHelper=new THREE.Object3D();
const weaponAimAxis=new THREE.Vector3(0,0,-1);
const weaponAimWorldQ=new THREE.Quaternion();
const weaponParentWorldQ=new THREE.Quaternion();
const weaponAimDirection=new THREE.Vector3();
const aimScreenPoint=new THREE.Vector3();

const worldAssets=[
 ['tree-oak',[-22,0,-24],1.8],['tree-pine',[20,0,-30],1.7],['tree-autumn',[-30,0,18],1.6],
 ['bush',[-12,0,-18],1.8],['rock-large',[18,0,-16],2.2],['rock-small',[-18,0,10],1.8],
 ['cliff',[30,0,24],3.2],['grass-patch',[6,0,-8],2.5],
 ['city-building-a',[-48,0,-42],3.4],['city-building-b',[48,0,-46],3.2],
 ['city-building-c',[52,0,38],3.5],['industrial-building',[-52,0,40],3.2],
 ['factory',[0,0,-72],3.8],['barricade',[-8,0,-10],1.8],['wall',[10,0,-12],1.6],
 ['street-light',[-14,0,-20],2.0],['car-sedan',[14,0,-25],3.1],['car-suv',[-20,0,28],2.8],
 ['car-police',[32,0,8],2.8],['truck',[-34,0,-6],2.5],['survival-barrel',[8,0,-14],1.2],
 ['crate',[-10,0,-15],1.2],['military-fence',[0,0,-38],2.4],['signpost',[12,0,12],1.2],
 ['sci-gate-lasers',[88,0,-54],10],['sci-room-large',[102,0,-54],17],['sci-corridor',[91,0,-38],11],
 ['sci-corridor-corner',[104,0,-38],9],['sci-hangar',[88,0,-88],27],['sci-generator',[75,0,-58],3.5],
 ['sci-wireless-machine',[112,0,-72],3],['sci-barrels',[78,0,-42],3.4],['sci-computer',[101,0,-64],2.5],
 ['sci-turret',[118,0,-46],3.2],['sci-crate',[72,0,-76],3.5],['sci-alien',[95,0,-24],2.5],
 ['sci-astronaut',[110,0,-24],2.2],['sci-spaceship-a',[85,0,-108],9],['sci-spaceship-b',[110,0,-104],8],
 ['sci-miner-craft',[65,0,-102],7],['sci-meteor',[-88,0,-82],8],['sci-monorail',[-104,0,-58],12],
 ['tower-a',[-88,0,-52],17],['factory-robot-arm',[-78,0,-32],4],['zombie-prop',[-98,0,-28],2.2],
 ['monster-dragon',[-112,0,-78],4.5],['monster-slime',[-92,0,-16],2],['monster-bat',[-112,0,-12],2.2],
 ['cactus-tall',[78,0,72],3.5],['palm-tree',[95,0,78],5],['waterfall-rock',[112,0,52],9],
 ['road-bridge',[-100,0,82],14],['street-light-double',[82,0,28],3.5],['workbench',[-78,0,62],3],
 // Forêt boréale au nord-ouest
 ['tree-pine',[-180,0,-190],3.2],['tree-oak',[-220,0,-150],3],['tree-pine',[-250,0,-210],3.4],['tree-autumn',[-165,0,-235],3],
 ['bush',[-195,0,-175],2.8],['rock-large',[-240,0,-130],4],['cliff',[-270,0,-190],6],['grass-patch',[-180,0,-260],4],
 // Désert et canyon au sud-est
 ['cactus-tall',[190,0,185],5],['cactus-tall',[245,0,220],4.5],['palm-tree',[215,0,265],6],['rock-large',[270,0,165],5],
 ['rock-small',[180,0,240],3],['waterfall-rock',[260,0,270],11],['road-bridge',[170,0,290],18],
 // Zone urbaine abandonnée au sud-ouest
 ['city-building-a',[-190,0,165],4.5],['city-building-b',[-245,0,195],4.2],['industrial-building',[-275,0,250],4],
 ['car-police',[-180,0,220],1.8],['truck',[-225,0,260],2],['street-light-double',[-260,0,145],4],
 ['barricade',[-205,0,185],2.5],['military-fence',[-245,0,235],3],
 // Complexe spatial à l'est
 ['sci-hangar',[205,0,-180],34],['sci-room-large',[265,0,-200],20],['sci-corridor',[230,0,-130],13],
 ['sci-gate-lasers',[285,0,-160],12],['sci-spaceship-a',[200,0,-255],11],['sci-spaceship-b',[270,0,-265],10],
 ['sci-miner-craft',[175,0,-220],8],['sci-generator',[245,0,-120],4],['sci-turret',[290,0,-220],4],
 ['sci-computer',[215,0,-145],3],['sci-barrels',[275,0,-115],4],['sci-crate',[190,0,-115],4],
 // Avant-poste industriel et créatures
 ['factory',[-30,0,255],4.8],['tower-a',[45,0,270],20],['factory-robot-arm',[80,0,235],5],
 ['monster-dragon',[-75,0,260],5.5],['monster-slime',[5,0,290],2.5],['monster-bat',[-115,0,220],2.5],
 ['zombie-prop',[-55,0,205],2.5],['workbench',[95,0,255],3.5],
 // Densification des biomes avec les vrais modèles GLB déjà catalogués
 ['tree-pine',[-150,0,-175],3.1],['tree-pine',[-175,0,-220],3.4],['tree-oak',[-245,0,-235],3.2],['tree-autumn',[-225,0,-265],3],['bush',[-165,0,-145],3],['bush',[-235,0,-175],3.2],['grass-patch',[-195,0,-225],4.2],['rock-large',[-155,0,-250],4.5],['rock-large',[-275,0,-145],4.8],['cliff',[-285,0,-235],7],
 ['cactus-tall',[165,0,205],4.2],['cactus-tall',[265,0,245],4.8],['palm-tree',[245,0,175],5.5],['palm-tree',[185,0,275],5.2],['rock-large',[285,0,235],5.4],['rock-small',[245,0,285],3.4],['waterfall-rock',[280,0,195],10],
 ['city-building-a',[-165,0,190],4.1],['city-building-b',[-255,0,155],4.6],['city-building-c',[-225,0,245],4.2],['industrial-building',[-285,0,205],4.8],['car-sedan',[-195,0,250],1.8],['car-suv',[-255,0,275],1.9],['truck',[-175,0,145],2],['street-light',[-245,0,125],4],['street-light-double',[-190,0,275],4],['barricade',[-270,0,180],2.8],['military-fence',[-205,0,285],3.2],
 ['sci-room-large',[185,0,-165],19],['sci-room-large',[285,0,-245],18],['sci-corridor',[245,0,-175],14],['sci-corridor-corner',[190,0,-235],11],['sci-gate-lasers',[275,0,-190],13],['sci-generator',[225,0,-245],4.5],['sci-wireless-machine',[285,0,-120],3.5],['sci-turret',[175,0,-145],4],['sci-barrels',[260,0,-275],4.2],['sci-crate',[190,0,-285],4],['sci-computer',[285,0,-285],3.2],['sci-meteor',[165,0,-275],8],
 ['factory',[-95,0,245],4.2],['factory',[-5,0,285],4.5],['tower-a',[80,0,285],22],['factory-robot-arm',[105,0,235],5.5],['workbench',[-105,0,285],3.5],['survival-barrel',[35,0,235],2],['crate',[65,0,245],2]
];
function buildBiomes(){
 const zones=[
  {name:'Forêt boréale',x:-205,z:-205,r:105,color:0x344f43,opacity:.48},
  {name:'Canyon rouge',x:220,z:215,r:110,color:0x9a603c,opacity:.42},
  {name:'Quartier abandonné',x:-215,z:205,r:105,color:0x555b60,opacity:.45},
  {name:'Complexe orbital',x:230,z:-205,r:110,color:0x263c5b,opacity:.55},
  {name:'Terres industrielles',x:20,z:260,r:95,color:0x4c554f,opacity:.45}
 ];
 for(const z of zones){
  const disc=new THREE.Mesh(new THREE.CircleGeometry(z.r,96),new THREE.MeshStandardMaterial({color:z.color,roughness:1,transparent:true,opacity:z.opacity}));
  disc.rotation.x=-Math.PI/2;disc.position.set(z.x,-.075,z.z);scene.add(disc);
  const rim=new THREE.Mesh(new THREE.RingGeometry(z.r*.88,z.r,96),new THREE.MeshBasicMaterial({color:z.color,transparent:true,opacity:.42,side:THREE.DoubleSide}));rim.rotation.x=-Math.PI/2;rim.position.set(z.x,-.068,z.z);scene.add(rim);
 }
 const water=new THREE.Mesh(new THREE.PlaneGeometry(112,88,24,20),new THREE.MeshStandardMaterial({color:0x167e9e,roughness:.2,metalness:.16,transparent:true,opacity:.88}));
 water.rotation.x=-Math.PI/2;water.position.set(175,-.045,70);scene.add(water);
 const lakeRing=new THREE.Mesh(new THREE.RingGeometry(48,57,80),new THREE.MeshBasicMaterial({color:0x65d9f2,transparent:true,opacity:.55,side:THREE.DoubleSide}));lakeRing.rotation.x=-Math.PI/2;lakeRing.position.set(175,-.035,70);scene.add(lakeRing);
 const roadMat=new THREE.MeshStandardMaterial({color:0x343b40,roughness:.95});
 for(const [x,z,length,rotation] of [[-100,0,440,Math.PI/2],[30,-90,360,0],[0,170,400,Math.PI/2]]){
  const road=new THREE.Mesh(new THREE.PlaneGeometry(10,length),roadMat);road.rotation.x=-Math.PI/2;road.rotation.z=rotation;road.position.set(x,.012,z);scene.add(road);
 }
}
async function loadWorld(){
 const selected=worldAssets.filter((_,i)=>!isTouch||i%7!==0);
 const templates=new Map();
 await Promise.all(selected.map(async([id,pos,scale])=>{
  try{
   let templatePromise=templates.get(id);
   if(!templatePromise){templatePromise=loadGLB('./assets/world/'+id+'.glb').then(g=>g.scene);templates.set(id,templatePromise);}
   const template=await templatePromise;
   const model=template.clone(true);
   const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());
   const max=Math.max(size.x,size.y,size.z)||1;
   model.scale.setScalar(scale*1.7/max);
   model.position.set(pos[0],infiniteWorld.getHeight(pos[0],pos[2]),pos[2]);
   model.traverse(o=>{if(o.isMesh){o.castShadow=!isTouch;o.receiveShadow=true;const mats=Array.isArray(o.material)?o.material:[o.material];for(const mat of mats){if(mat){for(const key of ['map','emissiveMap'])if(mat[key])mat[key].colorSpace=THREE.SRGBColorSpace;mat.needsUpdate=true;}}}});
   scene.add(model);
   if(!/(tree|bush|grass|palm|cactus|meteor|bat|alien|astronaut|spaceship|craft|monorail|robot-arm|waterfall)/i.test(id)){
    model.traverse(o=>{if(o.isMesh)worldOccluders.push(o);});
    const box=new THREE.Box3().setFromObject(model),size=box.getSize(new THREE.Vector3());
    if(size.x>.65&&size.z>.65&&size.x<55&&size.z<55)worldColliders.push({minX:box.min.x,maxX:box.max.x,minZ:box.min.z,maxZ:box.max.z,id});
   }
  }catch(error){console.warn('Asset décor ignoré :',id,error);}
 }));
}

let player=null,playerMixer=null,playerActions={},activePlayerAction=null,activeEnemyAction=null,weapon=null,muzzleFlash=null,weaponSocket=null;
const weaponModels=new Map();
const enemyActors=[];const activeProjectiles=[];let defeatedEnemies=0;
let yaw=0,pitch=.12,health=100,verticalVelocity=0,onGround=true,lastShotAt=0,shotCooldown=.28,shootTimer=0;
const keys=new Set(),move={x:0,y:0},cameraDrag={active:false,x:0,y:0};
const raycaster=new THREE.Raycaster();
// Équipement, butin et ressources
const weaponSpecs={
 blaster:{label:'BLASTER',damage:34,rate:.28,mag:24,reserve:120,model:'blaster'},
 rifle:{label:'FUSIL',damage:22,rate:.12,mag:36,reserve:180,model:'weapon-rifle'},
 shotgun:{label:'FUSIL À POMPE',damage:13,rate:.72,mag:8,reserve:48,model:'weapon-shotgun',pellets:6},
 pistol:{label:'PISTOLET',damage:28,rate:.38,mag:15,reserve:90,model:'weapon-pistol'}
};
let currentWeapon='blaster',ammo=24,reserveAmmo=120,reloading=false,reloadTimer=0,dodgeTimer=0,dodgeCooldown=0;
const unlockedWeapons=new Set(['blaster']);
const weaponOrder=['blaster','rifle','shotgun','pistol'];
const pickups=[],enemyBolts=[];
let pickupCount=0;
function updateAmmoHud(){
 const el=document.querySelector('#ammo-text');if(el)el.textContent=weaponSpecs[currentWeapon].label+'  ∞ MUNITIONS';
}
async function spawnPickups(){
 const defs=[
  {id:'weapon-rifle',type:'weapon',weapon:'rifle',pos:[3,0,-5]},
  {id:'weapon-shotgun',type:'weapon',weapon:'shotgun',pos:[-4,0,-13]},
  {id:'weapon-pistol',type:'weapon',weapon:'pistol',pos:[5,0,-25]},
  {id:'crate',type:'ammo',pos:[-5,0,-7]},
  {id:'survival-barrel',type:'med',pos:[7,0,-11]},
  {id:'sci-crate',type:'ammo',pos:[-2,0,-20]}
 ];
 for(const d of defs){
  try{
   const gltf=await loadGLB('./assets/world/'+d.id+'.glb'),model=gltf.scene;
   const box=new THREE.Box3().setFromObject(model),size=box.getSize(new THREE.Vector3());
   model.scale.setScalar((d.type==='weapon'?.9:1.15)/Math.max(size.x,size.y,size.z,0.001));
   model.position.set(d.pos[0],infiniteWorld.getHeight(d.pos[0],d.pos[2])+.25,d.pos[2]);
   model.traverse(o=>{if(o.isMesh){o.castShadow=!isTouch;o.receiveShadow=true;}});
   scene.add(model);
   const marker=new THREE.Mesh(new THREE.TorusGeometry(.58,.035,6,24),new THREE.MeshBasicMaterial({color:d.type==='weapon'?0x48dfff:d.type==='med'?0x49ff9c:0xffc45b}));
   marker.rotation.x=Math.PI/2;marker.position.set(d.pos[0],infiniteWorld.getHeight(d.pos[0],d.pos[2])+.08,d.pos[2]);scene.add(marker);
   pickups.push({...d,model,marker,baseY:model.position.y,phase:Math.random()*6.28});
  }catch(e){console.warn('Butin non chargé',d.id,e);}
 }
}
function spawnEnemyDrop(position){
 const med=Math.random()<.28;
 const model=new THREE.Group();
 const orb=new THREE.Mesh(new THREE.SphereGeometry(.22,12,10),new THREE.MeshBasicMaterial({color:med?0x39ff9a:0xffc45b}));
 const ring=new THREE.Mesh(new THREE.TorusGeometry(.34,.025,6,20),new THREE.MeshBasicMaterial({color:med?0x39ff9a:0xffc45b}));
 ring.rotation.x=Math.PI/2;model.add(orb,ring);model.position.copy(position);model.position.y=infiniteWorld.getHeight(position.x,position.z)+.35;scene.add(model);
 const marker=new THREE.Mesh(new THREE.TorusGeometry(.55,.025,6,20),new THREE.MeshBasicMaterial({color:med?0x39ff9a:0xffc45b}));
 marker.rotation.x=Math.PI/2;marker.position.set(position.x,infiniteWorld.getHeight(position.x,position.z)+.07,position.z);scene.add(marker);
 pickups.push({id:'enemy-drop',type:med?'med':'ammo',model,marker,baseY:.35,phase:Math.random()*6.28});
}
function collectPickups(dt){
 for(let i=pickups.length-1;i>=0;i--){
  const p=pickups[i];p.phase+=dt*2;p.model.position.y=p.baseY+Math.sin(p.phase)*.12;p.marker.rotation.z+=dt*.7;
  if(player.position.distanceTo(p.model.position)>1.65)continue;
  if(p.type==='weapon'){
   unlockedWeapons.add(p.weapon);
   equip(p.weapon);
   const spec=weaponSpecs[currentWeapon];ammo=spec.mag;reserveAmmo=spec.reserve;
   message.textContent='ARME RÉCUPÉRÉE : '+spec.label+' — touche 1/2/3/4 ou ARME pour changer';
  }else if(p.type==='ammo'){
   reserveAmmo+=currentWeapon==='shotgun'?12:48;message.textContent='MUNITIONS RÉCUPÉRÉES : +'+(currentWeapon==='shotgun'?12:48);
  }else{
   health=Math.min(100,health+35);message.textContent='KIT MÉDICAL : santé restaurée';
   document.querySelector('#health-fill').style.width=health+'%';document.querySelector('#health-text').textContent=health+'%';
  }
  scene.remove(p.model);scene.remove(p.marker);pickups.splice(i,1);pickupCount++;
  updateAmmoHud();
 }
}
function reload(){
 message.textContent='MUNITIONS ILLIMITÉES — aucun rechargement nécessaire';
}
function dodge(){
 if(dodgeCooldown>0||!player||!onGround)return;
 const v=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
 if(direction.lengthSq()>.01)v.copy(direction).normalize();
 moveWithCollision(player.position,v.clone().multiplyScalar(3.2),.58);dodgeTimer=.32;dodgeCooldown=1.15;
}
function spawnEnemyBolt(actor){
 const start=actor.root.position.clone().add(new THREE.Vector3(0,1.05,0));
 const target=player.position.clone().add(new THREE.Vector3(0,.9,0));
 const delta=target.sub(start),distance=delta.length();
 const mesh=new THREE.Mesh(new THREE.SphereGeometry(.22,12,10),new THREE.MeshBasicMaterial({color:0xff315f}));
 const halo=new THREE.Mesh(new THREE.SphereGeometry(.38,10,8),new THREE.MeshBasicMaterial({color:0xff164f,transparent:true,opacity:.42}));mesh.add(halo);
 mesh.position.copy(start);scene.add(mesh);
 const trail=new THREE.Mesh(new THREE.CylinderGeometry(.035,.12,.9,8),new THREE.MeshBasicMaterial({color:0xff4f78,transparent:true,opacity:.8}));trail.position.copy(start);scene.add(trail);
 enemyBolts.push({mesh,trail,velocity:delta.normalize().multiplyScalar(actor.id==='enemy-alien'?13:10),life:Math.min(4,distance/8+1)});
}
function updateEnemyBolts(dt){
 for(let i=enemyBolts.length-1;i>=0;i--){
  const b=enemyBolts[i];b.life-=dt;b.mesh.position.addScaledVector(b.velocity,dt);if(b.trail){b.trail.position.copy(b.mesh.position);b.trail.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),b.velocity.clone().normalize());}
  if(b.mesh.position.distanceTo(player.position.clone().add(new THREE.Vector3(0,.9,0)))<.85){
   if(dodgeTimer<=0)health=Math.max(0,health-12);
   document.querySelector('#health-fill').style.width=health+'%';document.querySelector('#health-text').textContent=health+'%';
   message.textContent=dodgeTimer>0?'ESQUIVE RÉUSSIE !':'PROJECTILE ENNEMI — -12 PV';b.life=0;
  }
  if(b.life<=0){scene.remove(b.mesh);scene.remove(b.trail);b.mesh.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});b.trail?.geometry.dispose();b.trail?.material.dispose();enemyBolts.splice(i,1);}
 }
}

const forward=new THREE.Vector3(),right=new THREE.Vector3(),direction=new THREE.Vector3();
const temp=new THREE.Vector3();

function setStatus(text){status.textContent=text;}
function fail(error){boot.hidden=true;fatal.hidden=false;fatalText.textContent=String(error?.message||error);console.error(error);}
function chooseAction(actions,names){
 for(const n of names){const key=Object.keys(actions).find(k=>k.toLowerCase().includes(n));if(key)return actions[key];}
 return null;
}
function setActorMotion(actions,moving,actor='player',owner=null){
 const idle=chooseAction(actions,['idle','stand','breath']);
 const locomotion=chooseAction(actions,moving?(actor==='player'?['run','walk','run_gun']:['run','walk']):['idle','stand','breath']);
 const fallback=moving&&Object.keys(actions).length===1?Object.values(actions)[0]:null;
 const wanted=moving?(locomotion||fallback):idle;
 if(actor==='enemy'){
  if(wanted&&owner){if(owner.activeAction!==wanted){wanted.reset().fadeIn(.18);owner.activeAction?.fadeOut(.18);owner.activeAction=wanted;}wanted.play();return;}
  if(owner?.activeAction){owner.activeAction.fadeOut(.12);owner.activeAction=null;}
  return;
 }
 if(wanted){playAction(wanted,'player');return;}
 if(activePlayerAction){activePlayerAction.fadeOut(.12);activePlayerAction=null;}
 if(playerMixer)playerMixer.stopAllAction();
}
function findHandBone(root){
 const bones=[];root.traverse(o=>{if(o.isBone)bones.push(o);});
 const patterns=[/(right|r)[_ .:-]*(hand|wrist)/i,/(hand|wrist)[_ .:-]*(right|r)/i,/mixamorig[:_ .-]*right[:_ .-]*hand/i,/hand[._-]?r$/i,/rhand$/i,/lowerarm[._ -]?r$/i];
 for(const pattern of patterns){const found=bones.find(b=>pattern.test(b.name));if(found)return found;}
 return null;
}
function playAction(next,actor='player',owner=null){
 if(!next)return;
 if(actor==='enemy'&&owner){
  if(next!==owner.activeAction){next.reset().fadeIn(.18);owner.activeAction?.fadeOut(.18);owner.activeAction=next;}
  next.play();return;
 }
 if(next===activePlayerAction)return;
 next.reset().fadeIn(.18);activePlayerAction?.fadeOut(.18);next.play();activePlayerAction=next;
}
function xhrArrayBuffer(url){
 return new Promise((resolve,reject)=>{
  const request=new XMLHttpRequest();
  request.open('GET',url,true);request.responseType='arraybuffer';
  request.onload=()=>{
   if((request.status===200||request.status===0)&&request.response&&request.response.byteLength){
    resolve({buffer:request.response,mime:request.getResponseHeader('content-type')||''});
   }else reject(new Error('Ressource locale inaccessible ('+request.status+') : '+url));
  };
  request.onerror=()=>reject(new Error('Lecture XHR locale impossible : '+url));
  request.send();
 });
}
function bytesToBase64(bytes){
 let binary='';
 for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,Math.min(i+0x8000,bytes.length)));
 return btoa(binary);
}
function resourceMime(url,header){
 if(header&&header.includes('/'))return header.split(';')[0];
 const ext=(url.split(/[?#]/)[0].split('.').pop()||'').toLowerCase();
 return ({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',ktx2:'image/ktx2',bin:'application/octet-stream'}[ext]||'application/octet-stream');
}
async function inlineGLBResources(buffer,basePath){
 const view=new DataView(buffer);
 if(view.byteLength<20||view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2)return buffer;
 const jsonLength=view.getUint32(12,true),jsonType=view.getUint32(16,true);
 if(jsonType!==0x4e4f534a||jsonLength<2||20+jsonLength>view.byteLength)return buffer;
 const decoder=new TextDecoder();
 const documentJSON=JSON.parse(decoder.decode(new Uint8Array(buffer,20,jsonLength)).replace(/[\\u0000\\s]+$/,''));
 const resources=[];
 for(const item of [...(documentJSON.images||[]),...(documentJSON.buffers||[])]){
  if(!item.uri||/^(data:|blob:)/i.test(item.uri))continue;
  const url=new URL(item.uri,basePath).href;
  resources.push((async()=>{
   const result=await xhrArrayBuffer(url);
   const mime=resourceMime(url,result.mime);
   item.uri='data:'+mime+';base64,'+bytesToBase64(new Uint8Array(result.buffer));
  })());
 }
 if(!resources.length)return buffer;
 await Promise.all(resources);
 const jsonBytes=new TextEncoder().encode(JSON.stringify(documentJSON));
 const paddedJsonLength=(jsonBytes.length+3)&~3;
 const trailingOffset=20+jsonLength;
 const trailingLength=buffer.byteLength-trailingOffset;
 const output=new ArrayBuffer(12+8+paddedJsonLength+trailingLength);
 const outView=new DataView(output);
 outView.setUint32(0,0x46546c67,true);outView.setUint32(4,2,true);outView.setUint32(8,output.byteLength,true);
 outView.setUint32(12,paddedJsonLength,true);outView.setUint32(16,0x4e4f534a,true);
 const outBytes=new Uint8Array(output);
 outBytes.set(jsonBytes,20);outBytes.fill(0x20,20+jsonBytes.length,20+paddedJsonLength);
 outBytes.set(new Uint8Array(buffer,trailingOffset,trailingLength),20+paddedJsonLength);
 return output;
}
function loadGLB(url){
 return new Promise((resolve,reject)=>{
  const absoluteURL=new URL(url,document.baseURI).href;
  const basePath=absoluteURL.slice(0,absoluteURL.lastIndexOf('/')+1);
  xhrArrayBuffer(absoluteURL).then(async result=>{
   try{
    const safeBuffer=await inlineGLBResources(result.buffer,basePath);
    loader.parse(safeBuffer,basePath,resolve,reject);
   }catch(error){reject(error);}
  }).catch(error=>reject(new Error('Impossible de lire le modèle GLB et ses textures locales : '+absoluteURL+' — '+error.message)));
 });
}
function loadXonoticCatalog(){return new Promise(resolve=>{const xhr=new XMLHttpRequest();xhr.open('GET','./assets/xonotic/catalog.json',true);xhr.onload=()=>{try{resolve(xhr.status===200?JSON.parse(xhr.responseText):{player:null,enemies:[]});}catch{resolve({player:null,enemies:[]});}};xhr.onerror=()=>resolve({player:null,enemies:[]});xhr.send();});}
function loadActor(url,position,targetHeight){
 let cached=actorAssetCache.get(url);
 if(!cached){cached=loadGLB(url);actorAssetCache.set(url,cached);}
 return cached.then(g=>{
  const root=cloneSkeleton(g.scene);root.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(root),size=bounds.getSize(new THREE.Vector3());
  root.scale.multiplyScalar(targetHeight/Math.max(size.y,.001));root.position.copy(position);
  root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;if(o.material){o.material.side=THREE.FrontSide;}}});
  scene.add(root);
  const mixer=new THREE.AnimationMixer(root),actions={};
  for(const clip of g.animations){actions[clip.name]=mixer.clipAction(clip);}
  mixers.push(mixer);return {root,mixer,actions,clips:g.animations.map(c=>c.name)};
 });
}
async function switchPlayerCharacter(url,label){
 if(!player||!url)return;
 try{
  const position=player.position.clone(),oldPlayer=player;
  const next=await loadActor(url,position,1.85);
  if(weapon?.parent)weapon.parent.remove(weapon);
  scene.remove(oldPlayer);player=next.root;playerMixer=next.mixer;playerActions=next.actions;
  const hand=findHandBone(player);weaponSocket=hand||player;
  if(weapon){weaponSocket.add(weapon);const forearm=!!hand&&/lowerarm/i.test(hand.name);weapon.position.set(0,hand?(forearm?-.28:0):1.12,hand?(forearm?.015:0):-.35);weapon.rotation.set(-Math.PI/2,0,Math.PI/2);weapon.userData.basePosition=weapon.position.clone();weapon.userData.baseQuaternion=weapon.quaternion.clone();weapon.updateMatrixWorld(true);}
  setActorMotion(playerActions,false,'player');message.textContent='PERSONNAGE ÉQUIPÉ : '+label;
 }catch(error){message.textContent='Personnage Xonotic indisponible';console.warn(error);}
}
async function start(character='default'){
 requestLandscape();
 try{
  characterMenu.hidden=true;boot.hidden=false;
  setStatus('Chargement du personnage 3D…');
  const chosenUrl=character==='xonotic'&&xonoticCatalog.player?'./assets/xonotic/player.glb':'./assets/characters/player.glb';
  const p=await loadActor(chosenUrl,new THREE.Vector3(0,0,0),1.85);
  player=p.root;player.position.y=infiniteWorld.getHeight(player.position.x,player.position.z);playerMixer=p.mixer;playerActions=p.actions;
  setStatus('Équipement de l’arme…');
  const gun=await loadGLB('./assets/weapons/blaster.glb');weapon=gun.scene;
  const weaponBounds=new THREE.Box3().setFromObject(weapon),weaponSize=weaponBounds.getSize(new THREE.Vector3());
  const weaponLength=Math.max(weaponSize.x,weaponSize.y,weaponSize.z);
  weapon.scale.setScalar(.58/Math.max(weaponLength,.001));
  const hand=findHandBone(player);
  weaponSocket=hand||player;
  weaponSocket.add(weapon);
  const forearm=!!hand&&/lowerarm/i.test(hand.name);
  weapon.position.set(0,hand?(forearm?-.28:0):1.12,hand?(forearm?.015:0):-.35);
  weapon.rotation.set(-Math.PI/2,0,Math.PI/2);
  weapon.userData.basePosition=weapon.position.clone();weapon.userData.baseQuaternion=weapon.quaternion.clone();weapon.userData.recoil=0;
  weapon.visible=true;
  weaponModels.set('blaster',weapon);
  console.info('[NÉBULA] Arme attachée via',hand?.name||'socket de secours du personnage');
  weapon.updateMatrixWorld(true);
  muzzleFlash=new THREE.Mesh(new THREE.SphereGeometry(.035,8,8),new THREE.MeshStandardMaterial({color:0xffd36a,emissive:0xff9a20,emissiveIntensity:2,roughness:.35,metalness:.05}));
  muzzleFlash.position.set(0,0,-.30);muzzleFlash.visible=false;weapon.add(muzzleFlash);weapon.userData.muzzleFlash=muzzleFlash;
  if(!p.clips.length)console.warn('[NÉBULA] Le modèle soldat ne fournit pas de clips d’animation intégrés.');
  setActorMotion(playerActions,false,'player');
  setStatus('Génération du monde infini par chunks…');
  infiniteWorld.update(player.position,0);
  await loadWorld();
  setStatus('Placement des armes et du ravitaillement…');
  await spawnPickups();
  if(xonoticCatalog.player){const button=document.querySelector('#character');if(button){button.hidden=false;button.addEventListener('pointerdown',e=>{e.preventDefault();void switchPlayerCharacter('./assets/xonotic/player.glb','XONOTIC');});}window.addEventListener('keydown',e=>{if(e.code==='KeyC'&&!e.repeat)void switchPlayerCharacter('./assets/xonotic/player.glb','XONOTIC');});}
  setStatus('Déploiement des adversaires…');
  const enemySeeds=[
   {id:'enemy-alien',pos:[-9,0,-17],height:1.9,speed:1.55,hp:100},
   {id:'enemy-demon',pos:[9,0,-22],height:2.15,speed:1.45,hp:120},
   {id:'enemy-orc',pos:[0,0,-31],height:2.05,speed:1.35,hp:140},
   {id:'enemy-alien',pos:[-205,0,-190],height:1.9,speed:1.55,hp:110},
   {id:'enemy-demon',pos:[220,0,210],height:2.15,speed:1.5,hp:145},
   {id:'enemy-orc',pos:[-215,0,205],height:2.05,speed:1.4,hp:155},
   {id:'enemy-yeti',pos:[230,0,-205],height:2.35,speed:1.35,hp:180},
   {id:'enemy-skeleton',pos:[20,0,260],height:1.95,speed:1.65,hp:95},
   ...xonoticCatalog.enemies.slice(0,4).map((model,i)=>({id:'xonotic-'+i,asset:'./assets/xonotic/'+model.file,pos:[-18+i*12,0,-45-i*4],height:1.9+(i%2)*.25,speed:1.45+i*.08,hp:105+i*12}))
  ];
  const enemyRoster=enemySeeds.flatMap((seed,index)=>Array.from({length:seed.asset?5:10},(_,n)=>{
   const angle=(n/10)*Math.PI*2+index*.37,radius=n===0?0:5+(n%3)*3.4;
   return {...seed,pos:[seed.pos[0]+Math.cos(angle)*radius,0,seed.pos[2]+Math.sin(angle)*radius],hp:seed.hp+(n%4)*8,alertRadius:90};
  }));
  setStatus('Déploiement de '+enemyRoster.length+' créatures agressives…');
  const actors=await Promise.all(enemyRoster.map(spec=>loadActor('./assets/world/'+(spec.asset||spec.id+'.glb'),new THREE.Vector3(...spec.pos),spec.height)));
  actors.forEach((actor,i)=>{
   const spec=enemyRoster[i],enemyActor={...actor,id:spec.id,health:spec.hp,maxHealth:spec.hp,speed:spec.speed,sightRange:34,sightFov:110,proximityRadius:4.2,investigationDuration:4.5,aiState:'idle',lastKnownPlayerPosition:null,investigationTimer:0,attackCooldown:.5+Math.random()*.9,activeAction:null,rushTimer:0};
   enemyActors.push(enemyActor);setActorMotion(actor.actions,false,'enemy',enemyActor);
  });
  camera.position.set(0,4.5,8);camera.lookAt(0,1.2,0);
  boot.hidden=true;hud.hidden=false;
  message.textContent='MISSION 01 — Éliminer les '+enemyActors.length+' créatures hostiles dans les cinq biomes';
  updateAmmoHud();
  animate();
 }catch(err){fail(new Error('Impossible de charger les vrais modèles GLB. '+err.message));}
}
function getActorAimPoint(actor){
 return actor.root.position.clone().add(new THREE.Vector3(0,actor.id==='enemy-yeti'?1.35:1.05,0));
}
function findAimTarget(maxRange=420){
 if(!player||!enemyActors.length)return null;
 const live=enemyActors.filter(a=>a.health>0&&a.root.visible);
 let nearest=null,nearestDistance=Infinity;
 for(const actor of live){
  const center=getActorAimPoint(actor);
  const distance=player.position.distanceTo(center);
  if(distance<.5||distance>maxRange||distance>=nearestDistance)continue;
  const to=center.clone().sub(camera.position);
  const cameraDistance=to.length();
  if(cameraDistance<.5)continue;
  raycaster.set(camera.position,to.normalize());raycaster.far=cameraDistance;
  const blockers=worldOccluders.length?raycaster.intersectObjects(worldOccluders,false):[];
  if(blockers.length&&blockers[0].distance<cameraDistance-.8)continue;
  nearest={actor,center,distance:cameraDistance,playerDistance:distance};
  nearestDistance=distance;
 }
 return nearest;
}
function updateAimAssist(dt){
 aimTarget=findAimTarget(15);
 const crosshair=document.querySelector('#crosshair');
 if(aimTarget){
  // L'assistance de visée ne doit jamais piloter la caméra : elle reste contrôlée
  // uniquement par yaw/pitch et le suivi doux du joueur dans updatePlayer().
  if(shootHeld||shootTimer>0){
   const dx=aimTarget.center.x-player.position.x,dz=aimTarget.center.z-player.position.z;
   const desiredYaw=Math.atan2(dx,dz);
   let delta=((desiredYaw-player.rotation.y+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;
   player.rotation.y+=delta*(1-Math.exp(-dt*12));
  }
  camera.updateMatrixWorld(true);
  aimScreenPoint.copy(aimTarget.center).project(camera);
  const sx=THREE.MathUtils.clamp((aimScreenPoint.x*.5+.5)*innerWidth,18,innerWidth-18);
  const sy=THREE.MathUtils.clamp((-aimScreenPoint.y*.5+.5)*innerHeight,18,innerHeight-18);
  if(crosshair){crosshair.style.left=sx+'px';crosshair.style.top=sy+'px';crosshair.classList.add('locked');}
 }else if(crosshair){
  crosshair.style.left='50%';crosshair.style.top='50%';crosshair.classList.remove('locked');
 }
 aimWeaponAt(aimTarget?.center||null,dt);
}
function aimWeaponAt(target,dt){
 if(!weapon||!weapon.parent)return;
 if(weapon.userData.basePosition){
  weapon.userData.recoil=Math.max(0,(weapon.userData.recoil||0)*Math.exp(-dt*15));
  weapon.position.copy(weapon.userData.basePosition);
  weapon.position.z+=(weapon.userData.recoil||0);
 }
 if(!target){weapon.quaternion.slerp(weapon.userData.baseQuaternion||weapon.quaternion,1-Math.exp(-dt*10));return;}
 weapon.updateWorldMatrix(true,false);
 const muzzle=new THREE.Vector3();
 if(muzzleFlash)muzzleFlash.getWorldPosition(muzzle);else weapon.getWorldPosition(muzzle);
 weaponAimDirection.copy(target).sub(muzzle).normalize();
 weapon.parent.getWorldQuaternion(weaponParentWorldQ);
 weaponAimWorldQ.setFromUnitVectors(weaponAimAxis,weaponAimDirection);
 weapon.quaternion.copy(weaponParentWorldQ.invert().multiply(weaponAimWorldQ));
 weapon.updateWorldMatrix(true,false);
}
function triggerShootAnimation(moving){
 const names=moving?['run_shoot','walk_shoot','idle_shoot']:['idle_shoot','walk_shoot','run_shoot'];
 const action=chooseAction(playerActions,names);
 if(action&&(action!==activePlayerAction||!action.isRunning())){action.reset();action.setEffectiveWeight(1);action.fadeIn(.06);action.play();activePlayerAction=action;}
 if(weapon)weapon.userData.recoil=Math.min(.18,(weapon.userData.recoil||0)+.075);
}
function fire(){
 const spec=weaponSpecs[currentWeapon];
 const now=performance.now();if(!player||now-lastShotAt<spec.rate)return;lastShotAt=now;shootTimer=.5;updateAmmoHud();
 const assistedTarget=findAimTarget(15);aimTarget=assistedTarget;
 const liveEnemies=enemyActors.filter(a=>a.health>0&&a.root.visible);
 if(assistedTarget){aimWeaponAt(assistedTarget.center,0);player.rotation.y=Math.atan2(assistedTarget.center.x-player.position.x,assistedTarget.center.z-player.position.z);}
 triggerShootAnimation(direction.lengthSq()>.02);
 weapon?.updateWorldMatrix(true,false);
 const origin=new THREE.Vector3();
 if(muzzleFlash)muzzleFlash.getWorldPosition(origin);else if(weapon)weapon.getWorldPosition(origin);else origin.copy(player.position).add(new THREE.Vector3(0,1.35,0));
 const aim=new THREE.Vector3();
 if(assistedTarget)aim.copy(assistedTarget.center).sub(origin).normalize();else camera.getWorldDirection(aim);
 if(muzzleFlash){muzzleFlash.visible=true;setTimeout(()=>{if(muzzleFlash)muzzleFlash.visible=false;},110);}
 const flashLight=new THREE.PointLight(0x65dfff,5,4);flashLight.position.copy(origin);scene.add(flashLight);setTimeout(()=>scene.remove(flashLight),85);
 raycaster.set(origin,aim);raycaster.far=420;
 const targets=liveEnemies.length?raycaster.intersectObjects(liveEnemies.map(a=>a.root),true):[];
 const blockers=worldOccluders.length?raycaster.intersectObjects(worldOccluders,false):[];
 const nearestTarget=targets[0]||null,nearestBlocker=blockers[0]||null;
 const rayHit=nearestTarget&&(!nearestBlocker||nearestTarget.distance<nearestBlocker.distance)?liveEnemies.find(a=>{let o=nearestTarget.object;while(o){if(o===a.root)return true;o=o.parent;}return false;}):null;
 const assistedShotDistance=assistedTarget?origin.distanceTo(assistedTarget.center):Infinity;
 const assistedVisible=assistedTarget&&(!nearestBlocker||nearestBlocker.distance>=assistedShotDistance-.8);
 const hit=assistedVisible?assistedTarget.actor:rayHit;
 const end=hit?(assistedVisible?assistedTarget.center:nearestTarget.point):nearestBlocker?nearestBlocker.point:origin.clone().addScaledVector(aim,420);
 const travel=end.clone().sub(origin),distance=travel.length();
 const group=new THREE.Group();
 const core=new THREE.Mesh(new THREE.SphereGeometry(.12,12,10),new THREE.MeshBasicMaterial({color:0xffffff}));
 const halo=new THREE.Mesh(new THREE.SphereGeometry(.25,10,8),new THREE.MeshBasicMaterial({color:0x25bfff,transparent:true,opacity:.72}));
 group.add(core,halo);group.position.copy(origin);scene.add(group);
 activeProjectiles.push({group,origin:origin.clone(),travel,duration:Math.max(.08,Math.min(1.6,distance/260)),elapsed:0});
 const beamGeometry=new THREE.BufferGeometry().setFromPoints([origin,end]);
 const beam=new THREE.Line(beamGeometry,new THREE.LineBasicMaterial({color:0x70dfff,transparent:true,opacity:1}));
 scene.add(beam);setTimeout(()=>{scene.remove(beam);beam.geometry.dispose();beam.material.dispose();},220);
 if(hit){
  const damage=spec.damage*(currentWeapon==='shotgun'?spec.pellets:1);
  hit.health=Math.max(0,hit.health-damage);
  const impact=new THREE.Group();impact.position.copy(end);scene.add(impact);
  const flash=new THREE.Mesh(new THREE.SphereGeometry(.13,8,8),new THREE.MeshBasicMaterial({color:0xffc45b}));
  impact.add(flash);
  for(let i=0;i<8;i++){const spark=new THREE.Mesh(new THREE.SphereGeometry(.025,5,5),new THREE.MeshBasicMaterial({color:0xffe4a1}));spark.position.set((Math.random()-.5)*.42,(Math.random()-.5)*.42,(Math.random()-.5)*.42);impact.add(spark);}
  setTimeout(()=>{scene.remove(impact);impact.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});},450);
  if(hit.health<=0){hit.root.visible=false;defeatedEnemies++;spawnEnemyDrop(hit.root.position);message.textContent='CRÉATURE ÉLIMINÉE — '+defeatedEnemies+'/'+enemyActors.length;}
  else message.textContent=hit.id.toUpperCase()+' — '+hit.health+'/'+hit.maxHealth+' PV';
  if(defeatedEnemies===enemyActors.length)message.textContent='MISSION 01 TERMINÉE — Les cinq biomes sont sécurisés !';
 }else message.textContent='Tir manqué';
}
function updatePlayer(dt){
 const kx=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0);
 const ky=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0);
 const x=THREE.MathUtils.clamp(kx+move.x,-1,1),y=THREE.MathUtils.clamp(ky+move.y,-1,1);
 forward.set(-Math.sin(yaw),0,-Math.cos(yaw));right.set(Math.cos(yaw),0,-Math.sin(yaw));
 direction.set(0,0,0).addScaledVector(forward,y).addScaledVector(right,x);
 const moving=direction.lengthSq()>.02;
 if(moving){direction.normalize();moveWithCollision(player.position,direction.clone().multiplyScalar(dt*4.4),.58);player.rotation.y=Math.atan2(direction.x,direction.z);}
 infiniteWorld.update(player.position,dt);
 shootTimer=Math.max(0,shootTimer-dt);
 if(dodgeCooldown>0)dodgeCooldown=Math.max(0,dodgeCooldown-dt);
 if(dodgeTimer>0)dodgeTimer=Math.max(0,dodgeTimer-dt);
 if(reloading){reloadTimer-=dt;if(reloadTimer<=0){const need=weaponSpecs[currentWeapon].mag-ammo,take=Math.min(need,reserveAmmo);ammo+=take;reserveAmmo-=take;reloading=false;updateAmmoHud();message.textContent='RECHARGÉ';}}
 const groundHeight=infiniteWorld.getHeight(player.position.x,player.position.z);
 if(!onGround){verticalVelocity-=18*dt;player.position.y+=verticalVelocity*dt;if(player.position.y<=groundHeight){player.position.y=groundHeight;verticalVelocity=0;onGround=true;}}else{player.position.y=groundHeight;}
 const jumpClip=chooseAction(playerActions,['jump']);
 if(!onGround&&jumpClip)playAction(jumpClip);else if(shootTimer>0){const shoot=chooseAction(playerActions,moving?['run_shoot','walk_shoot','idle_shoot']:['idle_shoot']);if(shoot)playAction(shoot,'player');else setActorMotion(playerActions,moving,'player');}else setActorMotion(playerActions,moving,'player');
 temp.copy(player.position).add(new THREE.Vector3(0,2.4,0));
 const cameraOffset=new THREE.Vector3(Math.sin(yaw)*7,3.2+pitch*4,Math.cos(yaw)*7);
 const desired=temp.clone().add(cameraOffset);
 camera.position.lerp(desired,1-Math.exp(-dt*5));
 camera.lookAt(temp);updateAimAssist(dt);
 if(weapon?.userData.basePosition){weapon.position.copy(weapon.userData.basePosition);weapon.position.z+=(weapon.userData.recoil||0);}
}
function spawnEnemyImpact(position,color=0xff4f78){
 const ring=new THREE.Mesh(new THREE.TorusGeometry(1.05,.075,8,28),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.9}));ring.rotation.x=Math.PI/2;ring.position.copy(position);ring.position.y=.09;scene.add(ring);
 const flash=new THREE.Mesh(new THREE.SphereGeometry(.42,10,8),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.7}));flash.position.copy(position).add(new THREE.Vector3(0,.8,0));scene.add(flash);
 setTimeout(()=>{scene.remove(ring,flash);ring.geometry.dispose();ring.material.dispose();flash.geometry.dispose();flash.material.dispose();},420);
}
function damagePlayer(amount,label){
 if(dodgeTimer>0){message.textContent='ESQUIVE RÉUSSIE — '+label;return;}
 health=Math.max(0,health-amount);document.querySelector('#health-fill').style.width=health+'%';document.querySelector('#health-text').textContent=health+'%';
 message.textContent=label+' — -'+amount+' PV';if(health<=0)message.textContent='VOUS ÊTES À TERRE — la mission a échoué.';
}
function enemyCanSeePlayer(actor,delta,distance){
 const closeRange=actor.proximityRadius??4.2;
 if(distance<=closeRange)return true;
 const range=actor.sightRange??34;
 if(distance>range)return false;
 const forward=new THREE.Vector3(Math.sin(actor.root.rotation.y),0,Math.cos(actor.root.rotation.y));
 const direction=delta.clone().normalize();
 const halfFov=THREE.MathUtils.degToRad((actor.sightFov??110)*.5);
 if(forward.dot(direction)<Math.cos(halfFov))return false;
 const eye=actor.root.position.clone().add(new THREE.Vector3(0,1.45,0));
 const target=player.position.clone().add(new THREE.Vector3(0,1.15,0));
 const ray=target.clone().sub(eye),length=ray.length();
 if(length<.01)return true;
 raycaster.set(eye,ray.normalize());raycaster.far=length;
 const blockers=worldOccluders.length?raycaster.intersectObjects(worldOccluders,false):[];
 return !blockers.length||blockers[0].distance>=length-.45;
}
function updateEnemy(dt){
 for(const actor of enemyActors){
  if(actor.health<=0||!actor.root.visible)continue;
  actor.root.position.y=infiniteWorld.getHeight(actor.root.position.x,actor.root.position.z);
  const delta=player.position.clone().sub(actor.root.position);delta.y=0;
  const dist=delta.length(),seesPlayer=enemyCanSeePlayer(actor,delta,dist);
  if(seesPlayer){
   actor.aiState='chase';actor.lastKnownPlayerPosition=player.position.clone();
   actor.investigationTimer=actor.investigationDuration??4.5;
  }else if(actor.aiState==='chase'){
   actor.aiState='investigate';actor.investigationTimer=actor.investigationDuration??4.5;
  }
  if(actor.aiState==='investigate'){
   actor.investigationTimer=Math.max(0,(actor.investigationTimer??0)-dt);
   const last=actor.lastKnownPlayerPosition;
   if(!last||actor.investigationTimer<=0){actor.aiState='idle';}
   else{
    const search=last.clone().sub(actor.root.position);search.y=0;
    if(search.length()<1.35){actor.aiState='idle';}
    else{
     search.normalize();
     moveWithCollision(actor.root.position,search.clone().multiplyScalar(dt*actor.speed*1.25),.52);
     actor.root.rotation.y=Math.atan2(search.x,search.z);
     setActorMotion(actor.actions,true,'enemy',actor);continue;
    }
   }
  }
  if(actor.aiState!=='chase'){setActorMotion(actor.actions,false,'enemy',actor);continue;}
  actor.attackCooldown-=dt;
  if(dist>1.85){
   delta.normalize();const aggressiveSpeed=actor.speed*(dist<16?2.65:1.65);
   moveWithCollision(actor.root.position,delta.clone().multiplyScalar(dt*aggressiveSpeed),.52);
   actor.root.rotation.y=Math.atan2(delta.x,delta.z);setActorMotion(actor.actions,true,'enemy',actor);
  }else if(actor.attackCooldown<=0){
   const attack=chooseAction(actor.actions,['attack','punch','slash','hit','bite','claw']);
   if(attack){playAction(attack,'enemy',actor);damagePlayer(actor.id==='enemy-orc'?16:actor.id==='enemy-demon'?14:10,'ATTAQUE — '+actor.id.toUpperCase());}
   else{
    const rush=player.position.clone().sub(actor.root.position);rush.y=0;
    if(rush.lengthSq()>.001){rush.normalize();moveWithCollision(actor.root.position,rush.clone().multiplyScalar(Math.min(1.45,Math.max(.35,dist-.45))),.52);actor.root.rotation.y=Math.atan2(rush.x,rush.z);}
    if(actor.root.position.distanceTo(player.position)<2.25)damagePlayer(actor.id==='enemy-orc'?17:13,'CHARGE AGRESSIVE — '+actor.id.toUpperCase());
    spawnEnemyImpact(actor.root.position,0xff6b2f);
   }
   actor.attackCooldown=actor.id==='enemy-orc'?1.15:.95;
  }else setActorMotion(actor.actions,false,'enemy',actor);
 }
}
function resolveWorldCollision(position,radius=.58){
 for(let pass=0;pass<3;pass++){
  let changed=false;
  for(const c of worldColliders){
   const closestX=THREE.MathUtils.clamp(position.x,c.minX,c.maxX),closestZ=THREE.MathUtils.clamp(position.z,c.minZ,c.maxZ);
   let dx=position.x-closestX,dz=position.z-closestZ,distSq=dx*dx+dz*dz;
   if(distSq>=radius*radius)continue;
   if(distSq<1e-8){
    const left=Math.abs(position.x-c.minX),right=Math.abs(c.maxX-position.x),front=Math.abs(position.z-c.minZ),back=Math.abs(c.maxZ-position.z),m=Math.min(left,right,front,back);
    if(m===left)position.x=c.minX-radius;else if(m===right)position.x=c.maxX+radius;else if(m===front)position.z=c.minZ-radius;else position.z=c.maxZ+radius;
   }else{const dist=Math.sqrt(distSq),push=(radius-dist)/dist;position.x+=dx*push;position.z+=dz*push;}
   changed=true;
  }
  if(!changed)break;
 }
}
function moveWithCollision(position,delta,radius=.58){
 const steps=Math.max(1,Math.ceil(Math.max(Math.abs(delta.x),Math.abs(delta.z))/.18));
 const sx=delta.x/steps,sz=delta.z/steps;
 for(let i=0;i<steps;i++){position.x+=sx;resolveWorldCollision(position,radius);position.z+=sz;resolveWorldCollision(position,radius);}
}
const mapCanvas=document.querySelector('#minimap'),mapCtx=mapCanvas?.getContext('2d');
function drawMinimap(){
 if(!mapCtx||!player)return;const w=mapCanvas.width,h=mapCanvas.height,cx=w/2,cy=h/2,range=105,scale=w/(range*2);
 mapCtx.clearRect(0,0,w,h);mapCtx.fillStyle='rgba(5,13,25,.82)';mapCtx.beginPath();mapCtx.arc(cx,cy,w*.48,0,Math.PI*2);mapCtx.fill();mapCtx.save();mapCtx.beginPath();mapCtx.arc(cx,cy,w*.48,0,Math.PI*2);mapCtx.clip();
 mapCtx.strokeStyle='rgba(120,190,220,.25)';mapCtx.lineWidth=1;for(let r of [25,50,75,100]){mapCtx.beginPath();mapCtx.arc(cx,cy,r*scale,0,Math.PI*2);mapCtx.stroke();}mapCtx.beginPath();mapCtx.moveTo(cx,0);mapCtx.lineTo(cx,h);mapCtx.moveTo(0,cy);mapCtx.lineTo(w,cy);mapCtx.stroke();
 for(const c of worldColliders){const x=c.minX+(c.maxX-c.minX)/2-player.position.x,z=c.minZ+(c.maxZ-c.minZ)/2-player.position.z;if(Math.abs(x)>range||Math.abs(z)>range)continue;mapCtx.fillStyle='rgba(160,180,190,.42)';mapCtx.fillRect(cx+x*scale-2,cy+z*scale-2,4,4);}
 for(const a of enemyActors){if(a.health<=0||!a.root.visible)continue;const dx=a.root.position.x-player.position.x,dz=a.root.position.z-player.position.z;if(Math.abs(dx)>range||Math.abs(dz)>range)continue;mapCtx.fillStyle=a===aimTarget?.actor?'#ffd36b':'#ff536d';mapCtx.beginPath();mapCtx.arc(cx+dx*scale,cy+dz*scale,3.2,0,Math.PI*2);mapCtx.fill();}
 mapCtx.translate(cx,cy);mapCtx.rotate(-yaw);mapCtx.fillStyle='#69e5ff';mapCtx.beginPath();mapCtx.moveTo(0,-8);mapCtx.lineTo(-5,6);mapCtx.lineTo(5,6);mapCtx.closePath();mapCtx.fill();mapCtx.restore();
 mapCtx.fillStyle='#bdefff';mapCtx.font='bold 10px system-ui';mapCtx.fillText('N',cx-3,13);mapCtx.fillText(String(enemyActors.filter(a=>a.health>0&&a.root.visible).length)+' HOSTILES',8,h-8);
}
function animate(){
 requestAnimationFrame(animate);
 const dt=Math.min(clock.getDelta(),.04);
 for(const mixer of mixers)mixer.update(dt);
 for(let i=activeProjectiles.length-1;i>=0;i--){const p=activeProjectiles[i];p.elapsed+=dt;const t=Math.min(1,p.elapsed/p.duration);p.group.position.copy(p.origin).addScaledVector(p.travel,t);if(t>=1){scene.remove(p.group);p.group.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});activeProjectiles.splice(i,1);}}
 updatePlayer(dt);updateEnemy(dt);collectPickups(dt);updateEnemyBolts(dt);if(shootHeld)fire();drawMinimap();
 const sunTime=clock.elapsedTime*.04+.8,sunY=Math.sin(sunTime);
 const daylight=THREE.MathUtils.clamp((sunY+.2)/.8,0,1);
 sun.position.set(Math.cos(sunTime)*85,sunY*90,30);
 sun.intensity=.35+daylight*2.8;
 scene.background.setRGB(.05+daylight*.42,.08+daylight*.62,.16+daylight*.78);
 if(scene.fog)scene.fog.color.copy(scene.background);
 renderer.render(scene,camera);
}
window.addEventListener('keydown',e=>{keys.add(e.code);if(e.code==='Space'){e.preventDefault();jump();}if(e.code==='Escape')document.exitPointerLock?.();});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('keydown',e=>{if(e.repeat)return;if(e.code==='KeyR')reload();if(e.code==='ShiftLeft'||e.code==='ShiftRight')dodge();if(e.code==='Digit1')equip('blaster');if(e.code==='Digit2')equip('rifle');if(e.code==='Digit3')equip('shotgun');if(e.code==='Digit4')equip('pistol');});
async function selectWeaponVisual(id){
 if(!weaponSocket)return;
 let model=weaponModels.get(id);
 if(!model){
  try{
   const gltf=await loadGLB('./assets/world/'+weaponSpecs[id].model+'.glb');
   model=gltf.scene;
   const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());
   model.scale.setScalar(.58/Math.max(size.x,size.y,size.z,.001));
   weaponSocket.add(model);
   const hand=weaponSocket!==player;
   const forearm=hand&&/lowerarm/i.test(weaponSocket.name);
   model.position.set(0,hand?(forearm?-.28:0):1.12,hand?(forearm?.015:0):-.35);
   model.rotation.set(-Math.PI/2,0,Math.PI/2);
   model.userData.basePosition=model.position.clone();model.userData.baseRotationX=model.rotation.x;
   const flash=new THREE.Mesh(new THREE.SphereGeometry(.035,8,8),new THREE.MeshStandardMaterial({color:0xffd36a,emissive:0xff9a20,emissiveIntensity:2,roughness:.35,metalness:.05}));
   flash.position.set(0,0,-.30);flash.visible=false;model.add(flash);model.userData.muzzleFlash=flash;
   model.traverse(o=>{if(o.isMesh){o.castShadow=!isTouch;o.receiveShadow=true;}});
   weaponModels.set(id,model);
  }catch(error){message.textContent='Modèle d’arme indisponible : '+weaponSpecs[id].label;console.warn(error);return;}
 }
 for(const item of weaponModels.values())item.visible=false;
 model.visible=true;weapon=model;muzzleFlash=model.userData.muzzleFlash||null;
}
function equip(id){if(!weaponSpecs[id])return;if(!unlockedWeapons.has(id)){message.textContent='ARME VERROUILLÉE — récupérez-la sur le terrain';return;}if(currentWeapon===id){void selectWeaponVisual(id);return;}currentWeapon=id;ammo=Math.min(ammo,weaponSpecs[id].mag);reloading=false;void selectWeaponVisual(id);updateAmmoHud();message.textContent='ARME ÉQUIPÉE : '+weaponSpecs[id].label;}
function cycleWeapon(){const available=weaponOrder.filter(id=>unlockedWeapons.has(id));if(available.length<2){message.textContent='Trouvez une arme pour la débloquer';return;}const i=available.indexOf(currentWeapon);equip(available[(i+1)%available.length]);}
canvas.addEventListener('click',()=>{if(!isTouch)canvas.requestPointerLock?.();});
window.addEventListener('mousemove',e=>{if(document.pointerLockElement===canvas){yaw-=e.movementX*.0025;pitch=THREE.MathUtils.clamp(pitch-e.movementY*.002,-.35,.55);}});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
window.addEventListener('mousedown',e=>{if(e.button===0&&document.pointerLockElement===canvas)shootHeld=true;});
window.addEventListener('mouseup',e=>{if(e.button===0)shootHeld=false;});
window.addEventListener('keydown',e=>{if(e.code==='Space'&&document.pointerLockElement===canvas)fire();});
function jump(){if(onGround&&player){verticalVelocity=7;onGround=false;playAction(chooseAction(playerActions,['jump']));}}
function resetInputs(){keys.clear();move.x=0;move.y=0;shootHeld=false;joyId=null;lookId=null;if(stick)stick.style.transform='translate(0,0)';}
window.addEventListener('blur',resetInputs);window.addEventListener('pagehide',resetInputs);
document.addEventListener('visibilitychange',()=>{if(document.hidden)resetInputs();});window.addEventListener('pointercancel',resetInputs);
const shootButton=document.querySelector('#shoot');
shootButton.addEventListener('pointerdown',e=>{e.preventDefault();shootHeld=true;shootButton.setPointerCapture?.(e.pointerId);fire();});
shootButton.addEventListener('pointerup',()=>shootHeld=false);shootButton.addEventListener('pointercancel',()=>shootHeld=false);shootButton.addEventListener('lostpointercapture',()=>shootHeld=false);
document.querySelector('#jump').addEventListener('pointerdown',e=>{e.preventDefault();jump();});
document.querySelector('#reload').addEventListener('pointerdown',e=>{e.preventDefault();reload();});
document.querySelector('#dodge').addEventListener('pointerdown',e=>{e.preventDefault();dodge();});
document.querySelector('#weapon').addEventListener('pointerdown',e=>{e.preventDefault();cycleWeapon();});
const joy=document.querySelector('#joystick'),stick=document.querySelector('#stick');
let joyId=null;
joy.addEventListener('pointerdown',e=>{joyId=e.pointerId;joy.setPointerCapture(joyId);moveJoy(e);});
joy.addEventListener('pointermove',e=>{if(e.pointerId===joyId)moveJoy(e);});
function moveJoy(e){const r=joy.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2),len=Math.hypot(dx,dy),max=39,s=len>max?max/len:1;move.x=dx*s/max;move.y=-dy*s/max;stick.style.transform=`translate(${dx*s}px,${dy*s}px)`;}
function releaseJoy(e){if(e.pointerId===joyId){joyId=null;move.x=move.y=0;stick.style.transform='translate(0,0)';}}
joy.addEventListener('pointerup',releaseJoy);joy.addEventListener('pointercancel',releaseJoy);joy.addEventListener('lostpointercapture',releaseJoy);
const look=document.querySelector('#look-pad');let lookId=null,lastX=0,lastY=0;
look.addEventListener('pointerdown',e=>{lookId=e.pointerId;lastX=e.clientX;lastY=e.clientY;look.setPointerCapture(lookId);});
look.addEventListener('pointermove',e=>{if(e.pointerId!==lookId)return;const dx=e.clientX-lastX,dy=e.clientY-lastY;lastX=e.clientX;lastY=e.clientY;yaw-=dx*.008;pitch=THREE.MathUtils.clamp(pitch-dy*.005,-.35,.55);});
look.addEventListener('pointerup',()=>lookId=null);look.addEventListener('pointercancel',()=>lookId=null);look.addEventListener('lostpointercapture',()=>lookId=null);
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,isTouch?1.35:1.8));});

async function prepareCharacterMenu(){
 requestLandscape();
 boot.hidden=false;setStatus('Préparation du menu des personnages…');
 xonoticCatalog=await loadXonoticCatalog();
 const xButton=document.querySelector('#xonotic-choice'),xStatus=document.querySelector('#xonotic-status'),xAvailability=document.querySelector('#xonotic-availability');
 if(xonoticCatalog.player){
  xButton.disabled=false;xStatus.textContent='Modèle Xonotic converti disponible';xAvailability.textContent='DISPONIBLE';
 }else{
  xButton.disabled=true;xStatus.textContent='Le modèle sera proposé après conversion';xAvailability.textContent='NON DISPONIBLE';
 }
 document.querySelectorAll('.character-card').forEach(button=>button.addEventListener('click',()=>{
  if(button.disabled)return;
  selectedCharacter=button.dataset.character;
  document.querySelectorAll('.character-card').forEach(card=>card.classList.toggle('selected',card===button));
 }));
 const play=document.querySelector('#start-game');
 play.addEventListener('click',()=>{play.disabled=true;void start(selectedCharacter);});
 document.querySelector('#character-menu-status').textContent='Choisis ton personnage puis lance la mission.';
 boot.hidden=true;characterMenu.hidden=false;
}
prepareCharacterMenu();
