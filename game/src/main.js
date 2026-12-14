import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { InfiniteWorld } from './infinite-world.js';

const canvas=document.querySelector('#game-canvas');
const boot=document.querySelector('#boot');
const status=document.querySelector('#boot-status');
const hud=document.querySelector('#hud');
const fatal=document.querySelector('#fatal');
const fatalText=document.querySelector('#fatal-text');
const characterMenu=document.querySelector('#character-menu');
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

/* ═══════════════════════════════════════════════════════════════
   ✨ UI DYNAMIQUE : hitmarker, kill feed, vignette de dégât
   ═══════════════════════════════════════════════════════════════ */
const uiStyle=document.createElement('style');
uiStyle.textContent=`
  @keyframes killfeed{0%{opacity:0;transform:translateX(30px);}15%{opacity:1;transform:translateX(0);}85%{opacity:1;transform:translateX(0);}100%{opacity:0;transform:translateX(30px);}}
  @keyframes streakPop{0%{opacity:0;transform:scale(.6);}30%{opacity:1;transform:scale(1.15);}70%{opacity:1;transform:scale(1);}100%{opacity:0;transform:scale(.9);}}
`;
document.head.appendChild(uiStyle);

const hitmarkerEl=document.createElement('div');
hitmarkerEl.id='nebula-hitmarker';
hitmarkerEl.style.cssText='position:fixed;left:50%;top:50%;width:44px;height:44px;margin-left:-22px;margin-top:-22px;pointer-events:none;z-index:120;opacity:0;transition:opacity .09s,transform .09s;';
hitmarkerEl.innerHTML='<svg viewBox="0 0 44 44" width="44" height="44"><line x1="4" y1="4" x2="15" y2="15" stroke="#fff" stroke-width="3" stroke-linecap="round"/><line x1="40" y1="4" x2="29" y2="15" stroke="#fff" stroke-width="3" stroke-linecap="round"/><line x1="4" y1="40" x2="15" y2="29" stroke="#fff" stroke-width="3" stroke-linecap="round"/><line x1="40" y1="40" x2="29" y2="29" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>';
document.body.appendChild(hitmarkerEl);

const killFeedEl=document.createElement('div');
killFeedEl.id='nebula-killfeed';
killFeedEl.style.cssText='position:fixed;top:110px;right:24px;display:flex;flex-direction:column;gap:6px;pointer-events:none;z-index:120;align-items:flex-end;';
document.body.appendChild(killFeedEl);

const damageVignetteEl=document.createElement('div');
damageVignetteEl.id='nebula-vignette';
damageVignetteEl.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:80;box-shadow:inset 0 0 200px 60px rgba(255,20,40,0);transition:box-shadow .18s;';
document.body.appendChild(damageVignetteEl);

const streakEl=document.createElement('div');
streakEl.id='nebula-streak';
streakEl.style.cssText='position:fixed;top:30%;left:50%;transform:translate(-50%,-50%);pointer-events:none;z-index:130;font:bold 42px system-ui;color:#ffd36b;text-shadow:0 0 24px #ff8c00,0 0 8px #000;opacity:0;letter-spacing:2px;';
document.body.appendChild(streakEl);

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
const ambientLight=new THREE.HemisphereLight(0xc9eaff,0x18212b,1.9);scene.add(ambientLight);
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
const fireflyGroup=new THREE.Group();scene.add(fireflyGroup);
const fireflies=[];
const fireflyColors=[0x69ffbd,0x52eaff,0xb5ff72,0x8c8bff];
for(let i=0;i<36;i++){
 const color=fireflyColors[i%fireflyColors.length];
 const core=new THREE.Mesh(new THREE.SphereGeometry(.045+(i%3)*.012,7,6),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.95,blending:THREE.AdditiveBlending,depthWrite:false}));
 const halo=new THREE.Mesh(new THREE.SphereGeometry(.13+(i%4)*.018,7,6),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.18,blending:THREE.AdditiveBlending,depthWrite:false}));
 const bug=new THREE.Group();bug.add(core,halo);fireflyGroup.add(bug);
 fireflies.push({bug,phase:Math.random()*Math.PI*2,radius:3+Math.random()*17,height:.8+Math.random()*4.5,speed:.18+Math.random()*.42,angle:Math.random()*Math.PI*2});
}
const fireflyLights=[0x63ffd0,0x4bdcff,0xb4ff75].map(color=>{const light=new THREE.PointLight(color,0,14,2);scene.add(light);return light;});
const enemyAuraColors={ 'enemy-skeleton':0x8bffe8,'enemy-wolf':0x73eaff,'enemy-tiger':0xffa34d,'enemy-lion':0xffd45c,'enemy-dingo':0x8dff85,'enemy-devil':0xff5b8d,'enemy-scorpion':0x9b79ff,'enemy-trex':0xff654f,'enemy-alien':0x55dfff,'enemy-demon':0xff426d,'enemy-orc':0x9dff64,'enemy-yeti':0x9beeff };

/* ─────────────────────────────────────────────────────────────── */
function createEnemyHealthBar(actor){
 const canvas=document.createElement('canvas');canvas.width=256;canvas.height=48;const ctx=canvas.getContext('2d');
 ctx.fillStyle='rgba(4,10,18,.9)';ctx.fillRect(0,0,256,48);ctx.strokeStyle='#8eeaff';ctx.lineWidth=3;ctx.strokeRect(2,2,252,44);
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
 const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:false,depthWrite:false}));
 sprite.scale.set(1.28,.24,1);sprite.position.set(0,(actor.height||1.8)+.42,0);sprite.visible=false;actor.root.add(sprite);
 actor.healthBar={canvas,ctx,texture,sprite,shownUntil:0};
}
function refreshEnemyHealthBar(actor){
 if(!actor.healthBar)return;const {ctx,canvas,texture,sprite}=actor.healthBar,ratio=THREE.MathUtils.clamp(actor.health/actor.maxHealth,0,1);
 ctx.clearRect(0,0,canvas.width,canvas.height);ctx.fillStyle='rgba(4,10,18,.92)';ctx.fillRect(0,0,256,48);ctx.strokeStyle='#a8efff';ctx.lineWidth=3;ctx.strokeRect(2,2,252,44);
 ctx.fillStyle='#253746';ctx.fillRect(9,9,238,30);ctx.fillStyle=ratio>.55?'#38e78b':ratio>.25?'#ffc34d':'#ff465f';ctx.fillRect(9,9,238*ratio,30);
 ctx.fillStyle='#fff';ctx.font='bold 20px sans-serif';ctx.textAlign='center';ctx.fillText('PV '+Math.ceil(actor.health)+'/'+actor.maxHealth,128,31);
 texture.needsUpdate=true;sprite.visible=true;actor.healthBar.shownUntil=performance.now()+3500;
}
function updateEnemyHealthBars(){const now=performance.now();for(const actor of enemyActors)if(actor.healthBar)actor.healthBar.sprite.visible=now<actor.healthBar.shownUntil&&actor.health>0;}
function attachEnemyNightAura(actor){
 const color=enemyAuraColors[actor.id]||0xff587a;
 const light=new THREE.PointLight(color,0,10,2);light.position.set(0,Math.max(.8,(actor.height||1.8)*.62),0);actor.root.add(light);
 const orb=new THREE.Mesh(new THREE.SphereGeometry(.105,8,7),new THREE.MeshBasicMaterial({color,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false}));
 orb.position.copy(light.position);actor.root.add(orb);
 actor.nightAura={light,orb,phase:Math.random()*Math.PI*2};
}
function updateFireflies(dt,nightFactor){
 const active=THREE.MathUtils.smoothstep(nightFactor,.12,.72);
 fireflyGroup.visible=active>.015;
 for(let i=0;i<fireflies.length;i++){
  const f=fireflies[i];f.angle+=dt*f.speed;f.phase+=dt*(1.4+i%5*.13);
  f.bug.position.set(player.position.x+Math.cos(f.angle)*f.radius+Math.sin(f.phase*.7)*.65,player.position.y+f.height+Math.sin(f.phase)*.48,player.position.z+Math.sin(f.angle)*f.radius+Math.cos(f.phase*.8)*.65);
  const pulse=.45+.55*(.5+.5*Math.sin(f.phase*2.3));
  f.bug.children[0].material.opacity=active*pulse;f.bug.children[1].material.opacity=active*(.08+.18*pulse);
 }
 const offsets=[[2.2,2.8,1.1],[-2.4,1.9,-1.5],[.2,3.7,-2.8]];
 for(let i=0;i<fireflyLights.length;i++){
  const light=fireflyLights[i],o=offsets[i];light.position.set(player.position.x+o[0],player.position.y+o[1],player.position.z+o[2]);
  light.intensity=active*(i===0?3.8:3.1);
 }
 for(const actor of enemyActors){
  if(!actor.nightAura)continue;
  const aura=actor.nightAura;aura.phase+=dt*2.1;
  const pulse=.72+.28*(.5+.5*Math.sin(aura.phase));
  aura.light.intensity=active*3.25*pulse;
  aura.orb.material.opacity=active*(.52+.28*pulse);
  aura.light.visible=active>.01;aura.orb.visible=active>.01;
 }
}

