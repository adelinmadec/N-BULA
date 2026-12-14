import { build } from 'esbuild';
import { mkdir, copyFile, access, cp } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const game=path.join(root,'game');
const dist=path.join(root,'dist');
const required=[
 path.join(game,'assets/characters/player.glb'),
 path.join(game,'assets/characters/enemy.glb'),
];
for(const file of required){try{await access(file);}catch{throw new Error('Modèle GLB obligatoire manquant : '+path.relative(root,file));}}
await mkdir(path.join(game,'dist'),{recursive:true});
// Le décodeur Basis doit être inclus dans le MDC pour les textures KTX2 hors ligne.
const basisSource=path.join(root,'node_modules/three/examples/jsm/libs/basis');
const basisTarget=path.join(game,'assets/basis');
await mkdir(basisTarget,{recursive:true});
await cp(basisSource,basisTarget,{recursive:true});
await build({
 entryPoints:[path.join(game,'src/main.js')],
 bundle:true,format:'esm',platform:'browser',target:['es2020'],
 outfile:path.join(game,'dist/game.js'),minify:true,sourcemap:false,
 loader:{'.glb':'file'}
});
await mkdir(dist,{recursive:true});
const out=path.join(dist,'NebulaReborn.MDC');
const py=`import os,sys,zipfile
root,game,out=sys.argv[1:]
with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=8) as z:
 for base,dirs,files in os.walk(game):
  dirs[:]=[d for d in dirs if d not in ('.git','node_modules')]
  for name in files:
   full=os.path.join(base,name)
   rel=os.path.relpath(full,game).replace(os.sep,'/')
   z.write(full,rel)
 z.write(os.path.join(root,'manifest.txt'),'manifest.txt')
print(out,os.path.getsize(out))
`;
const proc=spawn('python3',['-c',py,root,game,out],{stdio:'inherit'});
const code=await new Promise((resolve,reject)=>{proc.on('error',reject);proc.on('exit',resolve);});
if(code!==0)throw new Error('Échec de création du paquet MDC.');
console.log('Paquet prêt :',out);
