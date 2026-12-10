import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';

const canvas=document.querySelector('#game-canvas');
const boot=document.querySelector('#boot');
const status=document.querySelector('#boot-status');
const hud=document.querySelector('#hud');
const fatal=document.querySelector('#fatal');
const fatalText=document.querySelector('#fatal-text');
const message=document.querySelector('#message');
const isTouch=matchMedia('(pointer: coarse)').matches||navigator.maxTouchPoints>0||/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
if(isTouch)document.documentElement.classList.add('touch-device');
function requestLandscape(){
 try{const lock=screen.orientation?.lock;if(typeof lock==='function')lock.call(screen.orientation,'landscape').catch(()=>{});}catch{}
}
if(isTouch){
 window.addEventListener('pointerdown',requestLandscape,{once:true,passive:true});
 window.addEventListener('touchstart',requestLandscape,{once:true,passive:true});
}
const clock=new THREE.Clock();
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x131d24);
scene.fog=new THREE.FogExp2(0x202d2c,isTouch ? 0.00225 : 0.00195);
const camera=new THREE.PerspectiveCamera(65,innerWidth/innerHeight,.1,1400);
const renderer=new THREE.WebGLRenderer({canvas,antialias:!isTouch,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,isTouch?1.35:1.8));
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=!isTouch;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.16;
scene.add(new THREE.HemisphereLight(0xb9d7ed,0x354a32,1.08));
const sun=new THREE.DirectionalLight(0xd7e8f5,1.02);
sun.position.set(-35,65,25);sun.castShadow=!isTouch;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.near=1;sun.shadow.camera.far=180;sun.shadow.bias=-.00018;scene.add(sun);
const playerTorch=new THREE.SpotLight(0xffedcf,isTouch?76:88,43,Math.PI/3.5,.52,1.05);playerTorch.castShadow=false;scene.add(playerTorch);scene.add(playerTorch.target);
const playerAura=new THREE.PointLight(0x9cddff,isTouch?11:13,8.5,1.8);scene.add(playerAura);