const loader=new GLTFLoader();
const ktx2Loader=new KTX2Loader();
ktx2Loader.setTranscoderPath('./assets/basis/');
ktx2Loader.detectSupport(renderer);
loader.setKTX2Loader(ktx2Loader);
const mixers=[];
const worldColliders=[];
const worldCollisionMeshes=[];
const worldOccluders=[];
const actorAssetCache=new Map();
let aimTarget=null,shootHeld=false;
const aimHelper=new THREE.Object3D();
const aimScreenPoint=new THREE.Vector3();

/* ─────────────────────────────────────────────────────────────── */
const worldAssets=[ /* IDENTIQUE — conservé tel quel */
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
 ['tree-pine',[-180,0,-190],3.2],['tree-oak',[-220,0,-150],3],['tree-pine',[-250,0,-210],3.4],['tree-autumn',[-165,0,-235],3],
 ['bush',[-195,0,-175],2.8],['rock-large',[-240,0,-130],4],['cliff',[-270,0,-190],6],['grass-patch',[-180,0,-260],4],
 ['cactus-tall',[190,0,185],5],['cactus-tall',[245,0,220],4.5],['palm-tree',[215,0,265],6],['rock-large',[270,0,165],5],
 ['rock-small',[180,0,240],3],['waterfall-rock',[260,0,270],11],['road-bridge',[170,0,290],18],
 ['city-building-a',[-190,0,165],4.5],['city-building-b',[-245,0,195],4.2],['industrial-building',[-275,0,250],4],
 ['car-police',[-180,0,220],1.8],['truck',[-225,0,260],2],['street-light-double',[-260,0,145],4],
 ['barricade',[-205,0,185],2.5],['military-fence',[-245,0,235],3],
 ['sci-hangar',[205,0,-180],34],['sci-room-large',[265,0,-200],20],['sci-corridor',[230,0,-130],13],
 ['sci-gate-lasers',[285,0,-160],12],['sci-spaceship-a',[200,0,-255],11],['sci-spaceship-b',[270,0,-265],10],
 ['sci-miner-craft',[175,0,-220],8],['sci-generator',[245,0,-120],4],['sci-turret',[290,0,-220],4],
 ['sci-computer',[215,0,-145],3],['sci-barrels',[275,0,-115],4],['sci-crate',[190,0,-115],4],
 ['factory',[-30,0,255],4.8],['tower-a',[45,0,270],20],['factory-robot-arm',[80,0,235],5],
 ['monster-dragon',[-75,0,260],5.5],['monster-slime',[5,0,290],2.5],['monster-bat',[-115,0,220],2.5],
 ['zombie-prop',[-55,0,205],2.5],['workbench',[95,0,255],3.5],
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
function applyProceduralBuildingColors(mesh,id){
 const palettes={
  'city-building-a':{wall:0xc8b99d,window:0x315a70,trim:0xe1d3b7,roof:0x62666a},
  'city-building-b':{wall:0x9b6248,window:0x263e50,trim:0xc18b66,roof:0x514a45},
  'city-building-c':{wall:0xb9c3c5,window:0x28566a,trim:0xe1e4df,roof:0x56636a},
  'industrial-building':{wall:0x777e78,window:0x344e59,trim:0xb18a58,roof:0x4d5653},
  'factory':{wall:0x747c76,window:0x2d5360,trim:0xb17b45,roof:0x434d4c},
  'tower-a':{wall:0x9aa5aa,window:0x244e65,trim:0xc2c9c7,roof:0x46535e},
  'sci-room-large':{wall:0x667b8d,window:0x35a6c7,trim:0x9eb6c1,roof:0x273c50},
  'sci-corridor':{wall:0x5d7183,window:0x36a7c9,trim:0xa3bbc8,roof:0x26394d},
  'sci-corridor-corner':{wall:0x5d7183,window:0x36a7c9,trim:0xa3bbc8,roof:0x26394d}
 };
 const palette=palettes[id];if(!palette||!mesh.isMesh)return false;
 const source=mesh.geometry;if(!source?.attributes?.position)return false;
 const geometry=source.clone().toNonIndexed();if(!geometry.attributes.normal)geometry.computeVertexNormals();
 geometry.computeBoundingBox();const box=geometry.boundingBox,pos=geometry.attributes.position,norm=geometry.attributes.normal;
 const size=box.getSize(new THREE.Vector3()),height=Math.max(size.y,.001),axisSpan=Math.max(size.x,size.z,.001);
 const floors=Math.max(2,Math.min(14,Math.round(height*1.05))),columns=Math.max(3,Math.min(22,Math.round(axisSpan*1.15)));
 const colors=new Float32Array(pos.count*3),base=new THREE.Color(palette.wall),glass=new THREE.Color(palette.window),trim=new THREE.Color(palette.trim),roof=new THREE.Color(palette.roof);
 const fract=v=>v-Math.floor(v);
 for(let i=0;i<pos.count;i+=3){
  const cx=(pos.getX(i)+pos.getX(i+1)+pos.getX(i+2))/3,cy=(pos.getY(i)+pos.getY(i+1)+pos.getY(i+2))/3,cz=(pos.getZ(i)+pos.getZ(i+1)+pos.getZ(i+2))/3;
  const nx=(norm.getX(i)+norm.getX(i+1)+norm.getX(i+2))/3,ny=(norm.getY(i)+norm.getY(i+1)+norm.getY(i+2))/3,nz=(norm.getZ(i)+norm.getZ(i+1)+norm.getZ(i+2))/3;
  let color=base;
  if(Math.abs(ny)>.72)color=roof;
  else if(Math.abs(ny)<.35){
   const horizontal=Math.abs(nx)>Math.abs(nz)?cz:cx,minimum=Math.abs(nx)>Math.abs(nz)?box.min.z:box.min.x,span=Math.abs(nx)>Math.abs(nz)?Math.max(size.z,.001):Math.max(size.x,.001);
   const u=fract((horizontal-minimum)/span*columns),v=fract((cy-box.min.y)/height*floors);
   const floorLine=v>.84&&v<.96,window=u>.13&&u<.87&&v>.17&&v<.78;
   color=floorLine?trim:(window?glass:base);
  }
  for(let k=0;k<3;k++){colors[(i+k)*3]=color.r;colors[(i+k)*3+1]=color.g;colors[(i+k)*3+2]=color.b;}
 }
 geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));mesh.geometry=geometry;
 const apply=mat=>{const out=mat.clone();out.map=null;out.color.set(0xffffff);out.vertexColors=true;out.roughness=id.startsWith('sci-')?.48:.82;out.metalness=id.startsWith('sci-')?.42:.08;out.needsUpdate=true;return out;};
 mesh.material=Array.isArray(mesh.material)?mesh.material.map(apply):apply(mesh.material);
 return true;
}
function applyVehicleColors(model,id){
 const paint={ 'car-sedan':0xb92f3b,'car-suv':0x245b91,'car-police':0xe7e9e8,'truck':0x65734a }[id]||0x426b8b;
 model.traverse(o=>{if(!o.isMesh)return;const source=Array.isArray(o.material)?o.material:[o.material];const mapped=source.map(original=>{if(!original)return original;const mat=original.clone(),name=((mat.name||'')+' '+(o.name||'')).toLowerCase();mat.map=original.map||null;
 if(/glass|window|windscreen|windshield/.test(name)){mat.color.setHex(0x183747);mat.metalness=.28;mat.roughness=.22;}
 else if(/tire|tyre|rubber/.test(name)){mat.color.setHex(0x171b20);mat.roughness=.94;mat.metalness=0;}
 else if(/wheel|rim|chrome|metal|grille|bumper/.test(name)){mat.color.setHex(0x89969c);mat.metalness=.72;mat.roughness=.3;}
 else if(/light|lamp|headlamp|brake/.test(name)){mat.color.setHex(/brake|tail/.test(name)?0xff3434:0xffedbd);mat.emissive?.setHex(0x332211);}
 else{mat.color.setHex(paint);mat.metalness=.34;mat.roughness=.38;}mat.needsUpdate=true;return mat;});
 o.material=Array.isArray(o.material)?mapped:mapped[0];});
}
async function loadWorld(){
 const selected=worldAssets.filter((_,i)=>!isTouch||i%7!==0);
 const templates=new Map();
 await Promise.all(selected.map(async([id,pos,scale])=>{
  try{
   let templatePromise=templates.get(id);
   if(!templatePromise){
    templatePromise=loadGLB('./assets/world/'+id+'.glb').then(g=>g.scene).catch(err=>{templates.delete(id);throw err;});
    templates.set(id,templatePromise);
   }
   const template=await templatePromise;
   const model=template.clone(true);
   const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());
   const max=Math.max(size.x,size.y,size.z)||1;
   model.scale.setScalar(scale*1.7/max);model.updateMatrixWorld(true);
   const localBox=new THREE.Box3().setFromObject(model),localSize=localBox.getSize(new THREE.Vector3());
   const needsLevelGround=/building|factory|tower|sci-hangar|sci-room|sci-corridor|road-bridge/i.test(id)&&localSize.x>4&&localSize.z>4;
   if(needsLevelGround)infiniteWorld.addFlatArea(pos[0],pos[2],Math.hypot(localSize.x,localSize.z)*.56,Math.max(5,Math.max(localSize.x,localSize.z)*.18));
   const groundY=infiniteWorld.getHeight(pos[0],pos[2]);
   model.position.set(pos[0],groundY-localBox.min.y,pos[2]);model.updateMatrixWorld(true);
   model.traverse(o=>{if(o.isMesh){o.castShadow=!isTouch;o.receiveShadow=true;const mats=Array.isArray(o.material)?o.material:[o.material];for(const mat of mats){if(mat){for(const key of ['map','emissiveMap'])if(mat[key])mat[key].colorSpace=THREE.SRGBColorSpace;mat.needsUpdate=true;}}if(/city-building|industrial-building|factory|tower-a|sci-room-large|sci-corridor/i.test(id)&&!o.material?.map)applyProceduralBuildingColors(o,id);}});if(/^car-|^truck$/.test(id))applyVehicleColors(model,id);
   const modelBox=new THREE.Box3().setFromObject(model),modelSize=modelBox.getSize(new THREE.Vector3());
   scene.add(model);
   if(!/(tree|bush|grass|palm|cactus|meteor|bat|alien|astronaut|spaceship|craft|monorail|robot-arm|waterfall)/i.test(id)){
    model.traverse(o=>{
     if(!o.isMesh)return;
     worldOccluders.push(o);
     const b=new THREE.Box3().setFromObject(o),size=b.getSize(new THREE.Vector3());
     if(size.x>.18&&size.z>.18&&size.x<55&&size.z<55&&size.y<35){
      const bounds={minX:b.min.x,maxX:b.max.x,minY:b.min.y,maxY:b.max.y,minZ:b.min.z,maxZ:b.max.z,id};
      worldColliders.push(bounds);worldCollisionMeshes.push({mesh:o,bounds,id});
     }
    });
   }
  }catch(error){console.warn('Asset décor ignoré :',id,error);}
 }));
 infiniteWorld.rebuildTerrain();
}

