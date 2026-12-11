import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {ORANGE_TREE_ID} from '../shared/under-the-orange-tree-video.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
// Static URLs keep these modules inside the personalise function.
export const TRACKED_FILM_OVERLAY_CODE=[
 {sandbox:'shared/tracked-films.mjs',file:new URL('../shared/tracked-films.mjs',import.meta.url)},
 {sandbox:'shared/under-the-orange-tree-video.mjs',file:new URL('../shared/under-the-orange-tree-video.mjs',import.meta.url)},
 {sandbox:'shared/music-selection.mjs',file:new URL('../shared/music-selection.mjs',import.meta.url)},
 {sandbox:'shared/anbil-avan-video.mjs',file:new URL('../shared/anbil-avan-video.mjs',import.meta.url)},
 {sandbox:'scripts/render-tracked-video.mjs',file:new URL('../scripts/render-tracked-video.mjs',import.meta.url)}
];
export const TRACKED_FILM_OVERLAY_BROWSER=[
 {sandbox:'dist/video-render.html',path:'/assets/video-workers/tracked-film/index.html'},
 {sandbox:'dist/tracked-film-render.js',path:'/assets/video-workers/tracked-film/render.js'}
];
export function trackedFilmNeedsOverlay(master){return master?.id===ORANGE_TREE_ID&&master.rendererVersion==='tracked-film-v1';}
export function trackedFilmOverlayAssets(master){
 if(!trackedFilmNeedsOverlay(master))return [];
 return [...Object.values(master.assets).map(a=>({sandbox:'public'+a.path,path:a.path,sha256:a.sha256})),...TRACKED_FILM_OVERLAY_BROWSER];
}
export function trackedFilmAssetOrigin(env=process.env){
 const host=env.VIDEO_ASSET_ORIGIN||(env.VERCEL_URL?'https://'+env.VERCEL_URL:env.VERCEL_PROJECT_PRODUCTION_URL?'https://'+env.VERCEL_PROJECT_PRODUCTION_URL:'https://findmyinvite.com');
 return String(host).replace(/\/$/,'');
}
async function readCode(){
 return Promise.all(TRACKED_FILM_OVERLAY_CODE.map(async file=>{
  try{return {path:file.sandbox,content:await readFile(file.file)};}
  catch{throw Error('The orange grove renderer is missing '+file.sandbox+'.');}
 }));
}
async function readAssets(master,env,fetchImpl=fetch){
 const origin=trackedFilmAssetOrigin(env);
 return Promise.all(trackedFilmOverlayAssets(master).map(async file=>{
  const response=await fetchImpl(origin+file.path);
  if(!response.ok)throw Error('The orange grove film could not be copied into the renderer.');
  const content=Buffer.from(await response.arrayBuffer());
  if(file.sha256&&sha(content)!==file.sha256)throw Error('The orange grove film checksum does not match.');
  return {path:file.sandbox,content};
 }));
}
async function writeBatches(box,files){
 const batch=[];
 for(const file of files){
  batch.push(file);
  if(batch.reduce((n,f)=>n+f.content.length,0)>=8*1048576||batch.length>=12){
   await box.writeFiles(batch.splice(0,batch.length));
  }
 }
 if(batch.length)await box.writeFiles(batch);
}
export async function stageTrackedFilmWorker(box,job,{env=process.env,fetchImpl=fetch}={}){
 if(!trackedFilmNeedsOverlay(job?.master))return [];
 const files=[...await readCode(),...await readAssets(job.master,env,fetchImpl)];
 await writeBatches(box,files);
 return files.map(f=>f.path);
}
