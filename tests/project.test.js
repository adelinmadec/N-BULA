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
 assert.match(s,/animations/);
 assert.doesNotMatch(s,/BoxGeometry|CapsuleGeometry|CylinderGeometry/);
});
test('les contrôles tactiles et PC sont présents',async()=>{
 const h=await read('../game/index.html');
 const s=await read('../game/src/main.js');
 for(const id of ['joystick','look-pad','shoot','jump'])assert.ok(h.includes('id="'+id+'"'));
 assert.match(s,/KeyW/);assert.match(s,/pointermove/);assert.match(s,/pointerdown/);
});