let player=null,playerMixer=null,playerActions={},activePlayerAction=null,activeEnemyAction=null;
const enemyActors=[];const activeProjectiles=[];let defeatedEnemies=0;
const enemySeeds=[
 {id:'enemy-alien',height:1.9,speed:1.75,hp:105},{id:'enemy-demon',height:2.15,speed:1.7,hp:125},
 {id:'enemy-orc',height:2.05,speed:1.65,hp:145},{id:'enemy-yeti',height:2.35,speed:1.6,hp:180},
 {id:'enemy-skeleton',height:1.95,speed:1.85,hp:100},
 {id:'enemy-wolf',height:1.35,speed:2.45,hp:95,kind:'predator'},
 {id:'enemy-tiger',height:1.55,speed:2.2,hp:145,kind:'predator'},
 {id:'enemy-lion',height:1.65,speed:2.05,hp:160,kind:'predator'},
 {id:'enemy-dingo',height:1.3,speed:2.35,hp:90,kind:'predator'},
 {id:'enemy-devil',height:1.25,speed:2.55,hp:110,kind:'predator'},
 {id:'enemy-scorpion',height:1.2,speed:1.85,hp:135,kind:'predator'},
 {id:'enemy-trex',height:2.7,speed:1.9,hp:230,kind:'predator'}
];
const maxActiveEnemies=isTouch?9:18;let enemySpawnTimer=2.1,enemySpawnBusy=false,enemySpawnIndex=0,enemySpawnSector=0;
async function spawnNextEnemy(){
 if(enemySpawnBusy||!player||enemyActors.filter(a=>a.health>0&&a.root.visible).length>=maxActiveEnemies)return;
 enemySpawnBusy=true;
 try{
  const seed=enemySeeds[enemySpawnIndex++%enemySeeds.length];let spawn=null;
  const sector=enemySpawnSector;enemySpawnSector=(enemySpawnSector+5)%12;
  for(let attempt=0;attempt<36;attempt++){
   const angle=sector*Math.PI/6+(Math.random()-.5)*.56,distance=38+Math.random()*50;
   const x=player.position.x+Math.cos(angle)*distance,z=player.position.z+Math.sin(angle)*distance;
   const crowded=enemyActors.some(a=>a.health>0&&a.root.visible&&Math.hypot(a.root.position.x-x,a.root.position.z-z)<17);
   if(!crowded){spawn=new THREE.Vector3(x,infiniteWorld.getHeight(x,z),z);break;}
  }
  if(!spawn){const angle=sector*Math.PI/6,distance=48+Math.random()*28,x=player.position.x+Math.cos(angle)*distance,z=player.position.z+Math.sin(angle)*distance;spawn=new THREE.Vector3(x,infiniteWorld.getHeight(x,z),z);}
  const actor=await loadActor('./assets/world/'+seed.id+'.glb',spawn,seed.height);
  const enemy={...actor,id:seed.id,height:seed.height,kind:seed.kind||'mutant',health:seed.hp,maxHealth:seed.hp,hitCount:0,speed:seed.speed,sightRange:125,sightFov:170,proximityRadius:4.2,investigationDuration:8,aiState:'idle',lastKnownPlayerPosition:null,investigationTimer:0,attackCooldown:.4+Math.random()*.5,activeAction:null,rushTimer:0,attackTimer:0,attackAction:null,attackImpactDone:false,attackLunge:0,footstepTimer:Math.random()*.5};
  attachEnemyNightAura(enemy);createEnemyHealthBar(enemy);
  enemyActors.push(enemy);setActorMotion(actor.actions,false,'enemy',enemy);
 }catch(error){console.warn('Apparition ennemie reportée :',error);}finally{enemySpawnBusy=false;}
}

/* ═══════════════════════════════════════════════════════════════
   ✨ GLOBALS COMBAT (nouveaux + corrigés)
   ═══════════════════════════════════════════════════════════════ */
let yaw=0,pitch=.12,health=100,verticalVelocity=0,onGround=true,lastShotAt=0,shootTimer=0,gameOver=false;
const keys=new Set(),move={x:0,y:0},cameraDrag={active:false,x:0,y:0};
const raycaster=new THREE.Raycaster();
// Les barres de vie sont des Sprites : le raycaster doit connaître la caméra.
raycaster.camera=camera;

// 🔧 FIX : cadence plus rapide, dégâts directs
const energyRate=160;          // 6.25 tirs/s
const HIT_DAMAGE=5;            // 1 tir = 5 PV perdus

// ✨ NOUVEAUX GLOBALS
let pickupCount=0;             // 🔧 FIX : évite ReferenceError
let cameraShake=0;
let killStreak=0;
let killStreakTimer=0;
let hitmarkerTimer=null;
const damageNumbers=[];

let dodgeTimer=0,dodgeCooldown=0;
const pickups=[],enemyBolts=[];
const dodgeWinds=[];
const activeExplosions=[];

/* ─────────────────────────────────────────────────────────────── */
function createDodgeWind(v){
 const group=new THREE.Group();
 for(let i=0;i<7;i++){const side=(Math.random()-.5)*1.2,up=.35+Math.random()*1.5,length=1.1+Math.random()*1.6;group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(side,up,0),new THREE.Vector3(side-v.x*length,up+.08,-v.z*length)]),new THREE.LineBasicMaterial({color:0x9deeff,transparent:true,opacity:.82})));}
 group.position.copy(player.position);scene.add(group);dodgeWinds.push({group,life:.42,maxLife:.42,velocity:v.clone().multiplyScalar(-2.4)});
}
function updateAmmoHud(){const el=document.querySelector('#ammo-text');if(el)el.textContent='ÉNERGIE ∞';}
function spawnEnemyDrop(position){
 const model=new THREE.Group();
 const orb=new THREE.Mesh(new THREE.SphereGeometry(.22,12,10),new THREE.MeshBasicMaterial({color:0x39ff9a}));
 const ring=new THREE.Mesh(new THREE.TorusGeometry(.34,.025,6,20),new THREE.MeshBasicMaterial({color:0x39ff9a}));
 ring.rotation.x=Math.PI/2;model.add(orb,ring);model.position.copy(position);model.position.y=infiniteWorld.getHeight(position.x,position.z)+.35;scene.add(model);
 const marker=new THREE.Mesh(new THREE.TorusGeometry(.55,.025,6,20),new THREE.MeshBasicMaterial({color:0x39ff9a}));
 marker.rotation.x=Math.PI/2;marker.position.set(position.x,infiniteWorld.getHeight(position.x,position.z)+.07,position.z);scene.add(marker);
 pickups.push({id:'enemy-drop',type:'med',model,marker,baseY:.35,phase:Math.random()*6.28});
}
function collectPickups(dt){
 for(let i=pickups.length-1;i>=0;i--){
  const p=pickups[i];p.phase+=dt*2;p.model.position.y=p.baseY+Math.sin(p.phase)*.12;p.marker.rotation.z+=dt*.7;
  if(player.position.distanceTo(p.model.position)>1.65)continue;
  health=Math.min(100,health+35);message.textContent='KIT MÉDICAL : santé restaurée';
  document.querySelector('#health-fill').style.width=health+'%';document.querySelector('#health-text').textContent=health+'%';
  // 🔧 FIX : dispose des géométries/matériaux
  p.model.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
  p.marker.geometry.dispose();p.marker.material.dispose();
  scene.remove(p.model,p.marker);pickups.splice(i,1);
  pickupCount++;playSfx('pickup');updateAmmoHud();
 }
}
function dodge(){
 if(dodgeCooldown>0||!player||!onGround)return;
 const v=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
 if(direction.lengthSq()>.01)v.copy(direction).normalize();
 moveWithCollision(player.position,v.clone().multiplyScalar(4.1),.58);createDodgeWind(v);playSfx('dodge');dodgeTimer=.38;dodgeCooldown=1.05;
}
function spawnEnemyBolt(actor){
 playSfx('enemyRanged');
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
   if(dodgeTimer>0)message.textContent='ESQUIVE RÉUSSIE !';
   else damagePlayer(12,'PROJECTILE ENNEMI');
   playSfx('bolt');b.life=0;
  }
  if(b.life<=0){scene.remove(b.mesh);scene.remove(b.trail);b.mesh.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});b.trail?.geometry.dispose();b.trail?.material.dispose();enemyBolts.splice(i,1);}
 }
}

