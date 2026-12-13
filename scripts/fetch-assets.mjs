import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';


async function fetchGLB(url,destination,{stripUnavailableTextures=true,fallbackColor=[0.36,0.4,0.46,1]}={}){
 const response=await fetch(url,{redirect:'follow'});
 if(!response.ok)throw new Error(`Téléchargement impossible (${response.status}) : ${url}`);
 const raw=Buffer.from(await response.arrayBuffer());
 if(raw.length<20||raw.toString('ascii',0,4)!=='glTF'||raw.readUInt32LE(4)!==2||raw.readUInt32LE(8)!==raw.length)throw new Error('GLB 2.0 invalide : '+url);
 const chunks=[];let offset=12;
 while(offset<raw.length){
  if(offset+8>raw.length)throw new Error('Chunk GLB tronqué : '+url);
  const length=raw.readUInt32LE(offset),type=raw.readUInt32LE(offset+4),start=offset+8,end=start+length;
  if(end>raw.length)throw new Error('Chunk GLB hors limites : '+url);
  chunks.push({type,data:raw.subarray(start,end)});offset=end;
 }
 const JSON_CHUNK=0x4e4f534a;
 if(!chunks.length||chunks[0].type!==JSON_CHUNK)throw new Error('Chunk JSON GLB absent : '+url);
 const doc=JSON.parse(chunks[0].data.toString('utf8').trimEnd());
 let embedded=0;const missingImageIndexes=new Set();
 for(const section of ['images','buffers']){
  const resources=doc[section]||[];
  for(let index=0;index<resources.length;index++){
   const item=resources[index],uri=item.uri;
   if(!uri||/^(data|blob):/i.test(uri))continue;
   const resourceUrl=new URL(uri,url),resource=await fetch(resourceUrl,{redirect:'follow'});
   if(!resource.ok){
    if(stripUnavailableTextures&&section==='images'){missingImageIndexes.add(index);console.warn('Texture absente; les autres textures et couleurs restent actives : '+resourceUrl.href);continue;}
    throw new Error(`Ressource GLB absente (${resource.status}) : ${resourceUrl.href} référencée par ${url}`);
   }
   const bytes=Buffer.from(await resource.arrayBuffer()),extension=path.extname(resourceUrl.pathname).toLowerCase();
   const fallback=extension==='.png'?'image/png':extension==='.jpg'||extension==='.jpeg'?'image/jpeg':extension==='.webp'?'image/webp':'application/octet-stream';
   const mime=(resource.headers.get('content-type')||fallback).split(';')[0];item.uri='data:'+mime+';base64,'+bytes.toString('base64');embedded++;
  }
 }
 let missingImage=false;
 if(missingImageIndexes.size){
  missingImage=true;
  const imageMap=new Map(),keptImages=[];(doc.images||[]).forEach((item,index)=>{if(!missingImageIndexes.has(index)){imageMap.set(index,keptImages.length);keptImages.push(item);}});
  const missingTextureIndexes=new Set();(doc.textures||[]).forEach((texture,index)=>{if(missingImageIndexes.has(texture.source))missingTextureIndexes.add(index);});
  const textureMap=new Map(),keptTextures=[];(doc.textures||[]).forEach((texture,index)=>{if(missingTextureIndexes.has(index))return;if(Number.isInteger(texture.source))texture.source=imageMap.get(texture.source);textureMap.set(index,keptTextures.length);keptTextures.push(texture);});
  doc.images=keptImages;doc.textures=keptTextures;
  const slots=[['pbrMetallicRoughness','baseColorTexture'],['pbrMetallicRoughness','metallicRoughnessTexture'],[null,'normalTexture'],[null,'occlusionTexture'],[null,'emissiveTexture']];
  for(const material of doc.materials||[]){
   const pbr=material.pbrMetallicRoughness||(material.pbrMetallicRoughness={});let lostBaseColor=false;
   for(const [parent,key] of slots){const owner=parent?(material[parent]||(material[parent]={})):material,info=owner[key];if(!info)continue;if(missingTextureIndexes.has(info.index)){if(key==='baseColorTexture')lostBaseColor=true;delete owner[key];}else if(textureMap.has(info.index))info.index=textureMap.get(info.index);}
   if(lostBaseColor){const factor=pbr.baseColorFactor;if(!factor||factor.every((v,i)=>Math.abs(v-[1,1,1,1][i])<.001))pbr.baseColorFactor=fallbackColor;}
  }
 }
 if(embedded||missingImage){
  chunks[0]={type:JSON_CHUNK,data:Buffer.from(JSON.stringify(doc))};
 }
 const packed=[];
 for(const chunk of chunks){
  const padding=(4-(chunk.data.length%4))%4;
  const payload=padding?Buffer.concat([chunk.data,Buffer.alloc(padding,chunk.type===JSON_CHUNK?0x20:0)]):chunk.data;
  const header=Buffer.alloc(8);header.writeUInt32LE(payload.length,0);header.writeUInt32LE(chunk.type,4);
  packed.push(header,payload);
 }
 const body=Buffer.concat(packed);
 const header=Buffer.alloc(12);header.write('glTF',0,'ascii');header.writeUInt32LE(2,4);header.writeUInt32LE(12+body.length,8);
 const output=Buffer.concat([header,body]);
 await mkdir(path.dirname(destination),{recursive:true});
 await writeFile(destination,output);
 console.log(path.basename(destination),output.length+' octets',embedded?'('+embedded+' ressources intégrées)':'(autonome)');
}

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const out=path.join(root,'game/assets/characters');
const kh='e124e8d8d7330a5372bc2b4d00d39a4a9d7997ea';
const three='ac926522cc6c56dbf89c9d914791da28367b4b31';
const files=[
 ['player.glb','https://raw.githubusercontent.com/Touhid-HZ/shooter-asset-library/main/assets/characters/q-toonshooter-character-soldier.glb'],
 ['enemy.glb',`https://raw.githubusercontent.com/mrdoob/three.js/${three}/examples/models/gltf/RobotExpressive/RobotExpressive.glb`],
 ['enemy-README.md',`https://raw.githubusercontent.com/mrdoob/three.js/${three}/examples/models/gltf/RobotExpressive/README.md`]
];
await mkdir(out,{recursive:true});
for(const [name,url] of files){
 if(name.endsWith('.glb'))await fetchGLB(url,path.join(out,name));
 else{
  const response=await fetch(url,{redirect:'follow'});
  if(!response.ok)throw new Error(`Téléchargement impossible (${response.status}) : ${url}`);
  const data=new Uint8Array(await response.arrayBuffer());
  await writeFile(path.join(out,name),data);
  console.log(name,data.length+' octets');
 }
}
const catalogOut=path.join(root,'game/assets/world');
await mkdir(catalogOut,{recursive:true});
const worldModels=[
 ['tree-oak','nature/k-nature-tree-oak.glb'],
 ['tree-pine','nature/k-nature-tree-pinedefaulta.glb'],
 ['tree-autumn','props/k-survival-tree-autumn.glb'],
 ['bush','nature/k-nature-plant-bush.glb'],
 ['rock-large','nature/k-nature-rock-largea.glb'],
 ['rock-small','nature/k-nature-rock-smalla.glb'],
 ['cliff','nature/k-nature-cliff-rock.glb'],
 ['grass-patch','nature/k-nature-ground-grass.glb'],
 ['city-building-a','buildings/k-city-commercial-building-a.glb'],
 ['city-building-b','buildings/k-city-commercial-building-b.glb'],
 ['city-building-c','buildings/k-city-commercial-building-c.glb'],
 ['industrial-building','buildings/k-city-industrial-building-a.glb'],
 ['factory','buildings/k-city-industrial-building-a.glb'],
 ['barricade','buildings/k-building-barricade-doorway-a.glb'],
 ['wall','buildings/k-building-wall.glb'],
 ['street-light','buildings/q-street-streetlight-single.glb'],
 ['car-sedan','vehicles/k-car-sedan.glb'],
 ['car-suv','vehicles/k-car-suv.glb'],
 ['car-police','vehicles/k-car-police.glb'],
 ['truck','vehicles/k-car-truck.glb'],
 ['survival-barrel','props/k-survival-barrel.glb'],
 ['crate','props/k-survival-barrel-open.glb'],
 ['military-fence','props/k-survival-fence-fortified.glb'],
 ['signpost','props/k-survival-signpost.glb'],
 ['enemy-alien','enemies/q-toonshooter-b-alien.glb'],
 ['enemy-demon','enemies/q-toonshooter-b-demon.glb'],
 ['enemy-orc','enemies/q-toonshooter-b-orc.glb'],
 ['enemy-yeti','enemies/q-toonshooter-b-yeti.glb'],
 ['enemy-skeleton','https://tevy.dev/models/skeleton/v1/lod0.glb'],
 ['sci-gate-lasers','sci-fi/k-modular-space-gate-lasers.glb'],
 ['sci-room-large','sci-fi/k-modular-space-room-large.glb'],
 ['sci-corridor','sci-fi/k-modular-space-corridor.glb'],
 ['sci-corridor-corner','sci-fi/k-modular-space-corridor-corner.glb'],
 ['sci-hangar','sci-fi/k-space-hangar-largea.glb'],
 ['sci-generator','sci-fi/k-space-machine-generatorlarge.glb'],
 ['sci-wireless-machine','sci-fi/k-space-machine-wireless.glb'],
 ['sci-barrels','sci-fi/k-space-barrels-rail.glb'],
 ['sci-computer','sci-fi/k-space-station-computer-system.glb'],
 ['sci-turret','sci-fi/k-space-turret-double.glb'],
 ['sci-crate','sci-fi/q-scifi-ess-prop-crate-tarp-large.glb'],
 ['sci-alien','sci-fi/k-space-alien.glb'],
 ['sci-astronaut','sci-fi/k-space-astronautb.glb'],
 ['sci-spaceship-a','vehicles/q-ships-spaceship.glb'],
 ['sci-spaceship-b','vehicles/q-ships-spaceship3.glb'],
 ['sci-miner-craft','sci-fi/k-space-craft-miner.glb'],
 ['sci-meteor','sci-fi/k-space-meteor-detailed.glb'],
 ['sci-monorail','sci-fi/k-space-monorail-trainpassenger.glb'],
 ['tower-a','buildings/k-modular-buildings-building-sample-tower-a.glb'],
 ['factory-robot-arm','buildings/k-factory-robot-arm-a.glb'],
 ['zombie-prop','buildings/k-graveyard-character-zombie.glb'],
 ['monster-dragon','enemies/q-monsters-dragon.glb'],
 ['monster-slime','enemies/q-monsters-slime.glb'],
 ['monster-bat','enemies/q-monsters-bat.glb'],
 ['cactus-tall','nature/k-nature-cactus-tall.glb'],
 ['palm-tree','nature/k-nature-tree-palmdetailedtall.glb'],
 ['waterfall-rock','nature/k-nature-cliff-waterfall-rock.glb'],
 ['road-bridge','buildings/k-city-roads-road-bridge.glb'],
 ['street-light-double','buildings/q-street-streetlight-double.glb'],
 ['workbench','props/k-survival-workbench-grind.glb'],
 // Nouveaux prédateurs riggés Gobkit : clips idle, walk, attack et dead (CC0).
 ['enemy-wolf','https://gobkit.com/freebies/human011/WerewolfCaptain.glb'],
 ['enemy-tiger','https://gobkit.com/freebies/animal008/Tiger.glb'],
 ['enemy-lion','https://gobkit.com/freebies/animal006/Lion.glb'],
 ['enemy-dingo','https://gobkit.com/freebies/animal007/Dingo.glb'],
 ['enemy-devil','https://gobkit.com/freebies/animal007/TasmanianDevil.glb'],
 ['enemy-scorpion','https://gobkit.com/freebies/animal007/Scorpion.glb'],
 ['enemy-trex','https://gobkit.com/freebies/dino/Trex.glb']
];
const base='https://raw.githubusercontent.com/Touhid-HZ/shooter-asset-library/main/assets/';
const index=[];
for(const [id,rel] of worldModels){
 const file=id+'.glb';
 const fallbackColor=id.startsWith('tree')||id==='bush'||id==='grass-patch'?[0.16,0.38,0.2,1]:id.startsWith('rock')||id==='cliff'||id==='waterfall-rock'?[0.42,0.45,0.46,1]:id.startsWith('sci-')?[0.14,0.32,0.48,1]:id.startsWith('enemy')||id.startsWith('monster')||id==='zombie-prop'?[0.52,0.18,0.15,1]:id.startsWith('car')||id==='truck'?[0.25,0.4,0.58,1]:id.startsWith('city')||id.includes('building')||id==='factory'?[0.43,0.47,0.51,1]:[0.48,0.4,0.3,1];
 const url=rel.startsWith('https://')?rel:base+rel;
 await fetchGLB(url,path.join(catalogOut,file),{fallbackColor});
 index.push({id,file,source:rel.startsWith('https://')?rel:'Touhid-HZ/shooter-asset-library/'+rel,license:'CC0 1.0'});
}
await writeFile(path.join(catalogOut,'asset-index.json'),JSON.stringify(index,null,2));
