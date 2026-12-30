import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {trackedFilm} from '../shared/tracked-films.mjs';

const SANDBOX_ROOT='/vercel/sandbox/';
const CHUNK_BYTES=4*1048576;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

// The base snapshot provides video-personalise and the native packages. Stage
// the media handoff and local HTTP server with the renderer so even an older
// snapshot can supply approved portraits. Literal URLs keep code in the API bundle.
const codeReaders={
 'shared/video-personalization.mjs':()=>readFile(new URL('../shared/video-personalization.mjs',import.meta.url)),
 'shared/template-forms.mjs':()=>readFile(new URL('../shared/template-forms.mjs',import.meta.url)),
 'shared/template-contract.mjs':()=>readFile(new URL('../shared/template-contract.mjs',import.meta.url)),
 'shared/invitation-languages.mjs':()=>readFile(new URL('../shared/invitation-languages.mjs',import.meta.url)),
 'shared/pricing.mjs':()=>readFile(new URL('../shared/pricing.mjs',import.meta.url)),
 'shared/music-seeds.json':()=>readFile(new URL('../shared/music-seeds.json',import.meta.url)),
 'shared/music-selection.mjs':()=>readFile(new URL('../shared/music-selection.mjs',import.meta.url)),
 'shared/tracked-films.mjs':()=>readFile(new URL('../shared/tracked-films.mjs',import.meta.url)),
 'shared/wedding-bells-video.mjs':()=>readFile(new URL('../shared/wedding-bells-video.mjs',import.meta.url)),
 'shared/wedding-bells-version.mjs':()=>readFile(new URL('../shared/wedding-bells-version.mjs',import.meta.url)),
 'shared/under-the-orange-tree-video.mjs':()=>readFile(new URL('../shared/under-the-orange-tree-video.mjs',import.meta.url)),
 'shared/temple-film-video.mjs':()=>readFile(new URL('../shared/temple-film-video.mjs',import.meta.url)),
 'shared/wedding-jaya-mangalam-video.mjs':()=>readFile(new URL('../shared/wedding-jaya-mangalam-video.mjs',import.meta.url)),
 'shared/video-catalog.mjs':()=>readFile(new URL('../shared/video-catalog.mjs',import.meta.url)),
 'shared/temple-video.mjs':()=>readFile(new URL('../shared/temple-video.mjs',import.meta.url)),
 'shared/anbil-avan-video.mjs':()=>readFile(new URL('../shared/anbil-avan-video.mjs',import.meta.url)),
 'shared/lotus-courtyard-video.mjs':()=>readFile(new URL('../shared/lotus-courtyard-video.mjs',import.meta.url)),
 'shared/were-next-video.mjs':()=>readFile(new URL('../shared/were-next-video.mjs',import.meta.url)),
 'shared/engagement-video.mjs':()=>readFile(new URL('../shared/engagement-video.mjs',import.meta.url)),
 'shared/video-master-version.mjs':()=>readFile(new URL('../shared/video-master-version.mjs',import.meta.url)),
 'shared/studio-couple-layer.mjs':()=>readFile(new URL('../shared/studio-couple-layer.mjs',import.meta.url)),
 'shared/video-render-limits.mjs':()=>readFile(new URL('../shared/video-render-limits.mjs',import.meta.url)),
 'scripts/video-personalise-worker.mjs':()=>readFile(new URL('../scripts/video-personalise-worker.mjs',import.meta.url)),
 'scripts/render-personalized-video.mjs':()=>readFile(new URL('../scripts/render-personalized-video.mjs',import.meta.url)),
 'scripts/render-tracked-video.mjs':()=>readFile(new URL('../scripts/render-tracked-video.mjs',import.meta.url))
};
export const TRACKED_FILM_OVERLAY_CODE=Object.keys(codeReaders).map(sandbox=>({sandbox}));
export const TRACKED_FILM_OVERLAY_BROWSER=[
 {sandbox:'dist/video-render.html',path:'/assets/video-workers/tracked-film/index.html'},
 {sandbox:'dist/tracked-film-render.js',path:'/assets/video-workers/tracked-film/render.js'}
];
export function trackedFilmNeedsOverlay(master){return !!master&&master.rendererVersion==='tracked-film-v1'&&master.id!=='wedding-bells-v1'&&!!trackedFilm(master.id);}
export function trackedFilmOverlayAssets(master,{personal=!!master?.assets?.personal}={}){
 if(!trackedFilmNeedsOverlay(master))return [];
 const files=Object.entries(master.assets)
  .filter(([key])=>personal||!['personal','portraits'].includes(key))
  .map(([,a])=>({sandbox:'public'+a.path,path:a.path,sha256:a.sha256}));
 // A dissolving pair of portraits may mix an edited and an original scene.
 // Only studio artwork belongs here. Customer cutouts stay in private storage.
 if(personal){
  for(const slot of trackedFilm(master.id).definition.photoSlots){
   const path=slot.reference;
   if(!/^\/assets\/video-scenes\/[\w-]+\/assets\/ref-[\w-]+\.(?:png|webp)$/.test(path))throw Error('Invalid portrait reference.');
   files.push({sandbox:'public'+path,path});
  }
 }
 return [...files,...TRACKED_FILM_OVERLAY_BROWSER];
}
export function trackedFilmAssetOrigin(env=process.env){
 const prod=env.VERCEL_PROJECT_PRODUCTION_URL?'https://'+env.VERCEL_PROJECT_PRODUCTION_URL:'https://findmyinvite.com';
 const host=env.VIDEO_ASSET_ORIGIN||(env.VERCEL_ENV==='production'?prod:env.VERCEL_URL?'https://'+env.VERCEL_URL:prod);
 return String(host).replace(/\/$/,'');
}
async function readCode(){
 return Promise.all(Object.entries(codeReaders).map(async([sandbox,read])=>{
  try{return {path:SANDBOX_ROOT+sandbox,content:await read()};}
  catch{throw Error('The tracked film renderer is missing '+sandbox+'.');}
 }));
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
 // A missing import otherwise fails after detaching the worker and leaves the
 // customer waiting for a render lease to expire.
 const startup=await box.runCommand({
  cmd:'node',cwd:'/vercel/sandbox',
  args:['--input-type=module','-e',"await import('./scripts/render-tracked-video.mjs'); await import('./server/video-personalise.mjs');"]
 });
 if(startup.exitCode!==0)throw Error('The tracked film renderer could not load its modules.');
 written.push(...code.map(f=>f.path));
 const origin=trackedFilmAssetOrigin(env);
 const small=[];let smallBytes=0;
 const personal=Object.keys(job.content?.photos||{}).length>0;
 for(const spec of trackedFilmOverlayAssets(job.master,{personal})){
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