const forward=new THREE.Vector3(),right=new THREE.Vector3(),direction=new THREE.Vector3();
const temp=new THREE.Vector3();

let audioContext=null,lastPlayerStep=0,musicStarted=false,musicTimer=null,musicStep=0,musicMaster=null;const musicNodes=new Set();
function ensureAudio(){
 const AudioCtx=window.AudioContext||window.webkitAudioContext;
 if(!AudioCtx)return null;
 if(!audioContext)audioContext=new AudioCtx();
 if(audioContext.state==='suspended')audioContext.resume().catch(()=>{});
 return audioContext;
}
function startCinematicMusic(){
 const ctx=ensureAudio();if(!ctx||musicStarted)return;musicStarted=true;
 musicMaster=ctx.createGain();musicMaster.gain.setValueAtTime(.0001,ctx.currentTime);musicMaster.connect(ctx.destination);musicMaster.gain.setTargetAtTime(.16,ctx.currentTime,2.8);
 const keep=osc=>{musicNodes.add(osc);osc.onended=()=>{musicNodes.delete(osc);try{osc.disconnect();}catch{}};return osc;};
 for(const [frequency,type,volume] of [[55,'sine',.36],[82.41,'triangle',.16],[110,'sine',.11]]){const osc=keep(ctx.createOscillator()),gain=ctx.createGain();osc.type=type;osc.frequency.value=frequency;gain.gain.value=volume;osc.connect(gain);gain.connect(musicMaster);osc.start();}
 const notes=[110,130.81,164.81,146.83,98,123.47,164.81,196];let step=0;
 const playNote=()=>{if(!musicStarted||ctx.state==='closed')return;const now=ctx.currentTime,note=notes[step++%notes.length],osc=keep(ctx.createOscillator()),gain=ctx.createGain(),filter=ctx.createBiquadFilter();osc.type='sine';osc.frequency.setValueAtTime(note,now);filter.type='lowpass';filter.frequency.value=900;gain.gain.setValueAtTime(.0001,now);gain.gain.linearRampToValueAtTime(.055,now+.12);gain.gain.exponentialRampToValueAtTime(.0001,now+1.75);osc.connect(filter);filter.connect(gain);gain.connect(musicMaster);osc.start(now);osc.stop(now+1.8);};
 playNote();musicTimer=setInterval(playNote,1450);
}
function stopCinematicMusic(){
 if(musicTimer!==null){clearInterval(musicTimer);musicTimer=null;}
 if(!musicStarted)return;
 musicStarted=false;
 const ctx=audioContext,now=ctx?.currentTime||0;
 try{if(musicMaster&&ctx&&ctx.state!=='closed'){musicMaster.gain.cancelScheduledValues(now);musicMaster.gain.setTargetAtTime(.0001,now,.035);}}catch{}
 for(const osc of musicNodes){try{osc.stop(now+.12);}catch{}}
 musicNodes.clear();
 const oldMaster=musicMaster;musicMaster=null;
 setTimeout(()=>{try{oldMaster?.disconnect();}catch{}},220);
}
function playSfx(kind='ui'){
 const ctx=ensureAudio();if(!ctx)return;
 const presets={
  shot:[150,780,.095,'sawtooth',.075],hit:[95,240,.12,'triangle',.09],enemyAttack:[75,165,.28,'sawtooth',.12],explosion:[58,32,.72,'sawtooth',.2],
  enemyRanged:[180,520,.24,'square',.09],enemyStep:[48,82,.11,'triangle',.035],playerStep:[65,105,.075,'triangle',.018],
  hurt:[58,115,.24,'sawtooth',.12],death:[110,38,.5,'triangle',.12],pickup:[420,980,.2,'sine',.07],
  jump:[190,430,.16,'sine',.055],dodge:[320,110,.22,'sawtooth',.06],bolt:[130,65,.18,'square',.055],
  // ✨ NOUVEAUX SONS
  hitmarker:[900,1400,.05,'square',.045],
  kill:[220,660,.32,'triangle',.14],
  streak:[440,880,.38,'sine',.13]
 };
 const [from,to,duration,type,volume]=presets[kind]||[260,420,.1,'sine',.035];
 const now=ctx.currentTime,osc=ctx.createOscillator(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();
 osc.type=type;osc.frequency.setValueAtTime(from,now);osc.frequency.exponentialRampToValueAtTime(Math.max(20,to),now+duration);
 filter.type='lowpass';filter.frequency.setValueAtTime(2200,now);filter.frequency.exponentialRampToValueAtTime(260,now+duration);
 gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(volume,now+.012);gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
 osc.connect(filter);filter.connect(gain);gain.connect(ctx.destination);osc.start(now);osc.stop(now+duration+.025);
}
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
 // 🔧 FIX : le padding GLB est 0x20, on retire les espaces en fin de JSON
 const rawJSON=decoder.decode(new Uint8Array(buffer,20,jsonLength)).replace(/\s+$/,'');
 const documentJSON=JSON.parse(rawJSON);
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
function loadActor(url,position,targetHeight){
 let cached=actorAssetCache.get(url);
 if(!cached){
  // 🔧 FIX : si le chargement échoue, on retire du cache (sinon le monstre ne réapparaît jamais)
  cached=loadGLB(url).catch(err=>{actorAssetCache.delete(url);throw err;});
  actorAssetCache.set(url,cached);
 }
 return cached.then(g=>{
  if(!g?.scene?.isObject3D)throw new Error('GLB sans scène 3D valide : '+url);
  const root=cloneSkeleton(g.scene);
  if(!root?.isObject3D)throw new Error('Impossible de cloner la scène GLB : '+url);
  root.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(root),size=bounds.getSize(new THREE.Vector3());
  root.scale.multiplyScalar(targetHeight/Math.max(size.y,.001));root.position.copy(position);
  root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;if(o.material){o.material.side=THREE.FrontSide;}}});
  scene.add(root);
  const mixer=new THREE.AnimationMixer(root),actions={};
  for(const clip of g.animations){actions[clip.name]=mixer.clipAction(clip);}
  mixers.push(mixer);return {root,mixer,actions,clips:g.animations.map(c=>c.name)};
 });
}
const SAVE_KEY='nebula-reborn-save-v1';
function readGameSave(){try{const v=JSON.parse(localStorage.getItem(SAVE_KEY)||'null');return v&&Number.isFinite(v.x)&&Number.isFinite(v.z)?v:null;}catch{return null;}}
function saveGameProgress(){if(player)localStorage.setItem(SAVE_KEY,JSON.stringify({version:1,x:player.position.x,y:player.position.y,z:player.position.z,defeatedEnemies,health:100,savedAt:Date.now()}));}
function showGameOver(){if(gameOver)return;gameOver=true;health=0;resetInputs();stopCinematicMusic();document.exitPointerLock?.();const modal=document.querySelector('#game-over');if(modal)modal.hidden=false;}
function bindGameOverActions(){
 document.querySelector('#save-yes')?.addEventListener('click',()=>{saveGameProgress();location.reload();});
 document.querySelector('#save-no')?.addEventListener('click',()=>{localStorage.removeItem(SAVE_KEY);location.reload();});
 document.querySelector('#save-cancel')?.addEventListener('click',()=>{document.querySelector('#game-over').hidden=true;message.textContent='GAME OVER — partie suspendue.';});
}
async function start(){
 requestLandscape();startCinematicMusic();
 try{
  characterMenu.hidden=true;boot.hidden=false;
  setStatus('Chargement du personnage 3D…');
  ensureAudio();const p=await loadActor('./assets/characters/player.glb',new THREE.Vector3(0,0,0),1.85);
  player=p.root;const saved=readGameSave();if(saved){const restoredGround=infiniteWorld.getHeight(saved.x,saved.z);player.position.set(saved.x,Math.max(restoredGround,Number.isFinite(saved.y)?saved.y:restoredGround),saved.z);defeatedEnemies=Math.max(0,Math.floor(saved.defeatedEnemies||0));health=100;}else player.position.y=infiniteWorld.getHeight(player.position.x,player.position.z);playerMixer=p.mixer;playerActions=p.actions;
  setStatus('Activation du noyau énergétique…');
  if(!p.clips.length)console.warn('[NÉBULA] Le modèle soldat ne fournit pas de clips d’animation intégrés.');
  setActorMotion(playerActions,false,'player');
  setStatus('Génération du monde infini par chunks…');
  infiniteWorld.update(player.position,0);
  await loadWorld();
  setStatus('Déploiement des adversaires dans tous les secteurs…');
  enemySpawnTimer=2.1;
  const openingWave=isTouch?5:7;
  for(let i=0;i<openingWave;i++)await spawnNextEnemy();
  camera.position.set(0,4.5,8);camera.lookAt(0,1.2,0);
  boot.hidden=true;hud.hidden=false;
  message.textContent='MISSION 01 — Éliminer les '+enemyActors.length+' créatures hostiles dans les cinq biomes';
  updateAmmoHud();
  animate();
 }catch(err){fail(new Error('Impossible de charger les vrais modèles GLB. '+err.message));}
}