// Relief procédural inspiré de la forêt infinie : bruit fractal continu et terrain raccordé entre chunks.
function latticeHash(ix,iz){
 let h=(Math.imul(ix|0,374761393)+Math.imul(iz|0,668265263))|0;
 h=Math.imul(h^(h>>>13),1274126177);
 return ((h^(h>>>16))>>>0)/2147483647.5-1;
}
function perlin2(x,z){
 const x0=Math.floor(x),z0=Math.floor(z),fx=x-x0,fz=z-z0;
 const fade=t=>t*t*t*(t*(t*6-15)+10),u=fade(fx),v=fade(fz);
 const dot=(ix,iz,dx,dz)=>{const angle=(latticeHash(ix,iz)+1)*Math.PI;return Math.cos(angle)*dx+Math.sin(angle)*dz;};
 const a=dot(x0,z0,fx,fz),b=dot(x0+1,z0,fx-1,fz),c=dot(x0,z0+1,fx,fz-1),d=dot(x0+1,z0+1,fx-1,fz-1);
 const lerp=(t,p,q)=>p+(q-p)*t;
 return lerp(v,lerp(u,a,b),lerp(u,c,d))*1.42;
}
function fbm(x,z,octaves=4){
 let value=0,amplitude=.5,frequency=1,total=0;
 for(let i=0;i<octaves;i++){value+=perlin2(x*frequency,z*frequency)*amplitude;total+=amplitude;frequency*=2.02;amplitude*=.5;}
 return value/total;
}
function terrainHeight(x,z){
 const macro=fbm(x*.006,z*.006,5)*11.5;
 const detail=fbm(x*.027+17,z*.027-9,3)*2.1;
 const micro=perlin2(x*.12-31,z*.12+13)*.34;
 const broad=Math.sin(x*.012+Math.sin(z*.009))*1.1+Math.cos(z*.015-x*.006)*.8;
 const hill=(cx,cz,rx,rz,h)=>h*Math.exp(-(((x-cx)/rx)**2+((z-cz)/rz)**2));
 const forest=hill(-205,-205,105,100,4.2)+hill(-245,-155,58,78,2.5);
 const canyon=hill(220,215,110,90,3.6)+Math.max(0,Math.sin(x*.025+z*.018))*1.1;
 const plains=hill(10,30,125,95,1.0);
 const highlands=hill(20,260,100,75,5.0)+hill(-50,230,55,65,2.8);
 const dunes=(x>135&&z>125)?Math.sin(x*.027+Math.cos(z*.018))*1.0:0;
 const plainBlend=Math.exp(-(((x-0)/130)**2+((z-15)/90)**2));
 const seaBasin=-6.0*Math.exp(-(((x-155)/92)**2+((z-75)/62)**2));
 return (macro+detail+micro+broad)*(1-plainBlend*.68)+forest+canyon+plains+highlands+dunes+seaBasin;
}
// Chunks de forêt sombre : arbres variés, sous-bois, fougères, buissons et rochers.
const CHUNK_SIZE=160,terrainChunks=new Map(),fireflyClouds=[];
const terrainMaterial=new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:1});
const chunkCoord=v=>Math.floor(v/CHUNK_SIZE);
function seededRandom(seed){let x=seed|0;return()=>{x=(x+0x6D2B79F5)|0;let t=Math.imul(x^(x>>>15),1|x);t^=t+Math.imul(t^(t>>>7),61|t);return((t^(t>>>14))>>>0)/4294967296;};}
function buildTerrainChunk(cx,cz){
 const key=cx+','+cz;if(terrainChunks.has(key))return;
 const group=new THREE.Group(),segments=isTouch?22:34;
 const geo=new THREE.PlaneGeometry(CHUNK_SIZE,CHUNK_SIZE,segments,segments),p=geo.attributes.position,colors=[];
 for(let i=0;i<p.count;i++){
  const wx=cx*CHUNK_SIZE+p.getX(i),wz=cz*CHUNK_SIZE-p.getY(i),h=terrainHeight(wx,wz);
  p.setZ(i,h);
  const humidity=fbm(wx*.014+120,wz*.014-70,3),rock=THREE.MathUtils.clamp((h-5)/19,0,.5);
  const shade=THREE.MathUtils.clamp(.86+h*.009,.68,1.08);
  colors.push((.105+Math.max(0,humidity)*.045+rock*.10)*shade,(.145+Math.max(0,humidity)*.065-rock*.035)*shade,(.095+Math.max(0,humidity)*.035-rock*.045)*shade);
 }
 geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
 const floor=new THREE.Mesh(geo,terrainMaterial);floor.rotation.x=-Math.PI/2;floor.position.set(cx*CHUNK_SIZE,0,cz*CHUNK_SIZE);floor.receiveShadow=true;group.add(floor);
 const rand=seededRandom((cx*73856093)^(cz*19349663)^0x51f15e),dummy=new THREE.Object3D();
 const pineTrunks=[],pineCrowns=[],oakTrunks=[],oakCrowns=[],grass=[],ferns=[],bushes=[],rocks=[],colliders=[];
 const treeCount=isTouch?10:18;
 const trunkGeo=new THREE.CylinderGeometry(.15,.42,5.2,8);trunkGeo.translate(0,2.6,0);
 const pineGeo=new THREE.ConeGeometry(2.05,7.1,8);pineGeo.translate(0,6.1,0);
 const oakTrunkGeo=new THREE.CylinderGeometry(.25,.62,4.6,8);oakTrunkGeo.translate(0,2.3,0);
 const oakCrownGeo=new THREE.IcosahedronGeometry(2.35,1);oakCrownGeo.translate(0,5.6,0);
 const fernGeo=new THREE.BufferGeometry(),fernVertices=[];
 for(let f=0;f<8;f++){const angle=f/8*Math.PI*2,dx=Math.cos(angle),dz=Math.sin(angle),px=-dz*.11,pz=dx*.11,len=.65+rand()*.5;
  fernVertices.push(0,.04,0,dx*len*.55-px,.48,dz*len*.55-pz,dx*len,.24,dz*len,
   0,.04,0,dx*len*.55+px,.48,dz*len*.55+pz,dx*len,.24,dz*len);}
 fernGeo.setAttribute('position',new THREE.Float32BufferAttribute(fernVertices,3));fernGeo.computeVertexNormals();
 const grassGeo=new THREE.BufferGeometry(),grassVertices=[];
 for(let blade=0;blade<6;blade++){const angle=blade/6*Math.PI*2,dx=Math.cos(angle),dz=Math.sin(angle),w=.035+rand()*.018,len=.42+rand()*.48,lean=.12+rand()*.2,px=-dz*w,pz=dx*w;
  grassVertices.push(dx*.09-px,0,dz*.09-pz,dx*.09+px,0,dz*.09+pz,dx*lean,len,dz*lean);}
 grassGeo.setAttribute('position',new THREE.Float32BufferAttribute(grassVertices,3));grassGeo.computeVertexNormals();
 const bushGeo=new THREE.DodecahedronGeometry(.78,1);
 const rockGeo=new THREE.DodecahedronGeometry(1,0);
 function setMatrix(list,x,y,z,sx,sy,sz,rotation=0){
  dummy.position.set(x,y,z);dummy.rotation.set(0,rotation,0);dummy.scale.set(sx,sy,sz);dummy.updateMatrix();list.push(dummy.matrix.clone());
 }
 for(let i=0;i<treeCount;i++){
  const x=cx*CHUNK_SIZE+(rand()-.5)*CHUNK_SIZE,z=cz*CHUNK_SIZE+(rand()-.5)*CHUNK_SIZE;
  if(Math.hypot(x,z)<13)continue;
  const y=terrainHeight(x,z),scale=.72+rand()*1.12,rotation=rand()*Math.PI*2,broad=rand()<.43;
  if(broad){
   setMatrix(oakTrunks,x,y+2.3*scale,z,scale,scale,scale,rotation);
   for(let crown=0;crown<3;crown++)setMatrix(oakCrowns,x+(rand()-.5)*.8*scale,y+(4.8+crown*.72)*scale,z+(rand()-.5)*.8*scale,scale*(.78+rand()*.32),scale*(.72+rand()*.3),scale*(.78+rand()*.32),rotation+crown);
  }else{
   setMatrix(pineTrunks,x,y+2.6*scale,z,scale,scale,scale,rotation);
   for(let tier=0;tier<3;tier++)setMatrix(pineCrowns,x,y+(4.3+tier*1.0)*scale,z,scale*(1.22-tier*.22),scale*(.92-tier*.12),scale*(1.22-tier*.22),rotation);
  }
  colliders.push({x,z,radius:.48*scale,id:'forest-tree-'+key});
 }
 const grassCount=isTouch?190:390,fernCount=isTouch?28:52,bushCount=isTouch?15:28,rockCount=isTouch?7:13;
 function scatter(list,count,min,max,offset=0){for(let i=0;i<count;i++){const x=cx*CHUNK_SIZE+(rand()-.5)*CHUNK_SIZE,z=cz*CHUNK_SIZE+(rand()-.5)*CHUNK_SIZE,y=terrainHeight(x,z);if(Math.hypot(x,z)<8)continue;const size=min+rand()*(max-min);setMatrix(list,x,y+offset,z,size,size*(.7+rand()*.8),size,rand()*Math.PI*2);}}
 scatter(grass,grassCount,.65,1.55,.015);scatter(ferns,fernCount,.65,1.35,.02);scatter(bushes,bushCount,.65,1.5,.35);scatter(rocks,rockCount,.55,1.65,.12);
 const fireflyPositions=[],fireflyColors=[],fireflyCount=isTouch?30:54,neonPalette=[new THREE.Color(0x66ffd1),new THREE.Color(0x78dfff),new THREE.Color(0xc0ff72),new THREE.Color(0xffd477)];
 for(let i=0;i<fireflyCount;i++){const x=cx*CHUNK_SIZE+(rand()-.5)*CHUNK_SIZE,z=cz*CHUNK_SIZE+(rand()-.5)*CHUNK_SIZE,y=terrainHeight(x,z)+.45+rand()*2.15,c=neonPalette[Math.floor(rand()*neonPalette.length)];fireflyPositions.push(x,y,z);fireflyColors.push(c.r,c.g,c.b);}
 const fireflyGeo=new THREE.BufferGeometry();fireflyGeo.setAttribute('position',new THREE.Float32BufferAttribute(fireflyPositions,3));fireflyGeo.setAttribute('color',new THREE.Float32BufferAttribute(fireflyColors,3));
 const fireflies=new THREE.Points(fireflyGeo,new THREE.PointsMaterial({size:isTouch ? 0.12 : 0.16,vertexColors:true,transparent:true,opacity:.82,blending:THREE.AdditiveBlending,depthWrite:false,sizeAttenuation:true}));fireflies.frustumCulled=true;group.add(fireflies);fireflyClouds.push({points:fireflies,phase:rand()*Math.PI*2});
 function addInstances(geometry,material,matrices,cast=false){
  if(!matrices.length)return;
  const mesh=new THREE.InstancedMesh(geometry,material,matrices.length);
  matrices.forEach((matrix,index)=>mesh.setMatrixAt(index,matrix));mesh.instanceMatrix.needsUpdate=true;
  mesh.castShadow=cast&&!isTouch;mesh.receiveShadow=cast;mesh.computeBoundingBox();group.add(mesh);
 }
 addInstances(trunkGeo,new THREE.MeshStandardMaterial({color:0x38291f,roughness:1}),pineTrunks,true);
 addInstances(pineGeo,new THREE.MeshStandardMaterial({color:0x172f22,roughness:1}),pineCrowns,true);
 addInstances(oakTrunkGeo,new THREE.MeshStandardMaterial({color:0x493326,roughness:1}),oakTrunks,true);
 addInstances(oakCrownGeo,new THREE.MeshStandardMaterial({color:0x29432c,roughness:1}),oakCrowns,true);
 addInstances(grassGeo,new THREE.MeshStandardMaterial({color:0x344b25,roughness:1,side:THREE.DoubleSide}),grass);
 addInstances(fernGeo,new THREE.MeshStandardMaterial({color:0x315b32,roughness:1,side:THREE.DoubleSide}),ferns);
 addInstances(bushGeo,new THREE.MeshStandardMaterial({color:0x1c3824,roughness:1}),bushes,true);
 addInstances(rockGeo,new THREE.MeshStandardMaterial({color:0x34383a,roughness:1}),rocks,true);
 scene.add(group);for(const collider of colliders)registerWorldCollider(collider);terrainChunks.set(key,{group,geo,colliders,fireflies});
}
function updateInfiniteWorld(){
 if(!player)return;const cx=chunkCoord(player.position.x),cz=chunkCoord(player.position.z),radius=2,keep=new Set();
 for(let x=cx-radius;x<=cx+radius;x++)for(let z=cz-radius;z<=cz+radius;z++){const key=x+','+z;keep.add(key);buildTerrainChunk(x,z);}
 for(const [key,chunk] of terrainChunks){if(keep.has(key))continue;scene.remove(chunk.group);chunk.geo.dispose();for(const c of chunk.colliders)unregisterWorldCollider(c);fireflyClouds.splice(0,fireflyClouds.length,...fireflyClouds.filter(f=>f.points!==chunk.fireflies));chunk.group.traverse(o=>{if(o.isInstancedMesh||o.isPoints){o.geometry.dispose();if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material.dispose();}});terrainChunks.delete(key);}
}
const arena=new THREE.Group();scene.add(arena);
const glow=new THREE.PointLight(0x47caff,24,38);glow.position.set(0,5,-12);scene.add(glow);
const loader=new GLTFLoader();
const mixers=[];
const worldColliders=[];
const worldOccluders=[];
const worldOccluderGrid=new Map();
const worldCollisionMeshes=[];
const worldCollisionGrid=new Map();
const COLLISION_CELL=24;
const worldColliderGrid=new Map();
function colliderBounds(c){return Number.isFinite(c.radius)?{minX:c.x-c.radius,maxX:c.x+c.radius,minZ:c.z-c.radius,maxZ:c.z+c.radius}:{minX:c.minX,maxX:c.maxX,minZ:c.minZ,maxZ:c.maxZ};}
function registerWorldCollider(c){worldColliders.push(c);const b=colliderBounds(c);for(let x=Math.floor(b.minX/COLLISION_CELL);x<=Math.floor(b.maxX/COLLISION_CELL);x++)for(let z=Math.floor(b.minZ/COLLISION_CELL);z<=Math.floor(b.maxZ/COLLISION_CELL);z++){const key=x+','+z;let bucket=worldColliderGrid.get(key);if(!bucket){bucket=[];worldColliderGrid.set(key,bucket);}bucket.push(c);}}
function unregisterWorldCollider(c){const i=worldColliders.indexOf(c);if(i>=0)worldColliders.splice(i,1);const b=colliderBounds(c);for(let x=Math.floor(b.minX/COLLISION_CELL);x<=Math.floor(b.maxX/COLLISION_CELL);x++)for(let z=Math.floor(b.minZ/COLLISION_CELL);z<=Math.floor(b.maxZ/COLLISION_CELL);z++){const bucket=worldColliderGrid.get(x+','+z);if(!bucket)continue;const at=bucket.indexOf(c);if(at>=0)bucket.splice(at,1);}}
function nearbyWorldColliders(x,z,range){const found=new Set();for(let cx=Math.floor((x-range)/COLLISION_CELL);cx<=Math.floor((x+range)/COLLISION_CELL);cx++)for(let cz=Math.floor((z-range)/COLLISION_CELL);cz<=Math.floor((z+range)/COLLISION_CELL);cz++)for(const c of worldColliderGrid.get(cx+','+cz)||[])found.add(c);return found;}
function registerWorldOccluder(mesh,box){
 worldOccluders.push(mesh);const bounds=box||new THREE.Box3().setFromObject(mesh);
 for(let x=Math.floor(bounds.min.x/COLLISION_CELL);x<=Math.floor(bounds.max.x/COLLISION_CELL);x++)for(let z=Math.floor(bounds.min.z/COLLISION_CELL);z<=Math.floor(bounds.max.z/COLLISION_CELL);z++){const key=x+','+z;let bucket=worldOccluderGrid.get(key);if(!bucket){bucket=[];worldOccluderGrid.set(key,bucket);}bucket.push(mesh);}
}
function intersectWorldOccluders(origin,direction,maxDistance){
 if(!worldOccluders.length)return [];
 const endX=origin.x+direction.x*maxDistance,endZ=origin.z+direction.z*maxDistance;
 const minX=Math.floor(Math.min(origin.x,endX)/COLLISION_CELL),maxX=Math.floor(Math.max(origin.x,endX)/COLLISION_CELL);
 const minZ=Math.floor(Math.min(origin.z,endZ)/COLLISION_CELL),maxZ=Math.floor(Math.max(origin.z,endZ)/COLLISION_CELL);
 const candidates=new Set();
 for(let x=minX;x<=maxX;x++)for(let z=minZ;z<=maxZ;z++)for(const mesh of worldOccluderGrid.get(x+','+z)||[])candidates.add(mesh);
 if(!candidates.size)return [];
 raycaster.set(origin,direction);raycaster.far=maxDistance;
 return raycaster.intersectObjects([...candidates],false);
}
function registerWorldCollisionMesh(mesh,box=null){
 const entry={mesh,box:box||new THREE.Box3().setFromObject(mesh)};worldCollisionMeshes.push(entry);
 for(let x=Math.floor(entry.box.min.x/COLLISION_CELL);x<=Math.floor(entry.box.max.x/COLLISION_CELL);x++)for(let z=Math.floor(entry.box.min.z/COLLISION_CELL);z<=Math.floor(entry.box.max.z/COLLISION_CELL);z++){const key=x+','+z;let bucket=worldCollisionGrid.get(key);if(!bucket){bucket=[];worldCollisionGrid.set(key,bucket);}bucket.push(entry);}
}
function nearbyWorldCollisionMeshes(x,z,range=2){
 const found=new Set();for(let cx=Math.floor((x-range)/COLLISION_CELL);cx<=Math.floor((x+range)/COLLISION_CELL);cx++)for(let cz=Math.floor((z-range)/COLLISION_CELL);cz<=Math.floor((z+range)/COLLISION_CELL);cz++){for(const entry of worldCollisionGrid.get(cx+','+cz)||[])found.add(entry);}
 return [...found].filter(e=>e.box.min.x<=x+range&&e.box.max.x>=x-range&&e.box.min.z<=z+range&&e.box.max.z>=z-range);
}
function unregisterWorldCollisionMesh(mesh){
 const index=worldCollisionMeshes.findIndex(entry=>entry.mesh===mesh);if(index<0)return;const [entry]=worldCollisionMeshes.splice(index,1);
 for(const bucket of worldCollisionGrid.values()){const i=bucket.indexOf(entry);if(i>=0)bucket.splice(i,1);}
}
const objectLabels=[];
const objectRegistry=[];
let proceduralObjectCount=0;
const actorAssetCache=new Map();
let audioContext=null,masterGain=null,footstepClock=0,dodgeWind=null,sfxScale=1;
function ensureAudio(){
 const AudioCtor=window.AudioContext||window.webkitAudioContext;if(!AudioCtor)return null;
 if(!audioContext){audioContext=new AudioCtor();masterGain=audioContext.createGain();masterGain.gain.value=.32;masterGain.connect(audioContext.destination);}
 if(audioContext.state==='suspended')audioContext.resume().catch(()=>{});return audioContext;
}
function tone(freq,duration,type='sine',volume=.12,endFreq=freq){
 const ctx=ensureAudio();if(!ctx)return;const now=ctx.currentTime,osc=ctx.createOscillator(),gain=ctx.createGain();osc.type=type;osc.frequency.setValueAtTime(freq,now);osc.frequency.exponentialRampToValueAtTime(Math.max(20,endFreq),now+duration);gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume*sfxScale),now+.012);gain.gain.exponentialRampToValueAtTime(.0001,now+duration);osc.connect(gain);gain.connect(masterGain);osc.start(now);osc.stop(now+duration+.025);
}
function noiseBurst(duration=.2,volume=.12,filterFreq=900){
 const ctx=ensureAudio();if(!ctx)return;const length=Math.max(1,Math.floor(ctx.sampleRate*duration)),buffer=ctx.createBuffer(1,length,ctx.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*(1-i/length);
 const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();src.buffer=buffer;filter.type='lowpass';filter.frequency.value=filterFreq;gain.gain.setValueAtTime(volume*sfxScale,ctx.currentTime);gain.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+duration);src.connect(filter);filter.connect(gain);gain.connect(masterGain);src.start();
}
function playSfx(kind,position=null){
 const ctx=ensureAudio();if(!ctx)return;const previousScale=sfxScale;
 if(position&&player){const distance=position.distanceTo(player.position);sfxScale=THREE.MathUtils.clamp(1-distance/58,.12,1);}
 if(kind==='walk'){tone(92,.055,'triangle',.035,58);noiseBurst(.045,.025,420);}
 else if(kind==='jump'){tone(170,.16,'sine',.12,420);noiseBurst(.12,.07,1100);}
 else if(kind==='land'){tone(72,.12,'triangle',.1,38);noiseBurst(.08,.06,300);}
 else if(kind==='shoot'){tone(185,.075,'square',.18,62);tone(74,.14,'triangle',.12,32);noiseBurst(.085,.17,2600);}
 else if(kind==='dodge'){tone(420,.22,'sine',.09,95);noiseBurst(.32,.2,2400);}
 else if(kind==='menuOpen'){tone(360,.09,'sine',.075,620);tone(620,.13,'sine',.055,880);}
 else if(kind==='menuClose'){tone(620,.09,'sine',.06,350);}
 else if(kind==='menuSelect'){tone(520,.075,'triangle',.09,760);tone(780,.11,'sine',.045,980);}
 else if(kind==='uiClick'){tone(430,.045,'square',.035,330);}
 else if(kind==='monsterGrowl'){tone(92,.34,'sawtooth',.13,43);tone(48,.42,'triangle',.12,28);noiseBurst(.24,.09,360);}
 else if(kind==='monsterStep'){tone(58,.10,'triangle',.11,34);noiseBurst(.075,.075,230);}
 else if(kind==='monsterAttack'){tone(155,.13,'sawtooth',.14,48);tone(68,.2,'triangle',.12,30);noiseBurst(.18,.15,850);}
 else if(kind==='monsterHit'){tone(240,.07,'square',.10,95);noiseBurst(.075,.10,1200);}
 else if(kind==='monsterDeath'){tone(180,.25,'sawtooth',.12,38);tone(95,.36,'triangle',.11,24);noiseBurst(.22,.09,520);}
 else if(kind==='monsterExplode'){tone(58,.48,'sawtooth',.22,24);tone(115,.32,'triangle',.16,32);noiseBurst(.38,.28,620);}
 else if(kind==='beeBuzz'){tone(118,.18,'sawtooth',.045,104);tone(126,.16,'square',.022,118);}
 else if(kind==='beeAttack'){tone(330,.16,'sawtooth',.13,75);tone(95,.22,'triangle',.12,36);noiseBurst(.2,.16,1800);}
 else if(kind==='enemyProjectile'){tone(560,.12,'sawtooth',.07,180);noiseBurst(.13,.06,2400);}
 else if(kind==='playerHurt'){tone(115,.16,'triangle',.16,42);noiseBurst(.14,.12,500);}
 else if(kind==='pickup'){tone(520,.09,'sine',.08,780);tone(780,.14,'sine',.07,1120);}
 else if(kind==='weaponSwitch'){tone(280,.07,'square',.055,460);tone(460,.08,'triangle',.04,320);}
 else if(kind==='missionComplete'){tone(523,.18,'sine',.11,523);tone(659,.18,'sine',.11,659);tone(784,.34,'sine',.13,1046);}
 else if(kind==='gameOver'){tone(180,.35,'sawtooth',.13,65);tone(110,.55,'triangle',.12,32);}
 sfxScale=previousScale;
}
function unlockAudio(){ensureAudio();window.removeEventListener('pointerdown',unlockAudio);window.removeEventListener('keydown',unlockAudio);}
window.addEventListener('pointerdown',unlockAudio,{passive:true});window.addEventListener('keydown',unlockAudio);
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
 ['zombie-prop',[-55,0,205],2.5],['workbench',[95,0,255],3.5],
 // Densification des biomes avec les vrais modèles GLB déjà catalogués
 ['tree-pine',[-150,0,-175],3.1],['tree-pine',[-175,0,-220],3.4],['tree-oak',[-245,0,-235],3.2],['tree-autumn',[-225,0,-265],3],['bush',[-165,0,-145],3],['bush',[-235,0,-175],3.2],['grass-patch',[-195,0,-225],4.2],['rock-large',[-155,0,-250],4.5],['rock-large',[-275,0,-145],4.8],['cliff',[-285,0,-235],7],
 ['cactus-tall',[165,0,205],4.2],['cactus-tall',[265,0,245],4.8],['palm-tree',[245,0,175],5.5],['palm-tree',[185,0,275],5.2],['rock-large',[285,0,235],5.4],['rock-small',[245,0,285],3.4],['waterfall-rock',[280,0,195],10],
 ['city-building-a',[-165,0,190],4.1],['city-building-b',[-255,0,155],4.6],['city-building-c',[-225,0,245],4.2],['industrial-building',[-285,0,205],4.8],['car-sedan',[-195,0,250],1.8],['car-suv',[-255,0,275],1.9],['truck',[-175,0,145],2],['street-light',[-245,0,125],4],['street-light-double',[-190,0,275],4],['barricade',[-270,0,180],2.8],['military-fence',[-205,0,285],3.2],
 ['sci-room-large',[185,0,-165],19],['sci-room-large',[285,0,-245],18],['sci-corridor',[245,0,-175],14],['sci-corridor-corner',[190,0,-235],11],['sci-gate-lasers',[275,0,-190],13],['sci-generator',[225,0,-245],4.5],['sci-wireless-machine',[285,0,-120],3.5],['sci-turret',[175,0,-145],4],['sci-barrels',[260,0,-275],4.2],['sci-crate',[190,0,-285],4],['sci-computer',[285,0,-285],3.2],['sci-meteor',[165,0,-275],8],
 ['factory',[-95,0,245],4.2],['factory',[-5,0,285],4.5],['tower-a',[80,0,285],22],['factory-robot-arm',[105,0,235],5.5],['workbench',[-105,0,285],3.5],['survival-barrel',[35,0,235],2],['crate',[65,0,245],2]
];
// Props espacés et répartis dans les cinq biomes.
{
 const scatter=seededRandom(0x4e454255),pools=[['crate','survival-barrel','workbench','street-light'],['tree-oak','tree-pine','bush','rock-large'],['cactus-tall','palm-tree','rock-small','waterfall-rock'],['city-building-a','car-sedan','truck','barricade'],['sci-generator','sci-computer','sci-crate','sci-turret']],centers=[[-205,-205],[-205,205],[220,215],[230,-205],[20,260]];
 for(let zone=0;zone<centers.length;zone++){const [cx,cz]=centers[zone];for(let n=0;n<10;n++){const angle=scatter()*Math.PI*2,distance=24+scatter()*72,id=pools[zone][Math.floor(scatter()*pools[zone].length)];worldAssets.push([id,[cx+Math.cos(angle)*distance,0,cz+Math.sin(angle)*distance],id.includes('tree')?2.8:id.includes('building')?3.1:1.8]);}}
}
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
 const water=new THREE.Mesh(new THREE.PlaneGeometry(165,135,32,26),new THREE.MeshStandardMaterial({color:0x167e9e,roughness:.2,metalness:.16,transparent:true,opacity:.88}));
 water.rotation.x=-Math.PI/2;water.position.set(150,-1.05,75);scene.add(water);
 const lakeRing=new THREE.Mesh(new THREE.RingGeometry(48,57,80),new THREE.MeshBasicMaterial({color:0x65d9f2,transparent:true,opacity:.55,side:THREE.DoubleSide}));lakeRing.rotation.x=-Math.PI/2;lakeRing.position.set(150,-.98,75);scene.add(lakeRing);
 const roadMat=new THREE.MeshStandardMaterial({color:0x343b40,roughness:.95});
 for(const [x,z,length,rotation] of [[-100,0,440,Math.PI/2],[30,-90,360,0],[0,170,400,Math.PI/2]]){
  const road=new THREE.Mesh(new THREE.PlaneGeometry(10,length),roadMat);road.rotation.x=-Math.PI/2;road.rotation.z=rotation;road.position.set(x,.012,z);scene.add(road);
 }
}
function buildProceduralNature(){
 const trunkGeo=new THREE.CylinderGeometry(.16,.28,3.1,7);
 const trunkMat=new THREE.MeshStandardMaterial({color:0x60452f,roughness:1});
 const pineGeo=new THREE.ConeGeometry(1.65,3.25,9);
 const pineMat=new THREE.MeshStandardMaterial({color:0x244b37,roughness:1});
 const oakGeo=new THREE.SphereGeometry(1.15,10,8);
 const oakMat=new THREE.MeshStandardMaterial({color:0x477448,roughness:1});
 const trunkMatrices=[],pineMatrices=[],oakMatrices=[];
 const dummy=new THREE.Object3D();
 function tree(x,z,size,broad=false){
  const y=terrainHeight(x,z),rot=Math.random()*Math.PI*2;
  registerWorldCollider({x,z,radius:.42*size,id:'tree-procedural'});const treeNumber=worldAssets.length+(++proceduralObjectCount);objectRegistry.push({number:treeNumber,id:broad?'chêne procédural':'pin procédural',position:new THREE.Vector3(x,y,z),size:new THREE.Vector3(size*2,size*7,size*2)});makeObjectLabel(treeNumber,broad?'ARBRE — FEUILLU':'ARBRE — CONIFÈRE',new THREE.Vector3(x,y+7*size,z));
  dummy.position.set(x,y+1.55*size,z);dummy.rotation.set(0,rot,0);dummy.scale.set(size,size,size);dummy.updateMatrix();trunkMatrices.push(dummy.matrix.clone());
  if(broad){for(let l=0;l<4;l++){dummy.position.set(x+(Math.random()-.5)*.75*size,y+(3.45+Math.floor(l/2)*.65)*size,z+(Math.random()-.5)*.75*size);dummy.rotation.set(0,rot+l*.7,0);dummy.scale.set(size*(1.05-l*.08),size*(1.0-l*.09),size*(1.05-l*.08));dummy.updateMatrix();oakMatrices.push(dummy.matrix.clone());}}
  else{for(let l=0;l<3;l++){dummy.position.set(x,y+(2.55+l*.82)*size,z);dummy.rotation.set(0,rot,0);dummy.scale.set(size*(1.18-l*.2),size*(1.08-l*.12),size*(1.18-l*.2));dummy.updateMatrix();pineMatrices.push(dummy.matrix.clone());}}
 }
 // Sous-bois épais, clairières et bosquets épars dans les plaines.
 for(let i=0;i<375;i++){const a=Math.random()*Math.PI*2,r=Math.sqrt(Math.random())*92;tree(-205+Math.cos(a)*r,-205+Math.sin(a)*r,.72+Math.random()*.72,Math.random()<.58);}
 for(let i=0;i<186;i++){const x=-95+Math.random()*190,z=-55+Math.random()*155;if(Math.hypot(x+205,z+205)>115)tree(x,z,.55+Math.random()*.65,Math.random()<.7);}
 for(let i=0;i<114;i++){const x=-25+Math.random()*155,z=70+Math.random()*115;tree(x,z,.5+Math.random()*.7,Math.random()<.45);}
 function addInstances(geo,mat,matrices,solid=false){
  if(!matrices.length)return null;
  const mesh=new THREE.InstancedMesh(geo,mat,matrices.length);
  matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.instanceMatrix.needsUpdate=true;mesh.castShadow=!isTouch;mesh.receiveShadow=true;mesh.computeBoundingBox();scene.add(mesh);if(solid)registerWorldCollisionMesh(mesh);return mesh;
 }
 addInstances(trunkGeo,trunkMat,trunkMatrices);addInstances(pineGeo,pineMat,pineMatrices);addInstances(oakGeo,oakMat,oakMatrices);
 // Rochers et cactus stylisés pour casser les grandes surfaces nues du canyon.
 const rockGeo=new THREE.DodecahedronGeometry(1,0),rockMat=new THREE.MeshStandardMaterial({color:0x92704d,roughness:1});
 const rocks=new THREE.InstancedMesh(rockGeo,rockMat,52);
 for(let i=0;i<52;i++){const a=Math.random()*Math.PI*2,r=25+Math.random()*90,x=220+Math.cos(a)*r,z=215+Math.sin(a)*r,y=terrainHeight(x,z)+.7;dummy.position.set(x,y,z);dummy.rotation.set(Math.random(),Math.random()*3,Math.random());const q=.7+Math.random()*2.1;dummy.scale.set(q,q*.65,q);dummy.updateMatrix();rocks.setMatrixAt(i,dummy.matrix);const n=worldAssets.length+(++proceduralObjectCount);objectRegistry.push({number:n,id:'rocher canyon',position:new THREE.Vector3(x,y,z),size:new THREE.Vector3(q*2,q*1.3,q*2)});makeObjectLabel(n,'ROCHER — CANYON',new THREE.Vector3(x,y+q+1,z));}
 rocks.instanceMatrix.needsUpdate=true;rocks.computeBoundingBox();scene.add(rocks);registerWorldCollisionMesh(rocks);
}
function makeObjectLabel(number,name,position){
 const c=document.createElement('canvas');c.width=128;c.height=80;const ctx=c.getContext('2d');ctx.fillStyle='rgba(4,15,28,.88)';ctx.strokeStyle='#72e5ff';ctx.lineWidth=5;ctx.fillRect(5,5,118,70);ctx.strokeRect(5,5,118,70);ctx.fillStyle='#e9fbff';ctx.font='bold 42px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(number),64,40);const tex=new THREE.CanvasTexture(c);const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthTest:false}));sprite.position.copy(position);sprite.scale.set(2.4,1.5,1);sprite.userData.objectNumber=number;sprite.userData.objectName=name;scene.add(sprite);objectLabels.push(sprite);return sprite;
}
async function loadWorld(){
 const selected=worldAssets.map((asset,index)=>({asset,index})).filter(({index})=>!isTouch||index<24||index%3===0);
 const templates=new Map(),materialVariants=new Map();let cursor=0;
 async function worker(){while(cursor<selected.length){const {asset:[id,pos,scale],index}=selected[cursor++];
  try{
   let templatePromise=templates.get(id);
   if(!templatePromise){templatePromise=loadGLB('./assets/world/'+id+'.glb').then(g=>g.scene);templates.set(id,templatePromise);}
   const template=await templatePromise;
   const model=template.clone(true);
   if(id==='sci-room-large'){model.updateMatrixWorld(true);const trim=[];model.traverse(o=>{if(o.isMesh){const b=new THREE.Box3().setFromObject(o),d=b.getSize(new THREE.Vector3());if(Math.max(d.x,d.y,d.z)<(isTouch?1.05:.5))trim.push(o);}});trim.forEach(o=>o.parent?.remove(o));}
   const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());
   const max=Math.max(size.x,size.y,size.z)||1;
   model.scale.setScalar(scale*1.7/max);
   model.position.set(pos[0],terrainHeight(pos[0],pos[2])+pos[1],pos[2]);
   const materialPalette={tree:[0x426b43,0x557b46,0x6b7542],rock:[0x77766d,0x8b7966,0x625f59],building:[0x9a9a91,0x777f86,0xb3a58e],car:[0x2e6f9d,0x9d3030,0xc4a63e],sci:[0x477b91,0x667b9d,0x8b9da8],plant:[0x477c48,0x6c8b43,0x8a9a4c],default:[0x7d8987,0x9a8b75,0x667b83]};
   const palette=/tree|palm|cactus|bush/i.test(id)?materialPalette.tree:/rock|cliff|meteor|waterfall/i.test(id)?materialPalette.rock:/building|factory|hangar|room|tower|wall|bridge/i.test(id)?materialPalette.building:/car|truck/i.test(id)?materialPalette.car:/sci|space|turret|generator|computer/i.test(id)?materialPalette.sci:/grass|plant/i.test(id)?materialPalette.plant:materialPalette.default;
   let meshIndex=0;model.traverse(o=>{if(o.isMesh){o.castShadow=!isTouch&&id!=='sci-room-large';o.receiveShadow=!isTouch&&id!=='sci-room-large';const mats=Array.isArray(o.material)?o.material:[o.material];const fixed=mats.map(mat=>{if(!mat)return mat;const key=id+':'+mat.uuid;let m=materialVariants.get(key);if(!m){m=mat.clone();for(const prop of ['map','emissiveMap'])if(m[prop])m[prop].colorSpace=THREE.SRGBColorSpace;const color=m.color;if(!m.map&&color&&color.r>.88&&color.g>.88&&color.b>.88){const vehicleColors={'car-sedan':0x315f86,'car-suv':0x3f684a,'car-police':0xe0e5eb,'truck':0xb17b3c};const hex=vehicleColors[id]||palette[meshIndex++%palette.length];m.color.setHex(/^car-/.test(id)?(vehicleColors[id]||0x477b91):hex);}if(id==='sci-miner-craft'&&!m.map){m.color.lerp(new THREE.Color(0x6e9bb5),.62);m.emissive?.setHex(0x173348);m.emissiveIntensity=.32;}if(/^car-/.test(id)){m.toneMapped=true;m.envMapIntensity=1;}m.needsUpdate=true;materialVariants.set(key,m);}return m;});o.material=Array.isArray(o.material)?fixed:fixed[0];}});
   scene.add(model);
   const worldBox=new THREE.Box3().setFromObject(model),worldSize=worldBox.getSize(new THREE.Vector3());
   objectRegistry.push({number:index+1,id,position:model.position.clone(),size:worldSize.clone()});
   makeObjectLabel(index+1,id,new THREE.Vector3(pos[0],worldBox.getCenter(new THREE.Vector3()).y+Math.min(1.6,worldSize.y*.22),pos[2]));
   model.updateMatrixWorld(true);
   model.traverse(o=>{if(o.isMesh){const box=new THREE.Box3().setFromObject(o),size=box.getSize(new THREE.Vector3()),major=Math.max(size.x,size.y,size.z),occluderMin=id==='sci-room-large'?(isTouch?2.4:1.35):(isTouch?1.45:.65),collisionMin=id==='sci-room-large'?2.8:occluderMin;if(major>occluderMin)registerWorldOccluder(o,box);if(major>collisionMin&&!/(grass|small-bush|decal|leaf|foliage)/i.test(id))registerWorldCollisionMesh(o,box);}});

  }catch(error){console.warn('Asset décor ignoré :',id,error);}
 }}
 await Promise.all(Array.from({length:isTouch?2:4},worker));
}

