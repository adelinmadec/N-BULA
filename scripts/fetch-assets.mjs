import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const out=path.join(root,'game/assets/characters');
const weaponOut=path.join(root,'game/assets/weapons');
const kh='e124e8d8d7330a5372bc2b4d00d39a4a9d7997ea';
const three='ac926522cc6c56dbf89c9d914791da28367b4b31';
const files=[
 ['player.glb',`https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/${kh}/Models/CesiumMan/glTF-Binary/CesiumMan.glb`],
 ['player-LICENSE.md',`https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/${kh}/Models/CesiumMan/LICENSE.md`],
 ['player-metadata.json',`https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/${kh}/Models/CesiumMan/metadata.json`],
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