/* ═══════════════════════════════════════════════════════════════
   ✨ AIM ASSIST AMÉLIORÉE (140 u, cône 30°, sprites ignorés)
   ═══════════════════════════════════════════════════════════════ */
function getActorAimPoint(actor){
 const height=Number.isFinite(actor.height)&&actor.height>0?actor.height:1.8;
 return actor.root.position.clone().add(new THREE.Vector3(0,Math.max(.65,height*.52),0));
}
function findAimTarget(maxRange=30){
 if(!player||!enemyActors.length)return null;
 camera.updateMatrixWorld(true);
 const cameraDirection=new THREE.Vector3();camera.getWorldDirection(cameraDirection);
 const live=enemyActors.filter(a=>a.health>0&&a.root.visible);
 let best=null,bestScore=Infinity;
 for(const actor of live){
  const center=getActorAimPoint(actor),toTarget=center.clone().sub(camera.position),distance=toTarget.length();
  if(distance<=.01||distance>maxRange)continue;
  const dot=cameraDirection.dot(toTarget.normalize());
  if(dot<.819)continue;
  raycaster.set(camera.position,center.clone().sub(camera.position).normalize());raycaster.near=0;raycaster.far=distance;
  const blockers=worldOccluders.length?raycaster.intersectObjects(worldOccluders,false):[];
  if(blockers.length&&blockers[0].distance<distance-.12)continue;
  const score=(1-dot)*8+distance*.002;
  if(score<bestScore){bestScore=score;best={actor,center,distance};}
 }
 return best?{...best,hitPoint:best.center.clone(),playerDistance:player.position.distanceTo(best.center)}:null;
}
function updateAimAssist(dt){
 aimTarget=findAimTarget(30);
 const crosshair=document.querySelector('#crosshair');
 if(aimTarget){
  if(shootHeld||shootTimer>0){
   const dx=aimTarget.center.x-player.position.x,dz=aimTarget.center.z-player.position.z;
   const desiredYaw=Math.atan2(dx,dz);
   const delta=((desiredYaw-player.rotation.y+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;
   player.rotation.y+=delta*(1-Math.exp(-dt*14));
   const lookMatrix=new THREE.Matrix4().lookAt(camera.position,aimTarget.center,camera.up);
   const targetRotation=new THREE.Quaternion().setFromRotationMatrix(lookMatrix);
   camera.quaternion.slerp(targetRotation,1-Math.exp(-dt*12));
   camera.updateMatrixWorld(true);
  }
  if(crosshair){crosshair.style.left='50%';crosshair.style.top='50%';crosshair.classList.add('locked');}
 }else if(crosshair){
  crosshair.style.left='50%';crosshair.style.top='50%';crosshair.classList.remove('locked');
 }
}

/* ═══════════════════════════════════════════════════════════════
   ✨ FEEDBACK VISUEL : hitmarker, damage numbers, kill feed
   ═══════════════════════════════════════════════════════════════ */
function showHitmarker(){
 hitmarkerEl.style.opacity='1';
 hitmarkerEl.style.transform='scale(1.25)';
 clearTimeout(hitmarkerTimer);
 hitmarkerTimer=setTimeout(()=>{
  hitmarkerEl.style.opacity='0';
  hitmarkerEl.style.transform='scale(1)';
 },90);
}
function spawnDamageNumber(position,text,color=0xffe680){
 const canvas=document.createElement('canvas');
 canvas.width=128;canvas.height=64;
 const ctx=canvas.getContext('2d');
 ctx.font='bold 46px system-ui';
 ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.strokeStyle='rgba(0,0,0,.85)';ctx.lineWidth=8;
 ctx.fillStyle='#'+color.toString(16).padStart(6,'0');
 ctx.strokeText(text,64,32);ctx.fillText(text,64,32);
 const tex=new THREE.CanvasTexture(canvas);
 tex.colorSpace=THREE.SRGBColorSpace;
 const mat=new THREE.SpriteMaterial({map:tex,transparent:true,depthTest:false,depthWrite:false});
 const sprite=new THREE.Sprite(mat);
 sprite.position.copy(position);sprite.position.y+=1.4;
 sprite.scale.set(1.1,.55,1);
 scene.add(sprite);
 damageNumbers.push({sprite,tex,mat,life:1.0,maxLife:1.0,vy:2.0});
}
function updateDamageNumbers(dt){
 for(let i=damageNumbers.length-1;i>=0;i--){
  const d=damageNumbers[i];d.life-=dt;
  d.sprite.position.y+=d.vy*dt;d.vy*=(1-dt*2.2);
  const t=d.life/d.maxLife;
  d.mat.opacity=Math.max(0,t*1.6);
  d.sprite.scale.setScalar(1+(1-t)*.45);
  if(d.life<=0){
   scene.remove(d.sprite);d.tex.dispose();d.mat.dispose();
   damageNumbers.splice(i,1);
  }
 }
}
function addKillFeed(text,color='#ff536d'){
 const el=document.createElement('div');
 el.style.cssText=`padding:6px 12px;background:rgba(10,20,35,.78);border-left:3px solid ${color};color:#fff;font:bold 12px system-ui;border-radius:4px;animation:killfeed 3s ease-out forwards;backdrop-filter:blur(4px);`;
 el.textContent=text;
 killFeedEl.appendChild(el);
 setTimeout(()=>el.remove(),3000);
}
function flashDamageVignette(intensity=1){
 damageVignetteEl.style.boxShadow=`inset 0 0 200px 60px rgba(255,20,40,${.55*intensity})`;
 clearTimeout(damageVignetteEl._t);
 damageVignetteEl._t=setTimeout(()=>{
  damageVignetteEl.style.boxShadow='inset 0 0 200px 60px rgba(255,20,40,0)';
 },180);
}
function showStreakText(text,color='#ffd36b'){
 streakEl.textContent=text;
 streakEl.style.color=color;
 streakEl.style.animation='none';
 void streakEl.offsetWidth;
 streakEl.style.animation='streakPop 1.2s ease-out forwards';
}
function flashEnemyHit(actor){
 const bounds=new THREE.Box3().setFromObject(actor.root);
 const size=bounds.getSize(new THREE.Vector3());
 const center=bounds.getCenter(new THREE.Vector3());
 const sphere=new THREE.Mesh(
  new THREE.SphereGeometry(Math.max(size.x,size.y,size.z)*.62,12,10),
  new THREE.MeshBasicMaterial({color:0xff4040,transparent:true,opacity:.55,blending:THREE.AdditiveBlending,depthWrite:false})
 );
 sphere.position.copy(center);
 scene.add(sphere);
 setTimeout(()=>{scene.remove(sphere);sphere.geometry.dispose();sphere.material.dispose();},120);
}

/* ═══════════════════════════════════════════════════════════════
   🔧 FIX : impact fiable + dégâts directs + feedback complet
   ═══════════════════════════════════════════════════════════════ */
function registerProjectileHit(actor,point){
 if(!actor||actor.health<=0||!actor.root.visible)return;
 actor.hitCount=(actor.hitCount||0)+1;
 actor.health=Math.max(0,actor.health-HIT_DAMAGE);   // 🔧 FIX : 1 tir = 5 PV

 // ✨ Hitmarker + damage number
 showHitmarker();
 playSfx('hitmarker');
 spawnDamageNumber(point,'-'+HIT_DAMAGE,0xffe680);

 playSfx('hit');
 refreshEnemyHealthBar(actor);
 flashEnemyHit(actor);

 // Impact étincelles (conservé + renforcé)
 const impact=new THREE.Group();impact.position.copy(point);scene.add(impact);
 impact.add(new THREE.Mesh(new THREE.SphereGeometry(.18,10,8),new THREE.MeshBasicMaterial({color:0xffffff,emissive:0xffa52b,emissiveIntensity:1.8})));
 for(let i=0;i<12;i++){
  const spark=new THREE.Mesh(new THREE.SphereGeometry(.035,6,5),new THREE.MeshBasicMaterial({color:i%2?0x8beaff:0xffe4a1,toneMapped:false}));
  spark.position.set((Math.random()-.5)*.5,(Math.random()-.5)*.5,(Math.random()-.5)*.5);
  impact.add(spark);
 }
 setTimeout(()=>{scene.remove(impact);impact.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});},460);

 if(actor.health<=0){
  // ✨ Combo / streak
  killStreak++;
  killStreakTimer=4.0;
  let streakMsg=null,streakColor='#ffd36b';
  if(killStreak===2){streakMsg='DOUBLE KILL';streakColor='#ffb347';}
  else if(killStreak===3){streakMsg='TRIPLE KILL';streakColor='#ff6b3d';}
  else if(killStreak>=4){streakMsg='MASSACRE ×'+killStreak;streakColor='#ff2b5e';}
  if(streakMsg){showStreakText(streakMsg,streakColor);playSfx('streak');}

  const fallenAt=actor.root.position.clone();
  defeatedEnemies++;
  spawnEnemyExplosion(fallenAt);        // ✨ explosif renforcé
  spawnEnemyDrop(fallenAt);
  spawnDamageNumber(getActorAimPoint(actor),'KILL',0xff5b8d);
  if(actor.healthBar){actor.healthBar.texture.dispose();actor.healthBar.sprite.material.dispose();}
  scene.remove(actor.root);
  if(actor.mixer){const mi=mixers.indexOf(actor.mixer);if(mi>=0)mixers.splice(mi,1);}
  const ai=enemyActors.indexOf(actor);if(ai>=0)enemyActors.splice(ai,1);

  // ✨ Kill feed + message
  addKillFeed('☠ '+actor.id.replace('enemy-','').toUpperCase()+' éliminé',streakColor);
  playSfx('kill');
  message.textContent='CRÉATURE ÉLIMINÉE — '+defeatedEnemies+'/'+(defeatedEnemies+enemyActors.length);
 }else{
  message.textContent=actor.id.toUpperCase()+' — '+Math.ceil(actor.health)+' PV restants';
 }
 if(enemyActors.length===0)message.textContent='SECTEUR VIDE — NOUVEAUX ENNEMIS EN APPROCHE';
}
function getWeaponMuzzleWorldPosition(){
 player.updateMatrixWorld(true);
 return player.localToWorld(new THREE.Vector3(.31,1.42,.62));
}