let player=null,playerMixer=null,playerActions={},activePlayerAction=null,activeEnemyAction=null,weapon=null,muzzleFlash=null,weaponSocket=null;
const playerCharacters={soldier:'./assets/characters/player.glb',hazmat:'./assets/characters/player-hazmat.glb',runner:'./assets/characters/player-runner-female.glb'};
let selectedCharacter=localStorage.getItem('nebula-player-character')||'soldier';
const weaponModels=new Map();
const enemyActors=[];const activeProjectiles=[];let defeatedEnemies=0,pendingReinforcements=0;let spawnClock=5.5,reinforcementSpawner=null;
const MAX_HEALTH=100;
let yaw=0,pitch=.12,health=85,verticalVelocity=0,onGround=true,lastShotAt=0,shotCooldown=.28,shootTimer=0;
let jumpsRemaining=2,dodgeAirUsed=false,cameraDistance=6.35,cameraHeight=2.95;
let gameOver=false,missionCompleted=false,activeMission='survie',missionKills=0,beeKills=0,survivalSeconds=0;
let spawnRamp=0;
let bossClock=28,bossSpawnPending=false,bossActive=false,killCombo=0,comboClock=0,score=0,combatRank=1;
let bossHud=null,combatHud=null;
const SAVE_KEY='nebula-reborn-save-v2';
function updateHealthHud(){const fill=document.querySelector('#health-fill'),label=document.querySelector('#health-text');if(fill)fill.style.width=(health/MAX_HEALTH*100)+'%';if(label)label.textContent=Math.ceil(health)+'%';}
function saveGame(){if(!player)return;try{localStorage.setItem(SAVE_KEY,JSON.stringify({version:2,player:[player.position.x,player.position.y,player.position.z],health,inventory:{...inventory},mission:activeMission,missionKills,beeKills,defeatedEnemies,survivalSeconds,missionCompleted,currentWeapon,unlockedWeapons:[...unlockedWeapons],enemies:enemyActors.map(a=>({id:a.id,x:a.root.position.x,y:a.root.position.y,z:a.root.position.z,health:a.health,maxHealth:a.maxHealth,visible:a.root.visible,isBee:a.id==='enemy-bee'}))}));}catch(e){console.warn('Sauvegarde indisponible',e);}}
function showGameOver(){if(gameOver)return;gameOver=true;playSfx('gameOver');saveGame();shootHeld=false;const panel=document.createElement('section');panel.id='game-over-panel';Object.assign(panel.style,{position:'fixed',inset:'0',zIndex:'100',display:'grid',placeContent:'center',gap:'14px',padding:'24px',background:'rgba(3,5,12,.94)',color:'#fff',textAlign:'center',fontFamily:'system-ui'});panel.innerHTML='<h1 style="color:#ff526d;font-size:clamp(32px,8vw,64px);margin:0">GAME OVER</h1><p>Votre santé est tombée à zéro.<br>Votre progression a été sauvegardée.</p><button id="restart-game" style="padding:14px 24px;border-radius:10px;border:1px solid #65dfff;background:#12344b;color:white;font-weight:800">RECOMMENCER</button>';panel.querySelector('#restart-game').addEventListener('click',()=>{playSfx('menuSelect');localStorage.removeItem(SAVE_KEY);location.reload();});document.body.append(panel);}
function updateMissionCard(){const el=document.querySelector('#mission-objective');if(!el)return;const data={survie:['SURVIE','Survivre 5 minutes',Math.min(300,Math.floor(survivalSeconds)),300],reconquete:['RECONQUÊTE','Éliminer 25 ennemis',Math.min(25,missionKills),25],essaim:['ESSAIM','Éliminer 12 abeilles géantes',Math.min(12,beeKills),12]}[activeMission]||['SURVIE','Survivre 5 minutes',0,300];el.innerHTML='<b>'+data[0]+'</b><span>'+data[1]+'</span><strong>'+data[2]+' / '+data[3]+'</strong><small>SANTÉ : '+Math.ceil(health)+'%</small>'+(missionCompleted?'<b style="color:#53e6a6">OBJECTIF ATTEINT !</b>':'');if(missionCompleted)el.style.borderColor='#53e6a6';}
function completeMission(){if(missionCompleted)return;missionCompleted=true;playSfx('missionComplete');updateMissionCard();saveGame();}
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
const inventory={med:0,ammo:0};
const unlockedWeapons=new Set(['blaster']);
const weaponOrder=['blaster','rifle','shotgun','pistol'];
const pickups=[],enemyBolts=[];
let pickupCount=0;
function updateAmmoHud(){
 const el=document.querySelector('#ammo-text');if(el)el.textContent=weaponSpecs[currentWeapon].label+'  ∞ MUNITIONS';
}
function updateInventoryHud(){const el=document.querySelector('#inventory-counts');if(el)el.innerHTML='🩹 Kits médicaux : <b>'+inventory.med+'</b><br>🔋 Réserves : <b>'+inventory.ammo+'</b><br>❤️ Santé : <b>'+Math.ceil(health)+' / '+MAX_HEALTH+'</b>';}
function useInventory(type){if(type==='med'){if(inventory.med<=0){message.textContent='AUCUN KIT MÉDICAL';return;}if(health>=MAX_HEALTH){message.textContent='SANTÉ DÉJÀ AU MAXIMUM';return;}inventory.med--;health=Math.min(MAX_HEALTH,health+35);updateHealthHud();message.textContent='KIT UTILISÉ : +35 PV';}else{if(inventory.ammo<=0){message.textContent='AUCUNE RÉSERVE';return;}inventory.ammo--;reserveAmmo+=currentWeapon==='shotgun'?12:48;message.textContent='MUNITIONS AJOUTÉES AU SAC';}playSfx('pickup',player.position);updateInventoryHud();saveGame();}
async function spawnPickups(){
 const defs=[
  {id:'crate',type:'ammo',pos:[-5,0,-7]},
  {id:'survival-barrel',type:'med',pos:[7,0,-11]},
  {id:'sci-crate',type:'ammo',pos:[-2,0,-20]}
 ];
 for(const d of defs){
  try{
   const gltf=await loadGLB('./assets/world/'+d.id+'.glb'),model=gltf.scene;
   const box=new THREE.Box3().setFromObject(model),size=box.getSize(new THREE.Vector3());
   model.scale.setScalar((d.type==='weapon'?.9:1.15)/Math.max(size.x,size.y,size.z,0.001));
   model.position.set(...d.pos);model.position.y=.25;
   model.traverse(o=>{if(o.isMesh){o.castShadow=!isTouch;o.receiveShadow=true;}});
   scene.add(model);
   const color=d.type==='med'?0x49ff9c:0xffc45b;
   const marker=new THREE.Mesh(new THREE.TorusGeometry(.58,.035,6,24),new THREE.MeshBasicMaterial({color}));marker.rotation.x=Math.PI/2;marker.position.set(d.pos[0],.08,d.pos[2]);scene.add(marker);
   const beam=new THREE.Mesh(new THREE.CylinderGeometry(.045,.22,2.8,8,1,true),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.26,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending}));beam.position.set(d.pos[0],1.55,d.pos[2]);scene.add(beam);
   pickups.push({...d,model,marker,beam,baseY:model.position.y,phase:Math.random()*6.28});
  }catch(e){console.warn('Butin non chargé',d.id,e);}
 }
}
function spawnEnemyDrop(position){
 const med=Math.random()<.38;
 const model=new THREE.Group();
 const orb=new THREE.Mesh(new THREE.SphereGeometry(.22,12,10),new THREE.MeshBasicMaterial({color:med?0x39ff9a:0xffc45b}));
 const ring=new THREE.Mesh(new THREE.TorusGeometry(.34,.025,6,20),new THREE.MeshBasicMaterial({color:med?0x39ff9a:0xffc45b}));
 ring.rotation.x=Math.PI/2;model.add(orb,ring);model.position.copy(position);model.position.y=.35;scene.add(model);
 const marker=new THREE.Mesh(new THREE.TorusGeometry(.55,.025,6,20),new THREE.MeshBasicMaterial({color:med?0x39ff9a:0xffc45b}));
 marker.rotation.x=Math.PI/2;marker.position.set(position.x,.07,position.z);scene.add(marker);
 const beam=new THREE.Mesh(new THREE.CylinderGeometry(.045,.22,2.8,8,1,true),new THREE.MeshBasicMaterial({color:med?0x39ff9a:0xffc45b,transparent:true,opacity:.26,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending}));beam.position.set(position.x,1.65,position.z);scene.add(beam);
 pickups.push({id:'enemy-drop',type:med?'med':'ammo',model,marker,beam,baseY:.35,phase:Math.random()*6.28});
}
function collectPickups(dt){
 for(let i=pickups.length-1;i>=0;i--){
  const p=pickups[i];p.phase+=dt*2;p.model.position.y=p.baseY+Math.sin(p.phase)*.12;p.marker.rotation.z+=dt*.7;if(p.beam){p.beam.position.y=1.55+Math.sin(p.phase*1.3)*.18;p.beam.material.opacity=.2+Math.abs(Math.sin(p.phase*1.6))*.18;}
  if(player.position.distanceTo(p.model.position)>1.65)continue;
  if(p.type==='weapon'){
   unlockedWeapons.add(p.weapon);
   equip(p.weapon);
   const spec=weaponSpecs[currentWeapon];ammo=spec.mag;reserveAmmo=spec.reserve;
   message.textContent='ARME RÉCUPÉRÉE : '+spec.label+' — touche 1/2/3/4 ou ARME pour changer';
  }else if(p.type==='ammo'){
   inventory.ammo++;message.textContent='MUNITIONS STOCKÉES — ouvrez le sac pour les utiliser';
  }else{
   inventory.med++;message.textContent='KIT MÉDICAL STOCKÉ — ouvrez le sac pour l’utiliser';
  }
  playSfx('pickup',player.position);scene.remove(p.model);scene.remove(p.marker);if(p.beam){scene.remove(p.beam);p.beam.geometry.dispose();p.beam.material.dispose();}pickups.splice(i,1);pickupCount++;updateInventoryHud();
  updateAmmoHud();
 }
}
function reload(){
 message.textContent='MUNITIONS ILLIMITÉES — aucun rechargement nécessaire';
}
function dodge(){
 if(dodgeCooldown>0||!player||(!onGround&&dodgeAirUsed))return;
 if(!onGround)dodgeAirUsed=true;
 const v=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
 if(direction.lengthSq()>.01)v.copy(direction).normalize();
 moveWithCollision(player.position,v.clone().multiplyScalar(3.65),.58);dodgeTimer=.36;dodgeCooldown=.88;playSfx('dodge');spawnDodgeWind(v);
}
function spawnDodgeWind(v){
 const origin=player.position.clone().add(new THREE.Vector3(0,.9,0));
 for(let i=0;i<9;i++){const material=new THREE.MeshBasicMaterial({color:i%2?0x9deaff:0xffffff,transparent:true,opacity:.48,depthWrite:false});const streak=new THREE.Mesh(new THREE.CylinderGeometry(.018,.075,1.35,5),material);streak.position.copy(origin).add(new THREE.Vector3((Math.random()-.5)*.9,(Math.random()-.5)*1.2,(Math.random()-.5)*.9));streak.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.clone().negate().add(new THREE.Vector3((Math.random()-.5)*.4,0,(Math.random()-.5)*.4)).normalize());scene.add(streak);activeWindEffects.push({mesh:streak,life:.42,initial:.42});}
}
const activeWindEffects=[];
function updateWindEffects(dt){for(let i=activeWindEffects.length-1;i>=0;i--){const fx=activeWindEffects[i];fx.life-=dt;fx.mesh.position.y+=dt*.7;fx.mesh.material.opacity=Math.max(0,.48*fx.life/fx.initial);fx.mesh.scale.y=Math.max(.05,fx.life/fx.initial);if(fx.life<=0){scene.remove(fx.mesh);fx.mesh.geometry.dispose();fx.mesh.material.dispose();activeWindEffects.splice(i,1);}}}
function spawnEnemyBolt(actor){
 playSfx('enemyProjectile',actor.root.position);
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
  if(b.mesh.position.distanceTo(player.position.clone().add(new THREE.Vector3(0,.9,0)))<.85){damagePlayer(12,'PROJECTILE ENNEMI');b.life=0;}
  if(b.life<=0){scene.remove(b.mesh);scene.remove(b.trail);b.mesh.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});b.trail?.geometry.dispose();b.trail?.material.dispose();enemyBolts.splice(i,1);}
 }
}

