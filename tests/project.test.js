import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read=p=>readFile(new URL(p,import.meta.url),'utf8');

test('le manifeste déclare un point d’entrée HTML valide',async()=>{
 const m=await read('../manifest.txt');
 assert.match(m,/^TYPE=web$/m);
 assert.match(m,/^ENTRYPOINT=index\.html$/m);
});
test('le jeu charge de vrais GLB et refuse les modèles sans animations',async()=>{
 const s=await read('../game/src/main.js');
 assert.match(s,/GLTFLoader/);
 assert.match(s,/player\.glb/);
 assert.match(s,/enemy\.glb/);
 assert.match(s,/assets\/weapons\/blaster\.glb/);
 assert.match(s,/function resetInputs/);
 assert.match(s,/lostpointercapture/);
 assert.match(s,/function playAction\(next,actor='player'\)/);
 assert.match(s,/animations/);
 assert.doesNotMatch(s,/BoxGeometry|CapsuleGeometry|CylinderGeometry/);
});
test('les contrôles tactiles et PC sont présents',async()=>{
 const h=await read('../game/index.html');
 const s=await read('../game/src/main.js');
 for(const id of ['joystick','look-pad','shoot','jump'])assert.ok(h.includes('id="'+id+'"'));
 assert.match(s,/KeyW/);assert.match(s,/pointermove/);assert.match(s,/pointerdown/);
});
test('les deux modèles distribués sont des GLB riggés avec des animations',async()=>{
 for(const name of ['player','enemy']){
  const b=await readFile(new URL('../game/assets/characters/'+name+'.glb',import.meta.url));
  assert.equal(b.toString('ascii',0,4),'glTF',name+' doit être un GLB valide');
  assert.equal(b.readUInt32LE(4),2,name+' doit être glTF 2.0');
  const jsonLength=b.readUInt32LE(12);
  const doc=JSON.parse(b.toString('utf8',20,20+jsonLength).replace(/\0+$/,''));
  assert.ok(doc.skins?.length>0,name+' doit avoir un squelette');
  assert.ok(doc.animations?.length>0,name+' doit avoir des animations');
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
 assert.match(a,/const worldModels=/);
 assert.match(a,/enemy-alien/);
 assert.match(a,/weapon-rifle/);
 assert.match(a,/minion-a01\.glb/);
 assert.match(a,/monster-shark/);
 assert.match(a,/CC0/);
});
