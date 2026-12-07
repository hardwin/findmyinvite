import {randomUUID} from 'node:crypto';
import {HttpError} from './core.mjs';
import {uploadScenes} from '../shared/scene-uploads.mjs';
import {hash} from './video-personalise-store.mjs';
import {canRetryScene,photoCutout} from './video-photo-cutout.mjs';
import {sceneSheet,sheetSpec,SCENE_SHEET_REVISION} from './video-scene-sheet.mjs';
import {anbilOneClickPrompt} from './anbil-one-click.mjs';
import {characterSheetRef,prepareCharacterSheet} from './anbil-character-sheets.mjs';

export function oneClickService(store,owner,draft,definition,master,provider){
 const base='persistent/'+owner+'/'+draft.id+'/',key=base+'oneclick.json';
 const anbil=definition?.id==='film-anbil-avan-v1';
 const lotus=definition?.id==='film-lotus-courtyard-v1';
 const generationRevision=anbil?'anbil-character-sheets-v1':lotus?'lotus-portraits-v1':SCENE_SHEET_REVISION;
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
 async function processScene(scene,retry,sheetJobs){
  const mediaKey='media/'+scene.id+'.json';
  const existing=await store.read(mediaKey);
  let m=existing?.value;
  if(m?.status==='preparation-failed'&&!retry)return;
  const job=m?.cutoutRequest;
  const canUpdateRequest=!job||job.status==='queued'||retry&&job.status==='failed'&&canRetryScene(job);
  const outdated=m?.sceneGeneration?.revision!==generationRevision;
  if(!m||m.status==='preparation-failed'||outdated&&!m.cutoutKey&&canUpdateRequest){
   const write=existing?{etag:existing.etag}:{create:true};
   // A saved batch pins its original reference IDs even if the draft photos were edited later.
   if(scene.revision!==SCENE_SHEET_REVISION){
    const references=Object.fromEntries(scene.refs.map(({role,id})=>[role,{id}]));
    const spec=sheetSpec(definition,uploadScenes(definition).find(s=>s.slot===scene.slot),master,{...draft.payload,references});
    scene={...scene,...spec};
   }
   let bytes;
   try{bytes=await sceneSheet(store,owner,draft.id,scene);}
   catch(error){
    if(!m||m.status==='preparation-failed')await store.save(mediaKey,{id:scene.id,owner,invitationId:draft.id,kind:'image',status:'preparation-failed' },write);
    throw error;
   }
   const sha256=hash(bytes),path=base+scene.id+'/sheet-v'+SCENE_SHEET_REVISION+'-'+sha256+'.png';
   try{await store.putBytes(path,bytes,'image/png');}catch(error){if(hash(await store.bytes(path))!==sha256)throw error;}
   const pose=anbil&&definition.characterProfile.poses.find(p=>p.slot===scene.slot);
   const generation=pose?{prompt:anbilOneClickPrompt(pose),refs:scene.refs,sheets:scene.refs.map(ref=>characterSheetRef(owner,draft.id,ref))}:lotus?{prompt:scene.prompt,refs:scene.refs}:{prompt:scene.prompt};
   m={...m,id:scene.id,owner,invitationId:draft.id,key:path,durable:true,kind:'image',status:'ready',contentType:'image/png',bytes:bytes.length,sha256,
    sceneUpload:{templateId:definition.id,masterVersion:master.version,slot:scene.slot},sceneGeneration:{...generation,sample:scene.sample,revision:generationRevision}};
   try{await store.save(mediaKey,m,write);}catch(error){const winner=await store.read(mediaKey);if(winner?.value.status!=='ready')throw error;m=winner.value;}
  }
  if(m.cutoutKey)return;
  if(m.sceneGeneration?.sheets&&(!job||job.status==='queued'||job.status==='failed')){
   const sheets=await Promise.all(m.sceneGeneration.sheets.map(ref=>{
    if(!sheetJobs.has(ref.id))sheetJobs.set(ref.id,prepareCharacterSheet(store,owner,draft.id,ref,provider,retry));
    return sheetJobs.get(ref.id);
   }));
   if(sheets.some(s=>!s.ready))return;
  }
  return photoCutout(store,m,{start:true,retryFailed:retry,provider});
 }
 async function process(batch,retrySlot,{waitForQueue=false}={}){
  const work=batch.scenes.filter(s=>!retrySlot||s.slot===retrySlot);
  if(!work.length)throw new HttpError(400,'Unknown scene.');
  const deadline=Date.now()+210000;
  const sheetJobs=new Map();
  for(const scene of work){
   if(scene.original)continue;
   try{
    let result=await processScene(scene,scene.slot===retrySlot,sheetJobs);
    while(result?.retryAt){
     if(!waitForQueue||result.retryAt>deadline||Date.now()>=deadline)return;
     await new Promise(resolve=>setTimeout(resolve,Math.max(0,result.retryAt-Date.now())));
     result=await processScene(scene,false,sheetJobs);
    }
   }catch(error){
    if(retrySlot)throw error;
    console.warn('Scene preparation will need another check:',error.status||error.name);
   }
  }
 }
 async function status(row,knownPreviews=new Set()){
  row??=await read();if(!row)return {started:false,approved:false,scenes:[]};
  const sheetRows=new Map();
  const scenes=await Promise.all(row.value.scenes.map(async s=>{
   if(s.original)return {slot:s.slot,id:s.id,state:'original',retryable:false};
   const m=(await store.read('media/'+s.id+'.json'))?.value;
   const job=m?.cutoutRequest,preparationFailed=m?.status==='preparation-failed';
   const item={slot:s.slot,id:s.id,retryable:false};
   if(m?.cutoutKey){
    const preview=m.owner===owner&&m.invitationId===draft.id&&!knownPreviews.has(s.id)&&m.reviewPreview;
    return {...item,state:'ready',...(preview?{preview}:{})};
   }
   if(m?.sceneGeneration?.sheets){
    const sheets=await Promise.all(m.sceneGeneration.sheets.map(ref=>{
     if(!sheetRows.has(ref.id))sheetRows.set(ref.id,store.read('media/'+ref.id+'.json'));
     return sheetRows.get(ref.id);
    }));
    const failed=sheets.map(r=>r?.value).filter(s=>!s?.cutoutKey&&s?.cutoutRequest?.status==='failed');
    if(failed.length)return {...item,state:'failed',reason:'character-sheet',retryable:failed.every(s=>canRetryScene(s.cutoutRequest))};
   }
   if(preparationFailed)return {...item,state:'failed',reason:'preparation',retryable:true};
   if(job?.status==='failed')return {...item,state:'failed',reason:job.reason||(job.id?'generation':'unconfirmed'),retryable:canRetryScene(job)};
   return {...item,state:!job||job.status==='queued'?'queued':'processing'};
  }));
  return {started:true,approved:row.value.approved,scenes};
 }
 async function keepOriginal(slot){
  const row=await read(),scene=row?.value.scenes.find(s=>s.slot===slot);
  if(!scene)throw new HttpError(404,'Scene unavailable.');
  if(scene.original)return status(row);
  if(row.value.approved||(await status(row)).scenes.find(s=>s.slot===slot)?.state!=='failed')throw new HttpError(409,'Check the latest illustration before choosing the original.');
  const batch={...row.value,scenes:row.value.scenes.map(s=>s===scene?{...s,original:true}:s)};
  await store.save(key,batch,{etag:row.etag});
  return status({value:batch});
 }
 async function approve(){
  const row=await read(),result=await status(row);
  if(!result.started||result.scenes.some(s=>!['original','ready'].includes(s.state)))throw new HttpError(409,'Review each illustration or choose its original before approving.');
  if(!row.value.approved){try{await store.save(key,{...row.value,approved:true},{etag:row.etag});}catch(e){if(!(await read())?.value.approved)throw e;}}
  return {...result,approved:true};
 }
 async function requireApproved(photos){
  const row=await read();
  const selected=row?.value.scenes.filter(s=>!s.original)||[];
  if(!row?.value.approved||Object.keys(photos||{}).length!==selected.length||selected.some(s=>photos?.[s.slot]?.id!==s.id||photos[s.slot].mode!=='cutout'))throw new HttpError(409,'Approve the scene images before creating your video.');
 }
 return {read,begin,process,status,keepOriginal,approve,requireApproved};
}
