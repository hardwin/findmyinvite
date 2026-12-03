import {randomUUID} from 'node:crypto';
import {HttpError} from './core.mjs';
import {uploadScenes} from '../shared/scene-uploads.mjs';
import {hash} from './video-personalise-store.mjs';
import {photoCutout} from './video-photo-cutout.mjs';
import {sceneSheet,sheetSpec} from './video-scene-sheet.mjs';

export function oneClickService(store,owner,draft,definition,master,provider){
 const base='persistent/'+owner+'/'+draft.id+'/',key=base+'oneclick.json';
 const read=()=>store.read(key);
 async function begin(){
  const saved=await read();if(saved)return saved.value;
  const scenes=uploadScenes(definition).map(scene=>({...sheetSpec(definition,scene,master,draft.payload),id:randomUUID()}));
  if(!scenes.length)throw new HttpError(400,'This template has no editable scene images.');
  const references=new Map(scenes.flatMap(s=>s.refs).map(ref=>[ref.id,ref.role]));
  await Promise.all([...references].map(async([id,role])=>{
   const m=(await store.read('media/'+id+'.json'))?.value;
   if(m?.owner!==owner||m.invitationId!==draft.id||m.kind!=='image'||m.status!=='ready')throw new HttpError(409,'Choose a saved '+role+' reference for this invitation.');
  }));
  const batch={scenes,approved:false,createdAt:Date.now(),version:master.version};
  try{await store.save(key,batch,{create:true});return batch;}
  catch(error){const winner=await read();if(!winner)throw error;return winner.value;}
 }
 async function processScene(scene,retry){
  const mediaKey='media/'+scene.id+'.json';
  let m=(await store.read(mediaKey))?.value;
  if(!m){
   const bytes=await sceneSheet(store,owner,draft.id,scene),path=base+scene.id+'/sheet.png';
   try{await store.putBytes(path,bytes,'image/png');}catch(error){if(hash(await store.bytes(path))!==hash(bytes))throw error;}
   m={id:scene.id,owner,invitationId:draft.id,key:path,durable:true,kind:'image',status:'ready',contentType:'image/png',bytes:bytes.length,sha256:hash(bytes),
    sceneUpload:{templateId:definition.id,masterVersion:master.version,slot:scene.slot},sceneGeneration:{prompt:scene.prompt}};
   try{await store.save(mediaKey,m,{create:true});}catch(error){const winner=await store.read(mediaKey);if(!winner)throw error;m=winner.value;}
  }
  if(!m.cutoutKey)await photoCutout(store,m,{start:true,retryFailed:retry,provider});
 }
 async function process(batch,retrySlot){
  const work=batch.scenes.filter(s=>!retrySlot||s.slot===retrySlot);
  if(!work.length)throw new HttpError(400,'Unknown scene.');
  for(let i=0;i<work.length;i+=2){
   const results=await Promise.allSettled(work.slice(i,i+2).map(s=>processScene(s,s.slot===retrySlot)));
   for(const r of results)if(r.status==='rejected')console.warn('Scene preparation will need another check:',r.reason?.status||r.reason?.name);
  }
 }
 async function status(row){
  row??=await read();if(!row)return {started:false,approved:false,scenes:[]};
  const scenes=await Promise.all(row.value.scenes.map(async s=>{
   const m=(await store.read('media/'+s.id+'.json'))?.value;
   const delayed=!m&&Date.now()-row.value.createdAt>120000;
   const state=m?.cutoutKey?'ready':m?.cutoutRequest?.status==='failed'?'failed':delayed?'failed':'processing';
   return {slot:s.slot,id:s.id,state,retryable:delayed||state==='failed'&&m.cutoutRequest.number<2};
  }));
  return {started:true,approved:row.value.approved,scenes};
 }
 async function approve(){
  const row=await read(),result=await status(row);
  if(!result.started||result.scenes.some(s=>s.state!=='ready'))throw new HttpError(409,'Wait for every scene image before approving.');
  if(!row.value.approved){try{await store.save(key,{...row.value,approved:true},{etag:row.etag});}catch(e){if(!(await read())?.value.approved)throw e;}}
  return {...result,approved:true};
 }
 async function requireApproved(photos){
  const row=await read();
  if(!row?.value.approved||Object.keys(photos||{}).length!==row.value.scenes.length||row.value.scenes.some(s=>photos?.[s.slot]?.id!==s.id||photos[s.slot].mode!=='cutout'))throw new HttpError(409,'Approve the scene images before creating your video.');
 }
 return {read,begin,process,status,approve,requireApproved};
}
