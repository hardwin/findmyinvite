import {posix} from 'node:path';
import {parse} from 'es-module-lexer/js';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {trackedFilm} from '../shared/tracked-films.mjs';

const SANDBOX_ROOT='/vercel/sandbox/';
const CHUNK_BYTES=4*1048576;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

export const TRACKED_FILM_OVERLAY_BROWSER=[
 {sandbox:'dist/video-render.html',path:'/assets/video-workers/tracked-film/index.html'},
 {sandbox:'dist/tracked-film-render.js',path:'/assets/video-workers/tracked-film/render.js'}
];
export function trackedFilmNeedsOverlay(master){return !!master&&master.rendererVersion==='tracked-film-v1'&&master.id!=='wedding-bells-v1'&&!!trackedFilm(master.id);}
export function trackedFilmOverlayAssets(master){
 if(!trackedFilmNeedsOverlay(master))return [];
 return [...Object.values(master.assets).map(a=>({sandbox:'public'+a.path,path:a.path,sha256:a.sha256})),...TRACKED_FILM_OVERLAY_BROWSER];
}
export function trackedFilmAssetOrigin(env=process.env){
 const prod=env.VERCEL_PROJECT_PRODUCTION_URL?'https://'+env.VERCEL_PROJECT_PRODUCTION_URL:'https://findmyinvite.com';
 const host=env.VIDEO_ASSET_ORIGIN||(env.VERCEL_ENV==='production'?prod:env.VERCEL_URL?'https://'+env.VERCEL_URL:prod);
 return String(host).replace(/\/$/,'');
}
// The snapshot supplies render-personalized-video and the native dependencies.
// Follow the renderer's shared imports, including catalog entries added after
// the snapshot was built. Only copy code reachable from the renderer.
async function readCode(){
 const renderer='scripts/render-tracked-video.mjs';
 const pending=new Set([renderer]);
 const files=[];
 for(const path of pending){
  const content=path===renderer
   ?await readFile(new URL('../scripts/render-tracked-video.mjs',import.meta.url))
   :await readFile(new URL('../shared/'+path.slice('shared/'.length),import.meta.url));
  files.push({path:SANDBOX_ROOT+path,content});
  if(path.endsWith('.json'))continue;
  const [imports]=parse(content.toString(),path);
  for(const {n:specifier} of imports){
   if(!specifier?.startsWith('.'))continue;
   const dependency=posix.join(posix.dirname(path),specifier);
   if(dependency.startsWith('shared/'))pending.add(dependency);
  }
 }
 return files;
}
async function fetchAsset(origin,file,fetchImpl){
 const response=await fetchImpl(origin+file.path);
 if(!response.ok)throw Error('The tracked film could not be copied into the renderer ('+response.status+' '+file.path+').');
 const content=Buffer.from(await response.arrayBuffer());
 if(file.sha256&&sha(content)!==file.sha256)throw Error('The tracked film checksum does not match ('+file.path+').');
 return {path:SANDBOX_ROOT+file.sandbox,content};
}
async function writeLargeFile(box,file){
 try{
  await box.writeFiles([file]);
  return;
 }catch(error){
  if(file.content.length<=CHUNK_BYTES||typeof box.runCommand!=='function')throw error;
 }
 const parts=[];
 for(let offset=0,i=0;offset<file.content.length;offset+=CHUNK_BYTES,i++){
  const partPath=`${file.path}.part.${String(i).padStart(3,'0')}`;
  parts.push(partPath);
  await box.writeFiles([{path:partPath,content:file.content.subarray(offset,offset+CHUNK_BYTES)}]);
 }
 const r=await box.runCommand({cmd:'sh',args:['-c','cat "$1".part.* > "$1" && rm -f "$1".part.*','_',file.path],cwd:'/vercel/sandbox'});
 if(r&&r.exitCode!==0)throw Error('Could not assemble '+file.path+' in the renderer.');
}
async function writeSmallBatches(box,files){
 const batch=[];let bytes=0;
 for(const file of files){
  if(file.content.length>CHUNK_BYTES){
   if(batch.length){await box.writeFiles(batch.splice(0,batch.length));bytes=0;}
   await writeLargeFile(box,file);
   continue;
  }
  if(batch.length&&(bytes+file.content.length>CHUNK_BYTES||batch.length>=12)){
   await box.writeFiles(batch.splice(0,batch.length));bytes=0;
  }
  batch.push(file);bytes+=file.content.length;
 }
 if(batch.length)await box.writeFiles(batch);
}
export async function stageTrackedFilmWorker(box,job,{env=process.env,fetchImpl=fetch}={}){
 if(!trackedFilmNeedsOverlay(job?.master))return [];
 const written=[];
 const code=await readCode();
 await writeSmallBatches(box,code);
 // Fail during launch so the queue releases the owner's lease on import errors.
 const check=await box.runCommand({cmd:'node',args:['--input-type=module','-e',
  "await import('./scripts/render-tracked-video.mjs'); await import('./server/video-personalise.mjs');"
 ],cwd:'/vercel/sandbox'});
 if(check.exitCode!==0)throw Error('The tracked film renderer could not load its modules.');
 written.push(...code.map(f=>f.path));
 const origin=trackedFilmAssetOrigin(env);
 const small=[];let smallBytes=0;
 for(const spec of trackedFilmOverlayAssets(job.master)){
  const file=await fetchAsset(origin,spec,fetchImpl);
  written.push(file.path);
  if(file.content.length>CHUNK_BYTES){
   if(small.length){await box.writeFiles(small.splice(0,small.length));smallBytes=0;}
   await writeLargeFile(box,file);
  }else{
   if(small.length&&(smallBytes+file.content.length>CHUNK_BYTES||small.length>=12)){
    await box.writeFiles(small.splice(0,small.length));smallBytes=0;
   }
   small.push(file);smallBytes+=file.content.length;
  }
 }
 if(small.length)await box.writeFiles(small);
 return written;
}