const forward=new THREE.Vector3(),right=new THREE.Vector3(),direction=new THREE.Vector3();
const temp=new THREE.Vector3();

function setStatus(text){status.textContent=text;}
function fail(error){boot.hidden=true;fatal.hidden=false;fatalText.textContent=String(error?.message||error);console.error(error);}
const fireflyGeometry=new THREE.SphereGeometry(.055,7,6),fireflyMaterial=new THREE.MeshBasicMaterial({color:0x9dffb8,transparent:true,opacity:.88});
function addEnemyFireflies(root){const glow=new THREE.Group();for(let i=0;i<5;i++){const dot=new THREE.Mesh(fireflyGeometry,fireflyMaterial),a=i*Math.PI*2/5;dot.position.set(Math.cos(a)*.68,.55+Math.sin(i*2.1)*.42,Math.sin(a)*.68);dot.raycast=()=>{};glow.add(dot);}glow.userData.isFireflies=true;root.add(glow);root.userData.fireflies=glow;}
function chooseAction(actions,names){
 for(const n of names){const key=Object.keys(actions).find(k=>k.toLowerCase().includes(n));if(key)return actions[key];}
 return null;
}
function getEnemyDamage(id){return id==='enemy-orc'?17:id==='enemy-demon'?15:id==='enemy-yeti'?16:id==='monster-dragon'?22:id==='monster-slime'?12:id==='monster-bat'?9:id==='enemy-skeleton'?11:13;}
function chooseAttackAction(actor){
 const names=actor.id==='monster-dragon'?['bite','attack','claw','strike']:actor.id==='monster-slime'?['slam','attack','jump','strike']:actor.id==='monster-bat'?['attack','bite','swoop','claw']:['attack','bite','claw','slash','punch','strike','swipe','lunge','cast','spit'];
 const direct=chooseAction(actor.actions,names);if(direct)return direct;
 const fallback=Object.entries(actor.actions).find(([name])=>!/(idle|stand|walk|run|move|death|die|hit|hurt|jump)/i.test(name));return fallback?.[1]||null;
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
function hideCharacterWeaponProps(root){root.traverse(o=>{if(o.isMesh&&/(weapon|gun|rifle|pistol|blaster)/i.test(o.name))o.visible=false;});}
function findHandBone(root){
 const bones=[];root.traverse(o=>{if(o.isBone)bones.push(o);});
 const patterns=[/(right|r)[_ .:-]*(hand|wrist)/i,/(hand|wrist)[_ .:-]*(right|r)/i,/mixamorig[:_ .-]*right[:_ .-]*hand/i,/hand[._-]?r$/i,/rhand$/i];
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
function xhrResource(url,responseType='arraybuffer'){
 return new Promise((resolve,reject)=>{
  const xhr=new XMLHttpRequest();
  xhr.open('GET',url,true);xhr.responseType=responseType;
  xhr.onload=()=>{
   if((xhr.status===200||xhr.status===0)&&xhr.response){
    if(responseType==='blob'&&xhr.response.size===0)reject(new Error('Ressource locale vide : '+url));
    else if(responseType!=='blob'&&xhr.response.byteLength===0)reject(new Error('Ressource locale vide : '+url));
    else resolve(xhr.response);
   }else reject(new Error('Lecture locale impossible ('+xhr.status+') : '+url));
  };
  xhr.onerror=()=>reject(new Error('XHR local impossible : '+url));
  xhr.send();
 });
}
function glbExternalImages(buffer,basePath){
 const view=new DataView(buffer);
 if(view.byteLength<20||view.getUint32(0,true)!==0x46546c67)return [];
 let offset=12,json=null;
 while(offset+8<=view.byteLength){
  const length=view.getUint32(offset,true),type=view.getUint32(offset+4,true);offset+=8;
  if(length<0||offset+length>view.byteLength)break;
  if(type===0x4e4f534a){json=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,offset,length)).replace(/\\u0000+$/g,''));break;}
  offset+=length;
 }
 return (json?.images||[]).map(image=>image.uri).filter(uri=>uri&&!/^(data:|blob:|https?:)/i.test(uri)).map(uri=>new URL(uri,basePath).href);
}
function loadGLB(url){
 return new Promise(async(resolve,reject)=>{
  const absoluteURL=new URL(url,document.baseURI).href;
  const basePath=absoluteURL.slice(0,absoluteURL.lastIndexOf('/')+1);
  const objectUrls=[];
  try{
   const buffer=await xhrResource(absoluteURL,'arraybuffer');
   const imageUrls=glbExternalImages(buffer,basePath);
   const manager=new THREE.LoadingManager();
   const mapped=new Map();
   await Promise.all([...new Set(imageUrls)].map(async(imageUrl)=>{
    const blob=await xhrResource(imageUrl,'blob');
    const objectUrl=URL.createObjectURL(blob);objectUrls.push(objectUrl);mapped.set(imageUrl,objectUrl);
   }));
   manager.setURLModifier(requested=>{
    try{return mapped.get(new URL(requested,basePath).href)||requested;}catch{return requested;}
   });
   const localLoader=new GLTFLoader(manager);
   localLoader.parse(buffer,basePath,gltf=>{
    resolve(gltf);
    // Texture decoding completes before GLTFLoader calls its parse callback.
    for(const objectUrl of objectUrls)URL.revokeObjectURL(objectUrl);
   },error=>{
    for(const objectUrl of objectUrls)URL.revokeObjectURL(objectUrl);
    reject(error);
   });
  }catch(error){
   for(const objectUrl of objectUrls)URL.revokeObjectURL(objectUrl);
   reject(new Error('Impossible de charger le modèle ou ses textures locales : '+absoluteURL+' — '+(error?.message||error)));
  }
 });
}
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
async function changePlayerCharacter(id){if(!playerCharacters[id]||id===selectedCharacter)return;message.textContent='CHARGEMENT DU PERSONNAGE…';try{const old=player,position=old.position.clone(),rotation=old.rotation.clone(),loaded=await loadActor(playerCharacters[id],position,1.85);loaded.root.rotation.copy(rotation);scene.remove(old);if(playerMixer){const i=mixers.indexOf(playerMixer);if(i>=0)mixers.splice(i,1);}player=loaded.root;playerMixer=loaded.mixer;playerActions=loaded.actions;hideCharacterWeaponProps(player);activePlayerAction=null;const hand=findHandBone(player);weaponSocket=hand||player;for(const item of weaponModels.values()){if(item.parent)item.parent.remove(item);weaponSocket.add(item);item.position.set(hand?.08:.34,hand?-.055:1.12,hand?-.19:.42);item.rotation.set(-Math.PI/2,0,Math.PI/2);item.userData.basePosition=item.position.clone();item.userData.baseQuaternion=item.quaternion.clone();item.updateMatrixWorld(true);}muzzleFlash=weapon?.userData.muzzleFlash||null;selectedCharacter=id;localStorage.setItem('nebula-player-character',id);setActorMotion(playerActions,false,'player');message.textContent='PERSONNAGE ÉQUIPÉ : '+id.toUpperCase();}catch(error){console.warn('Changement de personnage impossible',error);message.textContent='PERSONNAGE NON DISPONIBLE';}}
function updateCombatHud(){
 if(!hud||hud.hidden)return;
 if(!combatHud){combatHud=document.createElement('div');combatHud.id='combat-rank-hud';Object.assign(combatHud.style,{position:'fixed',left:'50%',bottom:'max(18px,env(safe-area-inset-bottom))',transform:'translateX(-50%)',zIndex:'20',padding:'8px 14px',border:'1px solid rgba(83,220,255,.42)',borderRadius:'12px',background:'rgba(3,10,22,.78)',color:'#dffaff',font:'800 12px system-ui',letterSpacing:'.08em',textAlign:'center',pointerEvents:'none',whiteSpace:'nowrap',boxShadow:'0 0 22px rgba(36,180,255,.16)'});hud.append(combatHud);}
 const multiplier=killCombo>=10?'x3':killCombo>=5?'x2':'x1';combatHud.textContent='RANG '+combatRank+'  ·  '+score.toLocaleString('fr-FR')+' XP  ·  COMBO '+killCombo+' '+multiplier;
 if(bossActive){
  if(!bossHud){bossHud=document.createElement('div');bossHud.id='rift-boss-hud';Object.assign(bossHud.style,{position:'fixed',top:'max(64px,env(safe-area-inset-top))',left:'50%',transform:'translateX(-50%)',width:'min(78vw,460px)',padding:'9px 13px',border:'1px solid rgba(255,90,120,.72)',borderRadius:'12px',background:'rgba(16,4,13,.88)',color:'#fff',font:'800 12px system-ui',textAlign:'center',zIndex:'30',boxShadow:'0 0 26px rgba(255,35,80,.28)',pointerEvents:'none'});bossHud.innerHTML='<div style="display:flex;justify-content:space-between;gap:12px;margin-bottom:6px"><span>⚠ TITAN DE LA FAILLE</span><span id="rift-boss-value">100%</span></div><div style="height:9px;border-radius:8px;background:#35101e;overflow:hidden"><div id="rift-boss-fill" style="height:100%;width:100%;background:linear-gradient(90deg,#ff315d,#ff9a46);box-shadow:0 0 12px #ff315d"></div></div>';hud.append(bossHud);}
  const boss=enemyActors.find(a=>a.isBoss&&a.health>0);if(boss){const pct=THREE.MathUtils.clamp(boss.health/boss.maxHealth*100,0,100);bossHud.querySelector('#rift-boss-fill').style.width=pct+'%';bossHud.querySelector('#rift-boss-value').textContent=Math.ceil(pct)+'%';}
 }else if(bossHud){bossHud.remove();bossHud=null;}
}
async function spawnRiftBoss(){
 if(bossSpawnPending||bossActive||!player||gameOver)return;bossSpawnPending=true;
 // Apparition devant le joueur pour que le Titan ne soit pas perdu derrière les arbres.
 const forward=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
 const x=THREE.MathUtils.clamp(player.position.x+forward.x*31,-285,285);
 const z=THREE.MathUtils.clamp(player.position.z+forward.z*31,-285,285);
 const ground=terrainHeight(x,z),spawnPosition=new THREE.Vector3(x,ground,z);
 message.textContent='ALERTE DE FAILLE — LE TITAN APPARAÎT DEVANT VOUS !';playSfx('monsterGrowl',player.position);
 try{
  const actor=await loadActor('./assets/world/monster-dragon.glb',spawnPosition,10.5);
  actor.root.visible=true;actor.root.scale.multiplyScalar(1.5);actor.root.updateMatrixWorld(true);
  addEnemyFireflies(actor.root);
  const aura=new THREE.PointLight(0xff315d,isTouch?30:42,34,1.6);aura.position.set(0,3.8,0);actor.root.add(aura);
  const portal=new THREE.Group();portal.position.set(0,3.5,-1.8);
  const portalRing=new THREE.Mesh(new THREE.TorusGeometry(4.2,.16,10,48),new THREE.MeshBasicMaterial({color:0xff315d,transparent:true,opacity:.95}));
  portalRing.rotation.y=Math.PI/2;portal.add(portalRing);
  const inner=new THREE.Mesh(new THREE.CircleGeometry(3.9,40),new THREE.MeshBasicMaterial({color:0x8b123e,transparent:true,opacity:.28,side:THREE.DoubleSide,depthWrite:false}));
  inner.rotation.y=Math.PI/2;portal.add(inner);actor.root.add(portal);
  const boss={...actor,id:'rift-titan',isBoss:true,health:2400,maxHealth:2400,speed:1.32,sightRange:180,sightFov:270,proximityRadius:12,investigationDuration:18,aiState:'chase',lastKnownPlayerPosition:player.position.clone(),investigationTimer:18,attackCooldown:1.8,activeAction:null,attackDamage:30,riftAura:aura,riftPortal:portal};
  enemyActors.push(boss);bossActive=true;bossClock=0;setActorMotion(boss.actions,false,'enemy',boss);
  message.textContent='TITAN DE LA FAILLE — IL EST DEVANT VOUS !';spawnEnemyImpact(spawnPosition,0xff315d);updateCombatHud();
 }catch(error){console.warn('Titan indisponible',error);message.textContent='Faille instable — nouvelle tentative imminente';bossClock=18;}
 finally{bossSpawnPending=false;}
}
async function start(){
 try{
  setStatus('Chargement du personnage 3D…');
  const p=await loadActor(playerCharacters[selectedCharacter]||playerCharacters.soldier,new THREE.Vector3(0,0,0),1.85);
  player=p.root;playerMixer=p.mixer;playerActions=p.actions;hideCharacterWeaponProps(player);
  setStatus('Équipement de l’arme…');
  const gun=await loadGLB('./assets/weapons/blaster.glb');weapon=gun.scene;
  const weaponBounds=new THREE.Box3().setFromObject(weapon),weaponSize=weaponBounds.getSize(new THREE.Vector3());
  const weaponLength=Math.max(weaponSize.x,weaponSize.y,weaponSize.z);
  weapon.scale.setScalar(.58/Math.max(weaponLength,.001));
  const hand=findHandBone(player);
  weaponSocket=hand||player;
  weaponSocket.add(weapon);
  const forearm=false;
  weapon.position.set(hand?.08:.34,hand?-.055:1.12,hand?-.19:.42);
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
  setStatus('Construction des cinq biomes et de la grande carte…');
  buildBiomes();
  await loadWorld();
  buildProceduralNature();
  setStatus('Placement des armes et du ravitaillement…');
  await spawnPickups();
  setStatus('Déploiement des adversaires…');
  // Un seul adversaire est déployé au départ ; les renforts suivent les éliminations.
  const enemyRoster=[
   {id:'enemy-alien',pos:[0,0,-27],height:1.9,speed:1.9,hp:190,alertRadius:220}
  ];
  setStatus('Déploiement de '+enemyRoster.length+' créatures agressives…');
  const actors=await Promise.all(enemyRoster.map(spec=>loadActor('./assets/world/'+spec.id+'.glb',new THREE.Vector3(...spec.pos),spec.height)));
  actors.forEach((actor,i)=>{
   const spec=enemyRoster[i],enemyActor={...actor,id:spec.id,health:spec.hp,maxHealth:spec.hp,speed:spec.speed,sightRange:240,sightFov:360,proximityRadius:9,investigationDuration:30,aiState:'chase',lastKnownPlayerPosition:player.position.clone(),investigationTimer:30,attackCooldown:.35,activeAction:null,rushTimer:0};
   actor.root.position.y=terrainHeight(actor.root.position.x,actor.root.position.z);actor.root.rotation.y=Math.atan2(player.position.x-actor.root.position.x,player.position.z-actor.root.position.z);addEnemyFireflies(actor.root);enemyActors.push(enemyActor);setActorMotion(actor.actions,false,'enemy',enemyActor);
  });
  // Les renforts apparaissent un par un autour du joueur, à des angles différents.
  const spawnSites=[[-205,-205], [220,215], [-215,205], [230,-205], [20,260], [0,-70]];
  let waveSpawnCount=0,reinforcementBusy=false;
  function createBeeEnemy(x,z){
   const root=new THREE.Group();
   const bodyMat=new THREE.MeshStandardMaterial({color:0xf3bd25,roughness:.62});
   const darkMat=new THREE.MeshStandardMaterial({color:0x24252b,roughness:.75});
   const wingMat=new THREE.MeshStandardMaterial({color:0xb9e9ff,transparent:true,opacity:.68,side:THREE.DoubleSide});
   const thorax=new THREE.Mesh(new THREE.SphereGeometry(.48,18,14),darkMat);thorax.scale.set(1.05,.92,1.05);thorax.position.z=.02;root.add(thorax);
   const abdomen=new THREE.Mesh(new THREE.SphereGeometry(.58,24,18),bodyMat);abdomen.scale.set(1.08,.92,1.55);abdomen.position.set(0,-.04,-.62);root.add(abdomen);
   for(let i=0;i<4;i++){const stripe=new THREE.Mesh(new THREE.TorusGeometry(.49-i*.035,.065,8,28),darkMat);stripe.rotation.x=Math.PI/2;stripe.position.set(0,-.035,-1.12+i*.31);stripe.scale.set(1,.68,1);root.add(stripe);}
   const head=new THREE.Mesh(new THREE.SphereGeometry(.34,20,16),darkMat);head.position.set(0,.1,.62);root.add(head);
   const eyeMat=new THREE.MeshStandardMaterial({color:0x11131a,roughness:.2,metalness:.15});
   for(const side of [-1,1]){
    const eye=new THREE.Mesh(new THREE.SphereGeometry(.115,14,12),eyeMat);eye.position.set(side*.27,.2,.78);root.add(eye);
    const mandible=new THREE.Mesh(new THREE.ConeGeometry(.075,.22,8),darkMat);mandible.position.set(side*.12,-.13,.88);mandible.rotation.x=Math.PI/2;root.add(mandible);
    const antennaCurve=new THREE.CatmullRomCurve3([new THREE.Vector3(side*.1,.36,.75),new THREE.Vector3(side*.18,.63,.86),new THREE.Vector3(side*.3,.68,1.02)]);
    root.add(new THREE.Mesh(new THREE.TubeGeometry(antennaCurve,8,.025,5,false),darkMat));
    for(let leg=0;leg<3;leg++){const offset=(leg-1)*.35;const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(side*.22,-.25,offset),new THREE.Vector3(side*.38,-.48,offset-.1),new THREE.Vector3(side*.43,-.68,offset-.2)]);root.add(new THREE.Mesh(new THREE.TubeGeometry(curve,7,.035,5,false),darkMat));}
    for(let wingIndex=0;wingIndex<2;wingIndex++){
     const wing=new THREE.Mesh(new THREE.SphereGeometry(.42,16,12),wingMat);wing.scale.set(1.75,.10,.58);wing.position.set(side*(.52+wingIndex*.12),.62,wingIndex===0?.18:-.35);wing.rotation.z=side*(wingIndex?.22:-.18);root.add(wing);
     wing.userData.side=side;wing.userData.isBeeWing=true;
    }
   }
   const stinger=new THREE.Mesh(new THREE.ConeGeometry(.12,.48,10),darkMat);stinger.rotation.x=-Math.PI/2;stinger.position.z=-1.48;stinger.userData.isBeeStinger=true;root.add(stinger);
   root.scale.setScalar(2.25);root.position.set(x,terrainHeight(x,z)+2.8,z);root.userData.isBee=true;scene.add(root);
   const actor={root,id:'enemy-bee',health:360,maxHealth:360,speed:3.35,sightRange:105,sightFov:250,proximityRadius:7,investigationDuration:18,aiState:'idle',lastKnownPlayerPosition:null,investigationTimer:0,attackCooldown:1.1+Math.random(),activeAction:null,actions:{},beePhase:Math.random()*6.28,stinger,stingTimer:0};
   addEnemyFireflies(root);enemyActors.push(actor);return actor;
  }
  async function spawnReinforcement(){
   const live=enemyActors.filter(a=>a.health>0&&a.root.visible).length;
   if(reinforcementBusy||pendingReinforcements<=0||live>=4||gameOver)return;
   reinforcementBusy=true;pendingReinforcements--;
   const site=spawnSites[waveSpawnCount%spawnSites.length];waveSpawnCount++;
   const angle=Math.random()*Math.PI*2,dist=24+Math.random()*9;
   const sx=THREE.MathUtils.clamp(player.position.x+Math.cos(angle)*dist,-285,285);
   const sz=THREE.MathUtils.clamp(player.position.z+Math.sin(angle)*dist,-285,285);
   try{
    if(waveSpawnCount%4===0){
     const bee=createBeeEnemy(sx,sz);bee.aiState='chase';bee.lastKnownPlayerPosition=player.position.clone();bee.sightRange=240;bee.sightFov=360;
     bee.root.rotation.y=Math.atan2(player.position.x-sx,player.position.z-sz);
     message.textContent='ALERTE — UNE ABEILLE GÉANTE APPROCHE !';
    }else{
     const types=['enemy-alien','enemy-demon','enemy-orc','enemy-skeleton','enemy-yeti','monster-dragon','monster-slime','monster-bat'];
     const id=types[Math.floor(Math.random()*types.length)];
     const spec={'enemy-alien':[1.9,190,1.9],'enemy-demon':[1.75,220,2.15],'enemy-orc':[1.65,250,2.05],'enemy-skeleton':[1.95,170,1.95],'enemy-yeti':[1.55,280,2.35],'monster-dragon':[1.45,340,3.1],'monster-slime':[1.35,205,1.65],'monster-bat':[2.2,155,1.35]}[id];
     const actor=await loadActor('./assets/world/'+id+'.glb',new THREE.Vector3(sx,terrainHeight(sx,sz),sz),spec[2]);
     const enemy={...actor,id,health:spec[1],maxHealth:spec[1],speed:spec[0],sightRange:240,sightFov:360,proximityRadius:9,investigationDuration:30,aiState:'chase',lastKnownPlayerPosition:player.position.clone(),investigationTimer:30,attackCooldown:.35,activeAction:null};
     actor.root.rotation.y=Math.atan2(player.position.x-sx,player.position.z-sz);
     addEnemyFireflies(actor.root);enemyActors.push(enemy);setActorMotion(actor.actions,false,'enemy',enemy);
     message.textContent='ENNEMI REPÉRÉ — IL FONCE SUR VOUS !';
    }
   }catch(err){console.warn('Renfort non chargé',err);pendingReinforcements++;}
   finally{reinforcementBusy=false;}
  }
  reinforcementSpawner=spawnReinforcement;
  pendingReinforcements=0;spawnClock=1.6;
  // Restauration de la dernière sauvegarde locale après le chargement des acteurs initiaux.
  try{const saved=JSON.parse(localStorage.getItem(SAVE_KEY)||'null');if(saved?.version===2){if(Array.isArray(saved.player))player.position.set(...saved.player);health=THREE.MathUtils.clamp(Number(saved.health??100),0,100);inventory.med=Math.max(0,Number(saved.inventory?.med)||0);inventory.ammo=Math.max(0,Number(saved.inventory?.ammo)||0);activeMission=['survie','reconquete','essaim'].includes(saved.mission)?saved.mission:'survie';missionCompleted=!!saved.missionCompleted;missionKills=Number(saved.missionKills)||0;beeKills=Number(saved.beeKills)||0;defeatedEnemies=Number(saved.defeatedEnemies)||0;survivalSeconds=Number(saved.survivalSeconds)||0;for(const id of saved.unlockedWeapons||[])if(weaponSpecs[id])unlockedWeapons.add(id);if(weaponSpecs[saved.currentWeapon]&&unlockedWeapons.has(saved.currentWeapon)){currentWeapon=saved.currentWeapon;void selectWeaponVisual(currentWeapon);}if(Array.isArray(saved.enemies)){for(let i=0;i<saved.enemies.length;i++){const e=saved.enemies[i];let actor=enemyActors[i];if(!actor&&e.isBee)actor=createBeeEnemy(e.x,e.z);if(!actor&&!e.isBee){try{const loaded=await loadActor('./assets/world/'+e.id+'.glb',new THREE.Vector3(e.x,e.y,e.z),e.id==='enemy-yeti'?2.35:2);actor={...loaded,id:e.id,health:e.health,maxHealth:e.maxHealth,speed:1.5,sightRange:105,sightFov:250,proximityRadius:7,investigationDuration:26,aiState:'idle',lastKnownPlayerPosition:null,investigationTimer:0,attackCooldown:1,activeAction:null};enemyActors.push(actor);}catch(err){console.warn('Acteur sauvegardé non restauré',e.id,err);}}if(!actor)continue;actor.root.position.set(e.x,e.y,e.z);actor.health=Number(e.health)||0;actor.maxHealth=Number(e.maxHealth)||actor.maxHealth;actor.root.visible=e.visible!==false&&actor.health>0;}}updateHealthHud();}}catch(e){console.warn('Sauvegarde ignorée',e);}
  camera.position.set(0,4.5,8);camera.lookAt(0,1.2,0);
  // Menu missions accessible depuis le bouton hamburger.
  updateInfiniteWorld();
  const objectiveCard=document.createElement('aside');objectiveCard.id='mission-objective';Object.assign(objectiveCard.style,{position:'fixed',top:'72px',left:'14px',zIndex:'35',display:'grid',gap:'5px',minWidth:'175px',maxWidth:'220px',padding:'10px 12px',border:'1px solid #65dfff88',borderRadius:'12px',background:'rgba(4,15,29,.88)',color:'#eafaff',font:'12px system-ui',pointerEvents:'none'});document.body.append(objectiveCard);
  const menuButton=document.createElement('button');menuButton.id='mission-menu-button';menuButton.type='button';menuButton.textContent='☰';menuButton.setAttribute('aria-label','Menu des missions');
  Object.assign(menuButton.style,{position:'fixed',top:'14px',left:'14px',zIndex:'40',width:'48px',height:'48px',borderRadius:'13px',border:'1px solid #65dfff',background:'rgba(5,16,30,.88)',color:'#dff8ff',fontSize:'25px'});
  const menuPanel=document.createElement('section');menuPanel.id='mission-menu-panel';menuPanel.hidden=true;
  Object.assign(menuPanel.style,{position:'fixed',inset:'0',zIndex:'39',display:'none',placeContent:'center',gap:'12px',padding:'24px',background:'rgba(3,9,20,.94)',color:'#e8f8ff',fontFamily:'system-ui'});
  menuPanel.innerHTML='<h2 style="margin:0 0 8px;color:#72e5ff">NÉBULA — MISSIONS & OPTIONS</h2><p style="max-width:320px">Choisissez une mission, réglez la caméra ou changez de personnage.</p><button data-mission="survie">SURVIE — tenir le plus longtemps</button><button data-mission="reconquete">RECONQUÊTE — nettoyer les cinq zones</button><button data-mission="essaim">ESSAIM — affronter les abeilles géantes</button><button data-camera>CAMÉRA : DISTANCE NORMALE</button><button data-quality>QUALITÉ : ÉQUILIBRÉE</button><button data-character="soldier">PERSONNAGE : SOLDAT</button><button data-character="hazmat">PERSONNAGE : COMBINAISON HAZMAT</button><button data-character="runner">PERSONNAGE : ÉCLAIREUSE</button><button data-close>REPRENDRE</button>';
  menuPanel.querySelectorAll('button').forEach(b=>Object.assign(b.style,{padding:'14px 18px',borderRadius:'10px',border:'1px solid #438eae',background:'#102b40',color:'#eafaff',fontWeight:'700'}));
  menuButton.addEventListener('click',()=>{menuPanel.hidden=!menuPanel.hidden;menuPanel.style.display=menuPanel.hidden?'none':'grid';playSfx(menuPanel.hidden?'menuClose':'menuOpen');});
  menuPanel.querySelector('[data-close]').addEventListener('click',()=>{playSfx('menuClose');menuPanel.hidden=true;menuPanel.style.display='none';});
  const cameraOption=menuPanel.querySelector('[data-camera]');cameraOption.addEventListener('click',()=>{cameraDistance=cameraDistance<5.5?6.35:cameraDistance<7?8.1:4.8;cameraOption.textContent='CAMÉRA : '+(cameraDistance<5.5?'PROCHE':cameraDistance<7?'NORMALE':'LOINTAINE');playSfx('menuSelect');});
  const qualityOption=menuPanel.querySelector('[data-quality]');qualityOption.addEventListener('click',()=>{renderer.setPixelRatio(Math.min(devicePixelRatio,renderer.getPixelRatio()>.9?1.0:1.35));qualityOption.textContent='QUALITÉ : '+(renderer.getPixelRatio()<=1?'ÉCONOMIE':'ÉQUILIBRÉE');playSfx('menuSelect');});
  menuPanel.querySelectorAll('[data-character]').forEach(b=>b.addEventListener('click',()=>{playSfx('menuSelect');void changePlayerCharacter(b.dataset.character);}));
  menuPanel.querySelectorAll('[data-mission]').forEach(b=>b.addEventListener('click',()=>{playSfx('menuSelect');activeMission=b.dataset.mission;missionCompleted=false;missionKills=0;beeKills=0;survivalSeconds=0;message.textContent='MISSION ACTIVÉE : '+b.dataset.mission.toUpperCase();updateMissionCard();saveGame();menuPanel.hidden=true;menuPanel.style.display='none';}));
  const bagButton=document.createElement('button');bagButton.type='button';bagButton.textContent='🎒';bagButton.setAttribute('aria-label','Inventaire');Object.assign(bagButton.style,{position:'fixed',top:'14px',left:'70px',zIndex:'40',width:'48px',height:'48px',borderRadius:'13px',border:'1px solid #7dffc1',background:'rgba(5,16,30,.9)',color:'#eafff4',fontSize:'23px'});
  const inventoryPanel=document.createElement('section');inventoryPanel.id='inventory-panel';inventoryPanel.hidden=true;Object.assign(inventoryPanel.style,{position:'fixed',top:'70px',right:'14px',width:'min(290px,82vw)',zIndex:'45',padding:'14px',border:'1px solid #7dffc1',borderRadius:'14px',background:'rgba(3,12,20,.97)',color:'#eafff4',font:'13px system-ui'});inventoryPanel.innerHTML='<b>🎒 SAC À DOS</b><p id="inventory-counts">Chargement…</p><button data-use-med>UTILISER UN KIT MÉDICAL</button><button data-use-ammo>UTILISER DES MUNITIONS</button><button data-close-bag>FERMER</button>';inventoryPanel.querySelectorAll('button').forEach(b=>Object.assign(b.style,{display:'block',width:'100%',marginTop:'8px',padding:'11px',borderRadius:'9px',border:'1px solid #4d9c86',background:'#102b2a',color:'#eafff4',fontWeight:'800'}));bagButton.addEventListener('click',()=>{inventoryPanel.hidden=!inventoryPanel.hidden;playSfx(inventoryPanel.hidden?'menuClose':'menuOpen');updateInventoryHud();});inventoryPanel.querySelector('[data-close-bag]').addEventListener('click',()=>{inventoryPanel.hidden=true;playSfx('menuClose');});inventoryPanel.querySelector('[data-use-med]').addEventListener('click',()=>useInventory('med'));inventoryPanel.querySelector('[data-use-ammo]').addEventListener('click',()=>useInventory('ammo'));
  const objectsButton=document.createElement('button');objectsButton.type='button';objectsButton.textContent='N° OBJETS';Object.assign(objectsButton.style,{position:'fixed',top:'14px',left:'126px',zIndex:'40',height:'48px',padding:'0 12px',borderRadius:'13px',border:'1px solid #65dfff',background:'rgba(5,16,30,.88)',color:'#dff8ff',fontSize:'12px',fontWeight:'800'});
  const objectsPanel=document.createElement('section');objectsPanel.hidden=true;Object.assign(objectsPanel.style,{position:'fixed',top:'70px',left:'14px',bottom:'14px',width:'min(300px,78vw)',zIndex:'41',overflowY:'auto',padding:'12px',background:'rgba(3,9,20,.96)',border:'1px solid #65dfff',borderRadius:'12px',color:'#e8f8ff',font:'12px system-ui'});objectsPanel.innerHTML='<b>INDEX DES OBJETS 3D</b><p>Donnez-moi le numéro de l’objet qui pose problème.</p>'+objectLabels.map(label=>'<div style="padding:4px;border-bottom:1px solid #ffffff18"><b>#'+label.userData.objectNumber+'</b> — '+label.userData.objectName+'</div>').join('');objectsButton.addEventListener('click',()=>{objectsPanel.hidden=!objectsPanel.hidden;playSfx(objectsPanel.hidden?'menuClose':'menuOpen');});
  document.body.append(menuPanel,menuButton,bagButton,inventoryPanel,objectsButton,objectsPanel);updateInventoryHud();menuPanel.hidden=false;menuPanel.style.display='grid';
  boot.hidden=true;hud.hidden=false;
  updateMissionCard();updateHealthHud();
  if(health<=0)showGameOver();
  message.textContent='MISSION ACTIVE — consultez la carte et la carte-objectif';
  setInterval(saveGame,10000);window.addEventListener('pagehide',saveGame);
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
  const blockers=intersectWorldOccluders(camera.position,to.clone().normalize(),cameraDistance);
  if(blockers.length&&blockers[0].distance<cameraDistance-.8)continue;
  nearest={actor,center,distance:cameraDistance,playerDistance:distance};
  nearestDistance=distance;
 }
 return nearest;
}
function updateAimAssist(dt){
 aimTarget=findAimTarget(30);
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
  if(crosshair){crosshair.style.display='block';crosshair.style.left=sx+'px';crosshair.style.top=sy+'px';crosshair.classList.add('locked');}
 }else if(crosshair){
  crosshair.style.display='none';crosshair.style.left='50%';crosshair.style.top='50%';crosshair.classList.remove('locked');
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
 const assistedTarget=findAimTarget(30);aimTarget=assistedTarget;
 const liveEnemies=enemyActors.filter(a=>a.health>0&&a.root.visible);
 if(assistedTarget){aimWeaponAt(assistedTarget.center,0);player.rotation.y=Math.atan2(assistedTarget.center.x-player.position.x,assistedTarget.center.z-player.position.z);}
 triggerShootAnimation(direction.lengthSq()>.02);
 weapon?.updateWorldMatrix(true,false);
 const origin=new THREE.Vector3();
 if(muzzleFlash)muzzleFlash.getWorldPosition(origin);else if(weapon)weapon.getWorldPosition(origin);else origin.copy(player.position).add(new THREE.Vector3(0,1.35,0));
 const aim=new THREE.Vector3();
 if(assistedTarget)aim.copy(assistedTarget.center).sub(origin).normalize();else{player.rotation.y=yaw+Math.PI;aim.set(Math.sin(player.rotation.y),Math.sin(pitch)*.38,Math.cos(player.rotation.y)).normalize();}
 if(muzzleFlash){muzzleFlash.visible=true;setTimeout(()=>{if(muzzleFlash)muzzleFlash.visible=false;},110);}
 const flashLight=new THREE.PointLight(0x65dfff,5,4);flashLight.position.copy(origin);scene.add(flashLight);setTimeout(()=>scene.remove(flashLight),85);
 raycaster.set(origin,aim);raycaster.far=420;
 const targets=liveEnemies.length?raycaster.intersectObjects(liveEnemies.map(a=>a.root),true):[];
 const blockers=intersectWorldOccluders(origin,aim,420);
 const nearestTarget=targets[0]||null,nearestBlocker=blockers[0]||null;
 const rayHit=nearestTarget&&(!nearestBlocker||nearestTarget.distance<nearestBlocker.distance)?liveEnemies.find(a=>{let o=nearestTarget.object;while(o){if(o===a.root)return true;o=o.parent;}return false;}):null;
 const assistedShotDistance=assistedTarget?origin.distanceTo(assistedTarget.center):Infinity;
 const assistedVisible=assistedTarget&&(!nearestBlocker||nearestBlocker.distance>=assistedShotDistance-.8);
 const hit=assistedVisible?assistedTarget.actor:rayHit;
 const end=hit?(assistedVisible?assistedTarget.center:nearestTarget.point):nearestBlocker?nearestBlocker.point:origin.clone().addScaledVector(aim,420);
 const travel=end.clone().sub(origin),distance=travel.length();
 const group=new THREE.Group();
 const core=new THREE.Mesh(new THREE.SphereGeometry(.105,14,12),new THREE.MeshBasicMaterial({color:0xffffff}));
 const halo=new THREE.Mesh(new THREE.SphereGeometry(.22,14,12),new THREE.MeshBasicMaterial({color:0x25dfff,transparent:true,opacity:.82}));
 const shell=new THREE.Mesh(new THREE.SphereGeometry(.29,12,10),new THREE.MeshBasicMaterial({color:0x7c39ff,transparent:true,opacity:.34}));
 const trail=new THREE.Mesh(new THREE.CylinderGeometry(.025,.09,.82,8),new THREE.MeshBasicMaterial({color:0x39eaff,transparent:true,opacity:.42}));trail.position.y=-.43;group.add(trail,core,halo,shell);group.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),travel.clone().normalize());group.position.copy(origin);scene.add(group);
 activeProjectiles.push({group,origin:origin.clone(),travel,duration:Math.max(.16,Math.min(2.8,distance/88)),elapsed:0});
 playSfx('shoot');
 if(hit){playSfx('monsterHit',hit.root.position);const damage=spec.damage*(currentWeapon==='shotgun'?spec.pellets:1);
  hit.health=Math.max(0,hit.health-damage);
  const impact=new THREE.Group();impact.position.copy(end);scene.add(impact);
  const flash=new THREE.Mesh(new THREE.SphereGeometry(.13,8,8),new THREE.MeshBasicMaterial({color:0xffc45b}));
  impact.add(flash);
  for(let i=0;i<8;i++){const spark=new THREE.Mesh(new THREE.SphereGeometry(.025,5,5),new THREE.MeshBasicMaterial({color:0xffe4a1}));spark.position.set((Math.random()-.5)*.42,(Math.random()-.5)*.42,(Math.random()-.5)*.42);impact.add(spark);}
  setTimeout(()=>{scene.remove(impact);impact.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});},450);
  if(hit.health<=0){playSfx('monsterDeath',hit.root.position);spawnEnemyExplosion(hit.root.position);hit.root.visible=false;if(!hit.isBoss&&reinforcementSpawner)pendingReinforcements+=3;defeatedEnemies++;spawnRamp=Math.min(30,spawnRamp+1);missionKills++;if(hit.id==='enemy-bee')beeKills++;comboClock=8;killCombo++;const points=hit.isBoss?1200:hit.id==='enemy-bee'?180:100;score+=points*(killCombo>=10?3:killCombo>=5?2:1);combatRank=1+Math.floor(score/1000);spawnEnemyDrop(hit.root.position);if(hit.isBoss){bossActive=false;bossClock=125;health=Math.min(MAX_HEALTH,health+35);updateHealthHud();unlockedWeapons.add('rifle');equip('rifle');score+=500;combatRank=1+Math.floor(score/1000);message.textContent='TITAN ABATTU ! +35 PV · FUSIL DÉBLOQUÉ · BONUS +500 XP';spawnEnemyDrop(hit.root.position.clone().add(new THREE.Vector3(2,0,0)));}else message.textContent='CRÉATURE ÉLIMINÉE — '+defeatedEnemies+'/'+enemyActors.length;updateMissionCard();updateCombatHud();if((activeMission==='reconquete'&&missionKills>=25)||(activeMission==='essaim'&&beeKills>=12)||(activeMission==='survie'&&survivalSeconds>=300))completeMission();saveGame();}
  else message.textContent=hit.id.toUpperCase()+' — '+hit.health+'/'+hit.maxHealth+' PV';
  if(defeatedEnemies>0&&defeatedEnemies%10===0)message.textContent='SÉRIE DE '+defeatedEnemies+' CRÉATURES ÉLIMINÉES — les renforts continuent !';
 }else message.textContent='Tir manqué';
}
function updatePlayer(dt){
 const kx=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0);
 const ky=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0);
 const x=THREE.MathUtils.clamp(kx+move.x,-1,1),y=THREE.MathUtils.clamp(ky+move.y,-1,1);
 forward.set(-Math.sin(yaw),0,-Math.cos(yaw));right.set(Math.cos(yaw),0,-Math.sin(yaw));
 direction.set(0,0,0).addScaledVector(forward,y).addScaledVector(right,x);
 const moving=direction.lengthSq()>.02;
 if(moving){direction.normalize();moveWithCollision(player.position,direction.clone().multiplyScalar(dt*4.4),.58);player.rotation.y=Math.atan2(direction.x,direction.z);footstepClock-=dt;if(footstepClock<=0){playSfx('walk');footstepClock=.36;}}else footstepClock=0;
 shootTimer=Math.max(0,shootTimer-dt);
 if(dodgeCooldown>0)dodgeCooldown=Math.max(0,dodgeCooldown-dt);
 if(dodgeTimer>0)dodgeTimer=Math.max(0,dodgeTimer-dt);
 if(reloading){reloadTimer-=dt;if(reloadTimer<=0){const need=weaponSpecs[currentWeapon].mag-ammo,take=Math.min(need,reserveAmmo);ammo+=take;reserveAmmo-=take;reloading=false;updateAmmoHud();message.textContent='RECHARGÉ';}}
 if(!onGround){verticalVelocity-=18*dt;player.position.y+=verticalVelocity*dt;const floor=getSupportHeight(player.position.x,player.position.z,player.position.y);if(player.position.y<=floor){player.position.y=floor;verticalVelocity=0;onGround=true;jumpsRemaining=2;dodgeAirUsed=false;playSfx('land');}}else{jumpsRemaining=2;dodgeAirUsed=false;player.position.y=getSupportHeight(player.position.x,player.position.z,player.position.y);}
 const jumpClip=chooseAction(playerActions,['jump']);
 if(!onGround&&jumpClip)playAction(jumpClip);else if(shootTimer>0){const shoot=chooseAction(playerActions,moving?['run_shoot','walk_shoot','idle_shoot']:['idle_shoot']);if(shoot)playAction(shoot,'player');else setActorMotion(playerActions,moving,'player');}else setActorMotion(playerActions,moving,'player');
 temp.copy(player.position).add(new THREE.Vector3(0,2.4,0));
 const cameraOffset=new THREE.Vector3(Math.sin(yaw)*cameraDistance,Math.max(.9,cameraHeight+pitch*2.1),Math.cos(yaw)*cameraDistance);
 const desired=temp.clone().add(cameraOffset);
 camera.position.lerp(desired,1-Math.exp(-dt*5));
 camera.lookAt(temp);updateAimAssist(dt);
 const torchForward=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));playerTorch.position.copy(player.position).add(new THREE.Vector3(0,1.55,0)).addScaledVector(torchForward,.48);playerTorch.target.position.copy(player.position).addScaledVector(torchForward,13).add(new THREE.Vector3(0,.85,0));playerAura.position.copy(player.position).add(new THREE.Vector3(0,1.2,0)).addScaledVector(torchForward,.72);
 if(weapon?.userData.basePosition){weapon.position.copy(weapon.userData.basePosition);weapon.position.z+=(weapon.userData.recoil||0);}
}
function spawnEnemyExplosion(position){
 playSfx('monsterExplode',position);
 const core=new THREE.Mesh(new THREE.SphereGeometry(.7,12,10),new THREE.MeshBasicMaterial({color:0xff6b3d,transparent:true,opacity:.92}));
 core.position.copy(position).add(new THREE.Vector3(0,1,0));scene.add(core);
 const ring=new THREE.Mesh(new THREE.TorusGeometry(1,.12,8,24),new THREE.MeshBasicMaterial({color:0xffc15b,transparent:true,opacity:.9}));
 ring.rotation.x=Math.PI/2;ring.position.copy(position).add(new THREE.Vector3(0,.16,0));scene.add(ring);
 const debris=[];
 for(let i=0;i<12;i++){
  const bit=new THREE.Mesh(fireflyGeometry,new THREE.MeshBasicMaterial({color:i%2?0xffa64d:0xffe8a0,transparent:true,opacity:.95}));
  bit.position.copy(position).add(new THREE.Vector3(0,.8,0));scene.add(bit);
  const a=i*Math.PI*2/12;
  debris.push({mesh:bit,velocity:new THREE.Vector3(Math.cos(a)*(.9+Math.random()*2),1+Math.random()*2,Math.sin(a)*(.9+Math.random()*2))});
 }
 const startTime=performance.now();
 const timer=setInterval(()=>{
  const p=Math.min(1,(performance.now()-startTime)/520);
  core.scale.setScalar(1+p*3.8);core.material.opacity=1-p;ring.scale.setScalar(1+p*2.8);ring.material.opacity=1-p;
  for(const d of debris){d.mesh.position.addScaledVector(d.velocity,.016);d.velocity.y-=.055;d.mesh.material.opacity=1-p;}
  if(p>=1){
   clearInterval(timer);scene.remove(core,ring);core.geometry.dispose();core.material.dispose();ring.geometry.dispose();ring.material.dispose();
   for(const d of debris){scene.remove(d.mesh);d.mesh.geometry.dispose();d.mesh.material.dispose();}
  }
 },32);
}
function spawnEnemyImpact(position,color=0xff4f78){
 const ring=new THREE.Mesh(new THREE.TorusGeometry(1.05,.075,8,28),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.9}));ring.rotation.x=Math.PI/2;ring.position.copy(position);ring.position.y=.09;scene.add(ring);
 const flash=new THREE.Mesh(new THREE.SphereGeometry(.42,10,8),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.7}));flash.position.copy(position).add(new THREE.Vector3(0,.8,0));scene.add(flash);
 setTimeout(()=>{scene.remove(ring,flash);ring.geometry.dispose();ring.material.dispose();flash.geometry.dispose();flash.material.dispose();},420);
}
function damagePlayer(amount,label){
 if(gameOver)return;if(dodgeTimer>0){message.textContent='ESQUIVE RÉUSSIE — '+label;return;}
 health=Math.max(0,health-amount);playSfx('playerHurt');updateHealthHud();message.textContent=label+' — -'+amount+' PV';saveGame();if(health<=0)showGameOver();
}
function enemyCanSeePlayer(actor,delta,distance,dt=0){
 actor.sightCheckClock=(actor.sightCheckClock||0)-dt;
 if(actor.sightCheckClock>0&&actor.cachedCanSeePlayer!==undefined)return actor.cachedCanSeePlayer;
 actor.sightCheckClock=.14;
 const closeRange=actor.proximityRadius??7,range=actor.sightRange??34;
 if(distance<=closeRange){actor.cachedCanSeePlayer=true;return true;}
 if(distance>range){actor.cachedCanSeePlayer=false;return false;}
 const forward=new THREE.Vector3(Math.sin(actor.root.rotation.y),0,Math.cos(actor.root.rotation.y));
 const direction=delta.clone().normalize(),fov=actor.sightFov??110;
 if(fov<359&&forward.dot(direction)<Math.cos(THREE.MathUtils.degToRad(fov*.5))){actor.cachedCanSeePlayer=false;return false;}
 if(distance>32){actor.cachedCanSeePlayer=true;return true;}
 const eye=actor.root.position.clone().add(new THREE.Vector3(0,1.45,0));
 const target=player.position.clone().add(new THREE.Vector3(0,1.15,0));
 const ray=target.clone().sub(eye),length=ray.length();
 if(length<.01){actor.cachedCanSeePlayer=true;return true;}
 raycaster.set(eye,ray.normalize());raycaster.far=length;
 const blockers=intersectWorldOccluders(eye,ray.normalize(),length);
 actor.cachedCanSeePlayer=!blockers.length||blockers[0].distance>=length-.45;
 return actor.cachedCanSeePlayer;
}
function updateEnemy(dt){
 for(const actor of enemyActors){
  if(actor.health<=0||!actor.root.visible)continue;
  const delta=player.position.clone().sub(actor.root.position);delta.y=0;
  const dist=delta.length(),seesPlayer=enemyCanSeePlayer(actor,delta,dist,dt);
  if(seesPlayer){
   if(!actor.wasSeeingPlayer){playSfx(actor.id==='enemy-bee'?'beeBuzz':'monsterGrowl',actor.root.position);actor.wasSeeingPlayer=true;}
   actor.aiState='chase';actor.lastKnownPlayerPosition=player.position.clone();
   actor.investigationTimer=actor.investigationDuration??4.5;
  }else if(actor.aiState==='chase'){
   actor.wasSeeingPlayer=false;actor.aiState='investigate';actor.investigationTimer=actor.investigationDuration??4.5;
  }
  if(actor.aiState==='investigate'){
   actor.investigationTimer=Math.max(0,(actor.investigationTimer??0)-dt);
   const last=actor.lastKnownPlayerPosition;
   if(!last||actor.investigationTimer<=0){actor.aiState='idle';}
   else{
    const search=last.clone().sub(actor.root.position);search.y=0;
    if(search.length()<1.35){actor.aiState='search';actor.searchClock=6;actor.searchPhase=Math.random()*Math.PI*2;}
    else{
     search.normalize();actor.footstepClock=(actor.footstepClock||0)-dt;if(actor.footstepClock<=0){playSfx('monsterStep',actor.root.position);actor.footstepClock=.46;}
     moveWithCollision(actor.root.position,search.clone().multiplyScalar(dt*actor.speed*1.25),.52);
     actor.root.rotation.y=Math.atan2(search.x,search.z);
     setActorMotion(actor.actions,true,'enemy',actor);continue;
    }
   }
  }
  if(actor.aiState==='search'){actor.searchClock=Math.max(0,(actor.searchClock??0)-dt);if(actor.searchClock<=0){actor.aiState='idle';}else{const phase=(actor.searchPhase||0)+(6-actor.searchClock)*1.25,radius=2.2+Math.sin(phase*1.7)*.8,last=actor.lastKnownPlayerPosition||actor.root.position;const target=new THREE.Vector3(last.x+Math.cos(phase)*radius,actor.root.position.y,last.z+Math.sin(phase)*radius),search=target.sub(actor.root.position);search.y=0;if(search.length()>.3){search.normalize();moveWithCollision(actor.root.position,search.multiplyScalar(dt*actor.speed*.72),.5);actor.root.rotation.y=Math.atan2(search.x,search.z);setActorMotion(actor.actions,true,'enemy',actor);continue;}}}
  if(actor.aiState!=='chase'){actor.wasSeeingPlayer=false;setActorMotion(actor.actions,false,'enemy',actor);continue;}
  if(actor.id==='enemy-bee'){
   actor.beePhase=(actor.beePhase||0)+dt;actor.attackCooldown-=dt;
   const target=player.position.clone().sub(actor.root.position);target.y=0;const d=target.length();
   if(d>2.7){actor.buzzClock=(actor.buzzClock||0)-dt;if(actor.buzzClock<=0){playSfx('beeBuzz',actor.root.position);actor.buzzClock=.48;}target.normalize();const strafe=new THREE.Vector3(-target.z,0,target.x).multiplyScalar(Math.sin(actor.beePhase*2.1)*.48);const speed=actor.speed*(d<12?1.35:1);actor.root.position.x+=(target.x*speed+strafe.x)*dt;actor.root.position.z+=(target.z*speed+strafe.z)*dt;const floor=terrainHeight(actor.root.position.x,actor.root.position.z);const dive=d<10?Math.max(1.45,3.1-(10-d)*.22):3.1;actor.root.position.y=THREE.MathUtils.damp(actor.root.position.y,floor+dive+Math.sin(actor.beePhase*4)*.22,4,dt);actor.root.rotation.y=Math.atan2(target.x,target.z);}
   else if(actor.attackCooldown<=0){playSfx('beeAttack',actor.root.position);actor.stingTimer=.42;actor.stinger.rotation.x=-Math.PI/2-.85;actor.root.position.y-=.45;damagePlayer(19,'PIQÛRE DE L’ABEILLE GÉANTE');const away=actor.root.position.clone().sub(player.position);away.y=0;if(away.lengthSq()>.01){away.normalize();actor.root.position.x+=away.x*4.5;actor.root.position.z+=away.z*4.5;}actor.root.position.y=terrainHeight(actor.root.position.x,actor.root.position.z)+4.2;actor.attackCooldown=2.25;}
   actor.stingTimer=Math.max(0,(actor.stingTimer||0)-dt);if(actor.stinger&&actor.stingTimer<=0)actor.stinger.rotation.x=THREE.MathUtils.damp(actor.stinger.rotation.x,-Math.PI/2,8,dt);
   actor.root.children.forEach((c,i)=>{if(c.userData.isBeeWing)c.rotation.z=Math.sin(performance.now()*.035+i)*.58;});continue;
  }
  if(actor.attackLock>0){actor.attackLock=Math.max(0,actor.attackLock-dt);if(actor.attackWindup>0){actor.attackWindup-=dt;if(actor.attackWindup<=0&&actor.root.position.distanceTo(player.position)<(actor.isBoss?5.2:2.6))damagePlayer(actor.attackDamage||12,actor.isBoss?'FRAPPE DU TITAN — IMPACT !':'ATTAQUE — '+actor.id.toUpperCase());}continue;}
  actor.attackCooldown-=dt;
  if(dist>(actor.isBoss?4.5:1.85)){
   actor.footstepClock=(actor.footstepClock||0)-dt;if(actor.footstepClock<=0){playSfx('monsterStep',actor.root.position);actor.footstepClock=.42+Math.random()*.12;}

   delta.normalize();const aggressiveSpeed=actor.speed*(dist<16?3.05:2.15),side=new THREE.Vector3(-delta.z,0,delta.x),flank=Math.sin((actor.flankPhase=(actor.flankPhase||0)+dt*1.35))*(dist<10?.28:.48);const pursuit=delta.clone().addScaledVector(side,flank).normalize();
   moveWithCollision(actor.root.position,pursuit.multiplyScalar(dt*aggressiveSpeed),.52);
   actor.root.rotation.y=Math.atan2(delta.x,delta.z);setActorMotion(actor.actions,true,'enemy',actor);
  }else if(actor.attackCooldown<=0){
   const attack=chooseAttackAction(actor);
   playSfx('monsterAttack',actor.root.position);
   if(attack){attack.reset();attack.setLoop(THREE.LoopOnce,1);attack.clampWhenFinished=true;playAction(attack,'enemy',actor);actor.attackLock=Math.max(.48,Math.min(1.15,attack.getClip().duration*.78));actor.attackWindup=Math.min(.38,actor.attackLock*.42);actor.attackDamage=actor.isBoss?27:getEnemyDamage(actor.id);}
   else{const rush=player.position.clone().sub(actor.root.position);rush.y=0;if(rush.lengthSq()>.001){rush.normalize();moveWithCollision(actor.root.position,rush.clone().multiplyScalar(Math.min(1.25,Math.max(.3,dist-.5))),.52);actor.root.rotation.y=Math.atan2(rush.x,rush.z);}if(actor.root.position.distanceTo(player.position)<2.25)damagePlayer(getEnemyDamage(actor.id),'CHARGE — '+actor.id.toUpperCase());spawnEnemyImpact(actor.root.position,0xff6b2f);actor.attackLock=.38;}
   actor.attackCooldown=actor.isBoss?2.15:actor.id==='enemy-orc'?1.35:1.1;
  }else setActorMotion(actor.actions,false,'enemy',actor);
 }
}
function getSupportHeight(x,z,feetY){
 const base=terrainHeight(x,z),origin=new THREE.Vector3(x,feetY+1.55,z);
 const candidates=nearbyWorldCollisionMeshes(x,z,radiusForSupport+0.15).filter(entry=>entry.box.min.y<=feetY+1.5);
 raycaster.set(origin,new THREE.Vector3(0,-1,0));raycaster.far=Math.max(2,origin.y-(base-.35));
 let support=base;for(const hit of raycaster.intersectObjects(candidates.map(entry=>entry.mesh),false)){if(hit.point.y<=feetY+1.35&&hit.point.y>=base-.35){support=Math.max(support,hit.point.y);break;}}
 return support;
}
const radiusForSupport=.8;
function resolveWorldCollision(position,radius=.58){
 for(let pass=0;pass<2;pass++){
  let changed=false;
  for(const c of nearbyWorldColliders(position.x,position.z,radius+1)){if(Number.isFinite(c.radius)){let dx=position.x-c.x,dz=position.z-c.z,distSq=dx*dx+dz*dz,minDist=radius+c.radius;if(distSq>=minDist*minDist)continue;if(distSq<1e-8){dx=1;dz=0;distSq=1;}const dist=Math.sqrt(distSq),push=(minDist-dist)/dist;position.x+=dx*push;position.z+=dz*push;changed=true;continue;}const closestX=THREE.MathUtils.clamp(position.x,c.minX,c.maxX),closestZ=THREE.MathUtils.clamp(position.z,c.minZ,c.maxZ);let dx=position.x-closestX,dz=position.z-closestZ,distSq=dx*dx+dz*dz;if(distSq>=radius*radius)continue;if(distSq<1e-8){const left=Math.abs(position.x-c.minX),right=Math.abs(c.maxX-position.x),front=Math.abs(position.z-c.minZ),back=Math.abs(c.maxZ-position.z),m=Math.min(left,right,front,back);if(m===left)position.x=c.minX-radius;else if(m===right)position.x=c.maxX+radius;else if(m===front)position.z=c.minZ-radius;else position.z=c.maxZ+radius;}else{const dist=Math.sqrt(distSq),push=(radius-dist)/dist;position.x+=dx*push;position.z+=dz*push;}changed=true;}
  const heights=[.35,.95,1.55],directions=Array.from({length:12},(_,i)=>new THREE.Vector3(Math.cos(i*Math.PI/6),0,Math.sin(i*Math.PI/6))),nearbyEntries=nearbyWorldCollisionMeshes(position.x,position.z,radius+1);
  for(const y of heights){const nearby=nearbyEntries.filter(entry=>entry.box.min.y<position.y+y+1&&entry.box.max.y>position.y+y-.2).map(entry=>entry.mesh);if(!nearby.length)continue;
   for(const dir of directions){raycaster.set(new THREE.Vector3(position.x,position.y+y,position.z),dir);raycaster.far=radius+.08;const hit=raycaster.intersectObjects(nearby,false)[0];if(hit&&hit.distance<radius){const push=radius-hit.distance+.025;position.x-=dir.x*push;position.z-=dir.z*push;changed=true;}}
  }
  if(!changed)break;
 }
}
function moveWithCollision(position,delta,radius=.58){
 const steps=Math.max(1,Math.ceil(Math.max(Math.abs(delta.x),Math.abs(delta.z))/.18));
 const sx=delta.x/steps,sz=delta.z/steps;
 for(let i=0;i<steps;i++){position.x+=sx;resolveWorldCollision(position,radius);position.z+=sz;resolveWorldCollision(position,radius);}
 const support=getSupportHeight(position.x,position.z,position.y);if(position.y<support+.08)position.y=support;
}
const mapCanvas=document.querySelector('#minimap'),mapCtx=mapCanvas?.getContext('2d');
function drawMinimap(){
 if(!mapCtx||!player)return;const w=mapCanvas.width,h=mapCanvas.height,cx=w/2,cy=h/2,range=105,scale=w/(range*2);
 mapCtx.clearRect(0,0,w,h);mapCtx.fillStyle='rgba(5,13,25,.82)';mapCtx.beginPath();mapCtx.arc(cx,cy,w*.48,0,Math.PI*2);mapCtx.fill();mapCtx.save();mapCtx.beginPath();mapCtx.arc(cx,cy,w*.48,0,Math.PI*2);mapCtx.clip();
 mapCtx.strokeStyle='rgba(120,190,220,.25)';mapCtx.lineWidth=1;for(let r of [25,50,75,100]){mapCtx.beginPath();mapCtx.arc(cx,cy,r*scale,0,Math.PI*2);mapCtx.stroke();}mapCtx.beginPath();mapCtx.moveTo(cx,0);mapCtx.lineTo(cx,h);mapCtx.moveTo(0,cy);mapCtx.lineTo(w,cy);mapCtx.stroke();
 for(const c of worldColliders){const x=c.minX+(c.maxX-c.minX)/2-player.position.x,z=c.minZ+(c.maxZ-c.minZ)/2-player.position.z;if(Math.abs(x)>range||Math.abs(z)>range)continue;mapCtx.fillStyle='rgba(160,180,190,.42)';mapCtx.fillRect(cx+x*scale-2,cy+z*scale-2,4,4);}
 for(const site of [[-205,-205],[220,215],[-215,205],[230,-205],[20,260]]){const dx=site[0]-player.position.x,dz=site[1]-player.position.z;if(Math.abs(dx)>range||Math.abs(dz)>range)continue;mapCtx.fillStyle='#ffd36b';mapCtx.beginPath();mapCtx.moveTo(cx+dx*scale,cy+dz*scale-5);mapCtx.lineTo(cx+dx*scale+5,cy+dz*scale);mapCtx.lineTo(cx+dx*scale,cy+dz*scale+5);mapCtx.lineTo(cx+dx*scale-5,cy+dz*scale);mapCtx.closePath();mapCtx.fill();}
 for(const a of enemyActors){if(a.health<=0||!a.root.visible)continue;const dx=a.root.position.x-player.position.x,dz=a.root.position.z-player.position.z;if(Math.abs(dx)>range||Math.abs(dz)>range)continue;mapCtx.fillStyle=a.id==='enemy-bee'?'#ffbf35':a===aimTarget?.actor?'#ffd36b':'#ff536d';mapCtx.beginPath();mapCtx.arc(cx+dx*scale,cy+dz*scale,a.id==='enemy-bee'?4.5:3.2,0,Math.PI*2);mapCtx.fill();}
 mapCtx.translate(cx,cy);mapCtx.rotate(-yaw);mapCtx.fillStyle='#69e5ff';mapCtx.beginPath();mapCtx.moveTo(0,-8);mapCtx.lineTo(-5,6);mapCtx.lineTo(5,6);mapCtx.closePath();mapCtx.fill();mapCtx.restore();
 mapCtx.fillStyle='#bdefff';mapCtx.font='bold 10px system-ui';mapCtx.fillText('N',cx-3,13);mapCtx.fillText('PV '+Math.ceil(health)+'%  ·  '+String(enemyActors.filter(a=>a.health>0&&a.root.visible).length)+' HOSTILES',8,h-8);
}
function animate(){
 requestAnimationFrame(animate);
 if(gameOver){renderer.render(scene,camera);return;}
 const dt=Math.min(clock.getDelta(),.04);
 for(const mixer of mixers)mixer.update(dt);for(const f of fireflyClouds)f.points.material.opacity=.68+Math.sin(clock.elapsedTime*2.1+f.phase)*.18;updateWindEffects(dt);
 for(let i=activeProjectiles.length-1;i>=0;i--){const p=activeProjectiles[i];p.elapsed+=dt;const t=Math.min(1,p.elapsed/p.duration);p.group.position.copy(p.origin).addScaledVector(p.travel,t);p.group.scale.setScalar(1+Math.sin(p.elapsed*38)*.12);if(p.group.children[2]?.material)p.group.children[2].material.opacity=.66+Math.sin(p.elapsed*34)*.16;if(t>=1){scene.remove(p.group);p.group.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});activeProjectiles.splice(i,1);}}
 updatePlayer(dt);updateInfiniteWorld();updateEnemy(dt);if(comboClock>0){comboClock=Math.max(0,comboClock-dt);if(comboClock===0&&killCombo){killCombo=0;updateCombatHud();}}bossClock-=dt;if(bossClock<=0&&!bossActive&&!bossSpawnPending)void spawnRiftBoss();survivalSeconds+=dt;if(activeMission==='survie'&&survivalSeconds>=300)completeMission();updateMissionCard();spawnClock-=dt;if(spawnClock<=0){reinforcementSpawner?.();const ramp=Math.min(1,(survivalSeconds/240)+(spawnRamp/34));const interval=THREE.MathUtils.lerp(3.4,1.05,ramp);spawnClock=interval+Math.random()*Math.max(.25,1.1-ramp*.7);}for(const a of enemyActors){if(a.root.userData.isBee&&a.health>0){a.root.children.forEach((c,i)=>{if(c.userData.isBeeWing)c.rotation.z=Math.sin(performance.now()*.035+i)*.58;});}}collectPickups(dt);updateEnemyBolts(dt);if(shootHeld)fire();drawMinimap();
 for(const label of objectLabels){const d=label.position.distanceTo(player.position);label.visible=d<38;}updateCombatHud();
 renderer.render(scene,camera);
}
window.addEventListener('keydown',e=>{if(e.repeat)return;keys.add(e.code);if(e.code==='Space'){e.preventDefault();jump();}if(e.code==='Escape')document.exitPointerLock?.();});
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
   const forearm=false;
   model.position.set(hand?.08:.34,hand?-.055:1.12,hand?-.19:.42);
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
function equip(id){if(!weaponSpecs[id])return;playSfx('weaponSwitch');if(!unlockedWeapons.has(id)){message.textContent='ARME VERROUILLÉE — récupérez-la sur le terrain';return;}if(currentWeapon===id){void selectWeaponVisual(id);return;}currentWeapon=id;ammo=Math.min(ammo,weaponSpecs[id].mag);reloading=false;void selectWeaponVisual(id);updateAmmoHud();message.textContent='ARME ÉQUIPÉE : '+weaponSpecs[id].label;}
function cycleWeapon(){const available=weaponOrder.filter(id=>unlockedWeapons.has(id));if(available.length<2){message.textContent='Trouvez une arme pour la débloquer';return;}const i=available.indexOf(currentWeapon);equip(available[(i+1)%available.length]);}
canvas.addEventListener('click',()=>{if(!isTouch)canvas.requestPointerLock?.();});
window.addEventListener('mousemove',e=>{if(document.pointerLockElement===canvas){yaw-=e.movementX*.0025;pitch=THREE.MathUtils.clamp(pitch-e.movementY*.002,-1.25,1.45);}});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
window.addEventListener('mousedown',e=>{if(e.button===0&&document.pointerLockElement===canvas)shootHeld=true;});
window.addEventListener('mouseup',e=>{if(e.button===0)shootHeld=false;});
// Le saut est géré par un seul écouteur clavier : pas de répétition automatique du navigateur.
function jump(){if(!player||jumpsRemaining<=0)return;const firstJump=onGround;verticalVelocity=firstJump?8.35:7.35;onGround=false;jumpsRemaining--;if(firstJump)dodgeAirUsed=false;playSfx('jump');const action=chooseAction(playerActions,['jump']);if(action){action.reset();action.setLoop(THREE.LoopOnce,1);action.clampWhenFinished=true;action.fadeIn(.06);action.play();activePlayerAction=action;}message.textContent=jumpsRemaining===1?'DOUBLE SAUT DISPONIBLE':'DOUBLE SAUT UTILISÉ';}
function resetInputs(){keys.clear();move.x=0;move.y=0;shootHeld=false;joyId=null;lookId=null;if(stick)stick.style.transform='translate(0,0)';}
window.addEventListener('blur',resetInputs);window.addEventListener('pagehide',resetInputs);
document.addEventListener('visibilitychange',()=>{if(document.hidden)resetInputs();});window.addEventListener('pointercancel',resetInputs);
const shootButton=document.querySelector('#shoot');
document.querySelectorAll('#mobile-controls button').forEach(button=>button.addEventListener('pointerdown',()=>playSfx('uiClick'),{passive:true}));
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
look.addEventListener('pointermove',e=>{if(e.pointerId!==lookId)return;const dx=e.clientX-lastX,dy=e.clientY-lastY;lastX=e.clientX;lastY=e.clientY;yaw-=dx*.008;pitch=THREE.MathUtils.clamp(pitch-dy*.0065,-1.25,1.45);});
look.addEventListener('pointerup',()=>lookId=null);look.addEventListener('pointercancel',()=>lookId=null);look.addEventListener('lostpointercapture',()=>lookId=null);
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,isTouch?1.35:1.8));});
start();
