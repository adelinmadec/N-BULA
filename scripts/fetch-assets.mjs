import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const out=path.join(root,'game/assets/characters');
const weaponOut=path.join(root,'game/assets/weapons');
const kh='e124e8d8d7330a5372bc2b4d00d39a4a9d7997ea';
const three='ac926522cc6c56dbf89c9d914791da28367b4b31';
const files=[
 ['player.glb','https://raw.githubusercontent.com/Touhid-HZ/shooter-asset-library/main/assets/characters/q-toonshooter-character-soldier.glb'],
 ['enemy.glb',`https://raw.githubusercontent.com/mrdoob/three.js/${three}/examples/models/gltf/RobotExpressive/RobotExpressive.glb`],
 ['enemy-README.md',`https://raw.githubusercontent.com/mrdoob/three.js/${three}/examples/models/gltf/RobotExpressive/README.md`]
];
const weaponUrl='https://raw.githubusercontent.com/Touhid-HZ/shooter-asset-library/main/assets/weapons/k-blaster-blaster-a.glb';
await mkdir(out,{recursive:true});
await mkdir(weaponOut,{recursive:true});
for(const [name,url] of files){
 const response=await fetch(url,{redirect:'follow'});
 if(!response.ok)throw new Error(`Téléchargement impossible (${response.status}) : ${url}`);
 const data=new Uint8Array(await response.arrayBuffer());
 if(name.endsWith('.glb')&&(data.length<20||new TextDecoder().decode(data.slice(0,4))!=='glTF'))throw new Error('GLB invalide : '+name);
 await writeFile(path.join(out,name),data);
 console.log(name,data.length+' octets');
}
const weaponResponse=await fetch(weaponUrl,{redirect:'follow'});
if(!weaponResponse.ok)throw new Error('Téléchargement de l’arme impossible : '+weaponResponse.status);
const weaponData=new Uint8Array(await weaponResponse.arrayBuffer());
if(weaponData.length<20||new TextDecoder().decode(weaponData.slice(0,4))!=='glTF')throw new Error('GLB arme invalide');
await writeFile(path.join(weaponOut,'blaster.glb'),weaponData);
console.log('blaster.glb',weaponData.length+' octets');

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
 ['weapon-rifle','weapons/q-guns50-assaultrifle-1.glb'],
 ['weapon-shotgun','weapons/k-weapon-shotgun.glb'],
 ['weapon-pistol','weapons/k-weapon-pistol.glb'],
 ['enemy-alien','enemies/q-toonshooter-b-alien.glb'],
 ['enemy-demon','enemies/q-toonshooter-b-demon.glb'],
 ['enemy-orc','enemies/q-toonshooter-b-orc.glb'],
 ['enemy-yeti','enemies/q-toonshooter-b-yeti.glb'],
 ['enemy-skeleton','enemies/q-monsters-skeleton.glb'],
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
 ['workbench','props/k-survival-workbench-grind.glb']
];
const base='https://raw.githubusercontent.com/Touhid-HZ/shooter-asset-library/main/assets/';
const index=[];
for(const [id,rel] of worldModels){
 const response=await fetch(base+rel,{redirect:'follow'});
 if(!response.ok)throw new Error('Asset monde introuvable '+rel+' ('+response.status+')');
 const data=new Uint8Array(await response.arrayBuffer());
 if(data.length<20||new TextDecoder().decode(data.slice(0,4))!=='glTF')throw new Error('GLB invalide : '+rel);
 const file=id+'.glb';await writeFile(path.join(catalogOut,file),data);
 index.push({id,file,source:'Touhid-HZ/shooter-asset-library/'+rel,license:'CC0 1.0'});
 console.log('world/'+file,data.length+' octets');
}
await writeFile(path.join(catalogOut,'asset-index.json'),JSON.stringify(index,null,2));
const gobkit=[
 ['minion-a','minion/minion-a01.glb'],['minion-b','minion/minion-b01.glb'],
 ['minion-c','minion/minion-c01.glb'],['minion-d','minion/minion-d01.glb'],
 ['monster-bat','animal/Bat.glb'],['monster-shark','animal/Shark.glb'],
 ['monster-hippo','animal/Hippo.glb'],['monster-rhino','animal/Rhino.glb']
];
const gobOut=path.join(root,'game/assets/creatures');await mkdir(gobOut,{recursive:true});
for(const [id,rel] of gobkit){
 const response=await fetch('https://raw.githubusercontent.com/Ariescar/gobkit-free-assets/main/'+rel,{redirect:'follow'});
 if(!response.ok)throw new Error('Creature introuvable '+rel+' ('+response.status+')');
 const data=new Uint8Array(await response.arrayBuffer());
 if(data.length<20||new TextDecoder().decode(data.slice(0,4))!=='glTF')throw new Error('GLB créature invalide : '+rel);
 await writeFile(path.join(gobOut,id+'.glb'),data);console.log('creature/'+id+'.glb',data.length+' octets');
}