/* ═══════════════════════════════════════════════════════════════
   🔧 FIX : fire() raycast depuis le CANON, projectiles rapides
   ═══════════════════════════════════════════════════════════════ */
function fire(){
 const now=performance.now();
 if(gameOver||!player||now-lastShotAt<energyRate)return false;
 lastShotAt=now;shootTimer=.5;updateAmmoHud();
 ensureAudio();playSfx('shot');
 camera.updateMatrixWorld(true);player.updateMatrixWorld(true);

 // 1) Assistance caméra
 const cameraForward=new THREE.Vector3();camera.getWorldDirection(cameraForward);
 const assisted=findAimTarget(30);aimTarget=assisted;

 // 2) Direction de visée
 const aimPoint=assisted?assisted.center.clone():camera.position.clone().addScaledVector(cameraForward,140);
 const horizontalAim=aimPoint.clone().sub(player.position);horizontalAim.y=0;
 if(horizontalAim.lengthSq()>.0001)player.rotation.y=Math.atan2(horizontalAim.x,horizontalAim.z);
 player.updateMatrixWorld(true);

 // 3) Origine = bouche du canon
 const origin=getWeaponMuzzleWorldPosition();
 const aimDir=aimPoint.clone().sub(origin).normalize();

 // 4) Raycast depuis le canon (sprites ignorés)
 raycaster.set(origin,aimDir);raycaster.near=0;raycaster.far=140;
 const live=enemyActors.filter(a=>a.health>0&&a.root.visible);
 let hitActor=null,hitPoint=null;
 const enemyHits=raycaster.intersectObjects(live.map(a=>a.root),true);
 for(const h of enemyHits){
  if(h.object.isSprite)continue;
  const actor=live.find(a=>{let n=h.object;while(n){if(n===a.root)return true;n=n.parent;}return false;});
  if(!actor)continue;
  const blockers=worldOccluders.length?raycaster.intersectObjects(worldOccluders,false):[];
  if(blockers.length&&blockers[0].distance<h.distance-.05)break;
  hitActor=actor;hitPoint=h.point.clone();break;
 }
 // 5) Fallback : la caméra a verrouillé mais le canon a raté
 if(!hitActor&&assisted){hitActor=assisted.actor;hitPoint=assisted.center.clone();}

 // 6) Point d'arrivée
 let end;
 if(hitActor)end=hitPoint;
 else{
  raycaster.set(origin,aimDir);
  const blockers=worldOccluders.length?raycaster.intersectObjects(worldOccluders,false):[];
  end=blockers.length?blockers[0].point.clone():origin.clone().addScaledVector(aimDir,140);
 }

 triggerShootAnimation(direction.lengthSq()>.02);

 // Flash canon (renforcé)
 const flash=new THREE.Group();flash.position.copy(origin);scene.add(flash);
 const flashCore=new THREE.Mesh(new THREE.SphereGeometry(.18,10,8),new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false}));
 const flashHalo=new THREE.Mesh(new THREE.SphereGeometry(.36,10,8),new THREE.MeshBasicMaterial({color:0x28dfff,transparent:true,opacity:1,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));
 flash.add(flashCore,flashHalo,new THREE.PointLight(0x65dfff,14,8));
 setTimeout(()=>{scene.remove(flash);flash.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});},130);

 // Projectile rapide
 const travel=end.clone().sub(origin),distance=travel.length();
 const group=new THREE.Group();
 const core=new THREE.Mesh(new THREE.SphereGeometry(.22,12,10),new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false}));
 const halo=new THREE.Mesh(new THREE.SphereGeometry(.42,12,10),new THREE.MeshBasicMaterial({color:0x22cfff,transparent:true,opacity:1,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));
 const trail=new THREE.Mesh(new THREE.CylinderGeometry(.07,.07,1.8,8),new THREE.MeshBasicMaterial({color:0x9af4ff,transparent:true,opacity:1,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));
 trail.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),travel.clone().normalize());
 group.add(core,halo,trail,new THREE.PointLight(0x43dfff,8,10,2));
 group.position.copy(origin);scene.add(group);

 activeProjectiles.push({
  group,origin:origin.clone(),travel,
  duration:Math.max(.12,Math.min(.65,distance/90)), // Projectile assez lent pour rester visible à l'écran
  elapsed:0,hitActor,hitPoint:end.clone()
 });
 return true;
}
function updatePlayer(dt){
 const kx=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0);
 const ky=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0);
 const x=THREE.MathUtils.clamp(kx+move.x,-1,1),y=THREE.MathUtils.clamp(ky+move.y,-1,1);
 forward.set(-Math.sin(yaw),0,-Math.cos(yaw));right.set(Math.cos(yaw),0,-Math.sin(yaw));
 direction.set(0,0,0).addScaledVector(forward,y).addScaledVector(right,x);
 const moving=direction.lengthSq()>.02;
 if(moving){direction.normalize();moveWithCollision(player.position,direction.clone().multiplyScalar(dt*4.4),.58,1.75);player.rotation.y=Math.atan2(direction.x,direction.z);lastPlayerStep-=dt;if(lastPlayerStep<=0){playSfx('playerStep');lastPlayerStep=.42;}}
 infiniteWorld.update(player.position,dt);
 shootTimer=Math.max(0,shootTimer-dt);
 if(dodgeCooldown>0)dodgeCooldown=Math.max(0,dodgeCooldown-dt);
 if(dodgeTimer>0)dodgeTimer=Math.max(0,dodgeTimer-dt);
 const groundHeight=infiniteWorld.getHeight(player.position.x,player.position.z);
 if(!onGround){
  const previousY=player.position.y;verticalVelocity-=20*dt;player.position.y+=verticalVelocity*dt;
  let landingY=groundHeight;
  if(verticalVelocity<=0){const modelFloor=findModelFloorY(player.position.x,player.position.z,previousY,5);if(modelFloor!==null&&modelFloor>landingY)landingY=modelFloor;}
  if(player.position.y<=landingY){player.position.y=landingY;verticalVelocity=0;onGround=true;}
  resolveWorldCollision(player.position,.58,1.75);
 }else{
  const modelFloor=findModelFloorY(player.position.x,player.position.z,player.position.y+.18,1.2);
  player.position.y=modelFloor!==null&&modelFloor>=groundHeight-.12?Math.max(groundHeight,modelFloor):groundHeight;
 }
 const jumpClip=chooseAction(playerActions,['jump']);
 if(!onGround&&jumpClip)playAction(jumpClip);else if(shootTimer>0){const shoot=chooseAction(playerActions,moving?['run_shoot','walk_shoot','idle_shoot']:['idle_shoot']);if(shoot)playAction(shoot,'player');else setActorMotion(playerActions,moving,'player');}else setActorMotion(playerActions,moving,'player');
 temp.copy(player.position).add(new THREE.Vector3(0,2.4,0));
 const cameraOffset=new THREE.Vector3(Math.sin(yaw)*7,3.2+pitch*4,Math.cos(yaw)*7);
 const desired=temp.clone().add(cameraOffset);
 camera.position.lerp(desired,1-Math.exp(-dt*5));
 // ✨ Secousse caméra
 if(cameraShake>0){
  cameraShake=Math.max(0,cameraShake-dt*1.8);
  const s=cameraShake*.15;
  camera.position.x+=(Math.random()-.5)*s;
  camera.position.y+=(Math.random()-.5)*s;
  camera.position.z+=(Math.random()-.5)*s;
 }
 camera.lookAt(temp);updateAimAssist(dt);
}

/* ═══════════════════════════════════════════════════════════════
   ✨ EXPLOSION DE MORT SPECTACULAIRE
   ═══════════════════════════════════════════════════════════════ */
function spawnEnemyExplosion(position){
 playSfx('explosion');
 const group=new THREE.Group();
 group.position.copy(position);group.position.y+=.9;
 scene.add(group);

 const particles=[];
 const palette=[0xffd36b,0xff793f,0xff3f65,0x9cecff,0xffffff];

 // 32 particules en éventail 3D
 for(let i=0;i<32;i++){
  const size=.06+Math.random()*.12;
  const mesh=new THREE.Mesh(
   new THREE.SphereGeometry(size,6,5),
   new THREE.MeshBasicMaterial({color:palette[i%palette.length],transparent:true,opacity:1,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false})
  );
  mesh.position.set((Math.random()-.5)*.35,(Math.random()-.5)*.35,(Math.random()-.5)*.35);
  group.add(mesh);
  const speed=4+Math.random()*11;
  const theta=Math.random()*Math.PI*2,phi=Math.acos(2*Math.random()-1);
  particles.push({mesh,velocity:new THREE.Vector3(
   Math.sin(phi)*Math.cos(theta)*speed,
   Math.abs(Math.cos(phi))*speed*.8+2.5,
   Math.sin(phi)*Math.sin(theta)*speed
  )});
 }

 const ring=new THREE.Mesh(new THREE.TorusGeometry(.25,.09,8,32),new THREE.MeshBasicMaterial({color:0xffb34d,transparent:true,opacity:1,toneMapped:false}));
 ring.rotation.x=Math.PI/2;group.add(ring);

 const dome=new THREE.Mesh(new THREE.TorusGeometry(.22,.055,8,28),new THREE.MeshBasicMaterial({color:0x9cecff,transparent:true,opacity:.95,toneMapped:false}));
 group.add(dome);

 const light=new THREE.PointLight(0xffa040,24,18,2);light.position.y=.5;group.add(light);

 // ✨ Secousse caméra
 cameraShake=Math.max(cameraShake,.45);

 activeExplosions.push({group,particles,ring,dome,light,life:.95,maxLife:.95});
}
function updateExplosions(dt){
 for(let i=activeExplosions.length-1;i>=0;i--){
  const e=activeExplosions[i];e.life-=dt;
  const fade=Math.max(0,e.life/e.maxLife);
  for(const p of e.particles){
   p.velocity.y-=12*dt;
   p.mesh.position.addScaledVector(p.velocity,dt);
   p.mesh.material.opacity=fade;
   p.mesh.scale.setScalar(.5+fade*.5);
  }
  if(e.ring){e.ring.scale.setScalar(1+(1-fade)*7);e.ring.material.opacity=fade;}
  if(e.dome){e.dome.scale.setScalar(1+(1-fade)*5);e.dome.material.opacity=fade*.75;}
  if(e.light)e.light.intensity=24*fade*fade;
  if(e.life<=0){
   scene.remove(e.group);
   e.group.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
   activeExplosions.splice(i,1);
  }
 }
}
function spawnEnemyImpact(position,color=0xff4f78){
 const ring=new THREE.Mesh(new THREE.TorusGeometry(1.05,.075,8,28),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.9,toneMapped:false}));ring.rotation.x=Math.PI/2;ring.position.copy(position);ring.position.y=.09;scene.add(ring);
 const flash=new THREE.Mesh(new THREE.SphereGeometry(.42,10,8),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.7,toneMapped:false}));flash.position.copy(position).add(new THREE.Vector3(0,.8,0));scene.add(flash);
 setTimeout(()=>{scene.remove(ring,flash);ring.geometry.dispose();ring.material.dispose();flash.geometry.dispose();flash.material.dispose();},420);
}
function damagePlayer(amount,label){
 if(dodgeTimer>0){message.textContent='ESQUIVE RÉUSSIE — '+label;return;}
 playSfx('hurt');
 health=Math.max(0,health-amount);
 document.querySelector('#health-fill').style.width=health+'%';
 document.querySelector('#health-text').textContent=health+'%';
 // ✨ Feedback visuel : vignette + secousse
 flashDamageVignette(1);
 cameraShake=Math.max(cameraShake,.55);
 message.textContent=label+' — -'+amount+' PV';
 if(health<=0){message.textContent='GAME OVER — santé épuisée.';showGameOver();}
}
function enemyCanSeePlayer(actor,delta,distance){
 const closeRange=actor.proximityRadius??4.2;
 if(distance<=closeRange)return true;
 const range=actor.sightRange??34;
 if(distance>range)return false;
 const forwardV=new THREE.Vector3(Math.sin(actor.root.rotation.y),0,Math.cos(actor.root.rotation.y));
 const directionV=delta.clone().normalize();
 const halfFov=THREE.MathUtils.degToRad((actor.sightFov??110)*.5);
 if(forwardV.dot(directionV)<Math.cos(halfFov))return false;
 const eye=actor.root.position.clone().add(new THREE.Vector3(0,1.45,0));
 const target=player.position.clone().add(new THREE.Vector3(0,1.15,0));
 const ray=target.clone().sub(eye),length=ray.length();
 if(length<.01)return true;
 raycaster.set(eye,ray.normalize());raycaster.far=length;
 const blockers=worldOccluders.length?raycaster.intersectObjects(worldOccluders,false):[];
 return !blockers.length||blockers[0].distance>=length-.45;
}
function spawnEnemyAttackEffect(actor){
 const slash=new THREE.Group();
 for(let i=0;i<3;i++){
  const points=[new THREE.Vector3(-.62+i*.12,.78+i*.3,0),new THREE.Vector3(-.15+i*.12,1.25+i*.3,-.18),new THREE.Vector3(.48+i*.12,1.02+i*.3,0)];
  const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:i===1?0xffe2a1:0xff6b45,transparent:true,opacity:.95}));
  slash.add(line);
 }
 slash.position.copy(actor.root.position);slash.position.add(new THREE.Vector3(Math.sin(actor.root.rotation.y)*.48,0,Math.cos(actor.root.rotation.y)*.48));
 slash.rotation.y=actor.root.rotation.y;scene.add(slash);
 setTimeout(()=>{scene.remove(slash);slash.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});},360);
}
function updateEnemy(dt){
 enemySpawnTimer-=dt;const liveCount=enemyActors.filter(a=>a.health>0&&a.root.visible).length;
 if(enemySpawnTimer<=0){enemySpawnTimer=2.1;if(liveCount<maxActiveEnemies&&!enemySpawnBusy)void spawnNextEnemy();}
 for(const actor of enemyActors){
  if(actor.health<=0||!actor.root.visible)continue;
  actor.root.position.y=infiniteWorld.getHeight(actor.root.position.x,actor.root.position.z);
  const delta=player.position.clone().sub(actor.root.position);delta.y=0;
  const dist=delta.length(),seesPlayer=enemyCanSeePlayer(actor,delta,dist);
  if(seesPlayer){actor.aiState='chase';actor.lastKnownPlayerPosition=player.position.clone();actor.investigationTimer=actor.investigationDuration??4.5;}
  else if(actor.aiState==='chase'){actor.aiState='investigate';actor.investigationTimer=actor.investigationDuration??4.5;}
  if(actor.attackTimer>0){
   actor.attackTimer=Math.max(0,actor.attackTimer-dt);
   if(actor.attackAction)playAction(actor.attackAction,'enemy',actor);
   else{
    const phase=1-actor.attackTimer/.78;
    actor.root.rotation.x=Math.sin(phase*Math.PI)*-.16;
   }
   if(!actor.attackImpactDone&&actor.attackTimer<=.39){
    actor.attackImpactDone=true;
    const nowDist=actor.root.position.distanceTo(player.position);
    const facing=new THREE.Vector3(Math.sin(actor.root.rotation.y),0,Math.cos(actor.root.rotation.y));
    const toPlayer=player.position.clone().sub(actor.root.position);toPlayer.y=0;
    const inFront=toPlayer.lengthSq()<.001||facing.dot(toPlayer.normalize())>.25;
    if(nowDist<1.72&&inFront){
     damagePlayer(actor.id==='enemy-orc'?18:actor.id==='enemy-demon'?15:12,'COUP PORTÉ — '+actor.id.toUpperCase());
     spawnEnemyImpact(player.position,0xff593f);
    }else message.textContent='ATTAQUE ÉVITÉE — '+actor.id.toUpperCase();
   }
   if(actor.attackTimer<=0){actor.root.rotation.x=0;actor.attackAction=null;actor.attackLunge=0;setActorMotion(actor.actions,false,'enemy',actor);}
   continue;
  }
  if(actor.aiState==='investigate'){
   actor.investigationTimer=Math.max(0,(actor.investigationTimer??0)-dt);
   const last=actor.lastKnownPlayerPosition;
   if(!last||actor.investigationTimer<=0)actor.aiState='idle';
   else{
    const search=last.clone().sub(actor.root.position);search.y=0;
    if(search.length()<1.35)actor.aiState='idle';
    else{search.normalize();moveWithCollision(actor.root.position,search.clone().multiplyScalar(dt*actor.speed*1.25),.52);actor.root.rotation.y=Math.atan2(search.x,search.z);setActorMotion(actor.actions,true,'enemy',actor);continue;}
   }
  }
  if(actor.aiState!=='chase'){setActorMotion(actor.actions,false,'enemy',actor);continue;}
  actor.attackCooldown-=dt;
  const ranged=(actor.id==='enemy-alien'||actor.id==='enemy-demon')&&dist>3.8&&dist<24;
  if(ranged&&actor.attackCooldown<=0){
   actor.root.rotation.y=Math.atan2(delta.x,delta.z);
   actor.attackAction=chooseAction(actor.actions,['cast','spell','shoot','attack']);
   if(actor.attackAction)playAction(actor.attackAction,'enemy',actor);
   spawnEnemyBolt(actor);actor.attackCooldown=actor.id==='enemy-alien'?2.15:2.65;
   actor.attackTimer=.48;actor.attackImpactDone=true;continue;
  }
  if(dist>1.42){
   delta.normalize();const aggressiveSpeed=actor.speed*(dist<22?2.25:1.55);
   moveWithCollision(actor.root.position,delta.clone().multiplyScalar(dt*aggressiveSpeed),.52);
   actor.root.rotation.y=Math.atan2(delta.x,delta.z);setActorMotion(actor.actions,true,'enemy',actor);
   actor.footstepTimer-=dt;if(actor.footstepTimer<=0){if(dist<18)playSfx('enemyStep');actor.footstepTimer=.78+Math.random()*.38;}
  }else if(actor.attackCooldown<=0){
   actor.root.rotation.y=Math.atan2(delta.x,delta.z);
   actor.attackAction=chooseAction(actor.actions,actor.kind==='predator'?['attack','bite','claw','strike','melee','slash']:['attack','punch','slash','bite','claw','strike','melee']);
   actor.attackTimer=.78;actor.attackImpactDone=false;actor.attackLunge=.38;
   if(actor.attackAction)playAction(actor.attackAction,'enemy',actor);
   else{actor.root.rotation.x=-.12;}
   spawnEnemyAttackEffect(actor);spawnEnemyImpact(actor.root.position,0xff6b2f);playSfx('enemyAttack');
   actor.attackCooldown=actor.id==='enemy-orc'?1.35:1.08;
  }else setActorMotion(actor.actions,false,'enemy',actor);
 }
}
const collisionDirections=Array.from({length:8},(_,i)=>new THREE.Vector3(Math.cos(i*Math.PI/4),0,Math.sin(i*Math.PI/4)));
function nearbyCollisionMeshes(position,radius,actorHeight){
 return worldCollisionMeshes.filter(({bounds:b})=>b.maxX>=position.x-radius-1&&b.minX<=position.x+radius+1&&b.maxZ>=position.z-radius-1&&b.minZ<=position.z+radius+1&&b.maxY>=position.y-.25&&b.minY<=position.y+actorHeight+.25).map(item=>item.mesh);
}
function resolveWorldCollision(position,radius=.58,actorHeight=1.75){
 const candidates=nearbyCollisionMeshes(position,radius,actorHeight);if(!candidates.length)return;
 for(let pass=0;pass<2;pass++){
  let changed=false;
  for(const dir of collisionDirections){
   for(const height of [.28,Math.min(1.28,actorHeight*.72)]){
    const origin=new THREE.Vector3(position.x+dir.x*(radius+.16),position.y+height,position.z+dir.z*(radius+.16));
    raycaster.set(origin,dir.clone().negate());raycaster.near=0;raycaster.far=radius+.16;
    const hit=raycaster.intersectObjects(candidates,false)[0];
    if(!hit||hit.distance<=.08)continue;
    const normal=hit.face?hit.face.normal.clone().transformDirection(hit.object.matrixWorld):dir.clone();
    normal.y=0;if(normal.lengthSq()<.01)normal.copy(dir);normal.normalize();
    const push=Math.max(0,hit.distance-.08);position.x+=normal.x*push;position.z+=normal.z*push;changed=true;
   }
  }
  if(!changed)break;
 }
}
function findModelFloorY(x,z,fromY,range=3){
 const candidates=worldCollisionMeshes.filter(({bounds:b})=>x>=b.minX-.02&&x<=b.maxX+.02&&z>=b.minZ-.02&&z<=b.maxZ+.02&&b.maxY>=fromY-range&&b.minY<=fromY+.5).map(item=>item.mesh);
 if(!candidates.length)return null;
 raycaster.set(new THREE.Vector3(x,fromY+.28,z),new THREE.Vector3(0,-1,0));raycaster.near=0;raycaster.far=range+.28;
 const hits=raycaster.intersectObjects(candidates,false);
 for(const hit of hits){if(hit.point.y<=fromY+.18)return hit.point.y;}
 return null;
}
function moveWithCollision(position,delta,radius=.58,actorHeight=1.75){
 const steps=Math.max(1,Math.ceil(Math.max(Math.abs(delta.x),Math.abs(delta.z))/.18)),sx=delta.x/steps,sz=delta.z/steps;
 for(let i=0;i<steps;i++){position.x+=sx;resolveWorldCollision(position,radius,actorHeight);position.z+=sz;resolveWorldCollision(position,radius,actorHeight);}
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

/* ═══════════════════════════════════════════════════════════════
   ✨ animate() intègre les nouveaux updaters
   ═══════════════════════════════════════════════════════════════ */
function animate(){
 requestAnimationFrame(animate);
 const dt=Math.min(clock.getDelta(),.04);
 if(!gameOver)for(const mixer of mixers)mixer.update(dt);
 for(let i=activeProjectiles.length-1;i>=0;i--){const p=activeProjectiles[i];p.elapsed+=dt;const t=Math.min(1,p.elapsed/p.duration);p.group.position.copy(p.origin).addScaledVector(p.travel,t);if(t>=1){if(p.hitActor)registerProjectileHit(p.hitActor,p.hitPoint);scene.remove(p.group);p.group.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});activeProjectiles.splice(i,1);}}
 if(!gameOver){updatePlayer(dt);updateEnemy(dt);collectPickups(dt);updateEnemyBolts(dt);}
 updateEnemyHealthBars();updateExplosions(dt);
 updateDamageNumbers(dt);                     // ✨ NEW
 if(killStreakTimer>0){killStreakTimer-=dt;if(killStreakTimer<=0)killStreak=0;}
 for(let i=dodgeWinds.length-1;i>=0;i--){const w=dodgeWinds[i];w.life-=dt;w.group.position.addScaledVector(w.velocity,dt);for(const line of w.group.children)line.material.opacity=.82*Math.max(0,w.life/w.maxLife);if(w.life<=0){scene.remove(w.group);w.group.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});dodgeWinds.splice(i,1);}}
 if(shootHeld)fire();drawMinimap();
 const sunTime=clock.elapsedTime*.04+.8,sunY=Math.sin(sunTime);
 const daylight=THREE.MathUtils.clamp((sunY+.2)/.8,0,1),nightFactor=1-daylight;
 sun.position.set(Math.cos(sunTime)*85,sunY*90,30);
 sun.intensity=.06+daylight*2.8;
 ambientLight.intensity=.22+daylight*1.72;
 scene.background.setRGB(.012+daylight*.48,.018+daylight*.68,.045+daylight*.82);
 if(scene.fog){scene.fog.color.copy(scene.background);scene.fog.near=45+daylight*45;scene.fog.far=230+daylight*200;}
 updateFireflies(dt,nightFactor);
 renderer.render(scene,camera);
}
window.addEventListener('keydown',e=>{keys.add(e.code);if(e.code==='Space'){e.preventDefault();jump();}if(e.code==='Escape')document.exitPointerLock?.();});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('keydown',e=>{if(e.repeat)return;if(e.code==='ShiftLeft'||e.code==='ShiftRight')dodge();});
canvas.addEventListener('click',()=>{if(!isTouch)canvas.requestPointerLock?.();});
window.addEventListener('mousemove',e=>{if(document.pointerLockElement===canvas){yaw-=e.movementX*.0025;pitch=THREE.MathUtils.clamp(pitch-e.movementY*.002,-.35,.55);}});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
window.addEventListener('mousedown',e=>{if(e.button===0&&document.pointerLockElement===canvas){shootHeld=true;fire();}});
window.addEventListener('mouseup',e=>{if(e.button===0)shootHeld=false;});
window.addEventListener('keydown',e=>{if(e.code==='Space'&&document.pointerLockElement===canvas)fire();});
function jump(){if(onGround&&player){ensureAudio();playSfx('jump');verticalVelocity=11.4;onGround=false;playAction(chooseAction(playerActions,['jump']));}}
function resetInputs(){keys.clear();move.x=0;move.y=0;shootHeld=false;joyId=null;lookId=null;if(stick)stick.style.transform='translate(0,0)';}
window.addEventListener('blur',resetInputs);window.addEventListener('pagehide',()=>{resetInputs();stopCinematicMusic();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)resetInputs();});window.addEventListener('pointercancel',resetInputs);
const shootButton=document.querySelector('#shoot');
shootButton.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();shootHeld=true;if(shootButton.setPointerCapture)shootButton.setPointerCapture(e.pointerId);fire();});
shootButton.addEventListener('pointerup',e=>{e.preventDefault();shootHeld=false;});
shootButton.addEventListener('pointercancel',()=>{shootHeld=false;});
shootButton.addEventListener('lostpointercapture',()=>{shootHeld=false;});
shootButton.addEventListener('contextmenu',e=>e.preventDefault());
document.querySelector('#jump').addEventListener('pointerdown',e=>{e.preventDefault();jump();});
document.querySelector('#dodge').addEventListener('pointerdown',e=>{e.preventDefault();dodge();});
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
 const play=document.querySelector('#start-game');
 play.addEventListener('click',()=>{play.disabled=true;void start();});
 document.querySelector('#character-menu-status').textContent='Personnage prêt. Lance la mission.';
 boot.hidden=true;characterMenu.hidden=false;
}
bindGameOverActions();
prepareCharacterMenu();
