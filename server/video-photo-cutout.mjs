import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {readFile} from 'node:fs/promises';
import {alignToReference} from './video-character-images.mjs';
import {uploadReference} from '../shared/scene-uploads.mjs';
import {videoDefinition} from '../shared/video-personalization.mjs';
import {HttpError} from './core.mjs';
import {hash} from './video-personalise-store.mjs';
import {replicateProvider} from './video-character-provider.mjs';
import {studioFaceDetail} from './video-scene-sheet.mjs';
import {oneClickPortraits} from './video-scene-identities.mjs';
import {encodeReviewPreview} from './video-review-preview.mjs';

export async function photoCutout(store,media,{start=false,retryFailed=true,sourceBytes,provider=replicateProvider(),onStart=async()=>{},createPrediction}={}){
 const recordKey='media/'+media.id+'.json',row=await store.read(recordKey),m=row?.value;
 if(!m||m.owner!==media.owner||m.kind!=='image'||m.status!=='ready')throw new HttpError(400,'Choose a saved photo.');
 if(m.cutoutKey)return {ready:true};
 let job=m.cutoutRequest;
 if(job?.status==='queued'&&(!start||Date.now()<job.retryAt))return {ready:false,retryAt:job.retryAt};
 if(!job||job.status==='failed'||job.status==='queued'){
  if(!start||job?.status==='failed'&&!retryFailed)return {ready:false,started:!!job,failed:job?.status==='failed'};
  if(m.sceneGeneration&&job?.status==='failed'&&!canRetryScene(job))return {ready:false,failed:true};
  job={attempt:randomUUID(),number:(job?.number||0)+1,status:'submitting',local:!!m.sceneUpload&&!m.sceneGeneration,since:Date.now(),...(job?.throttles?{throttles:job.throttles}:{})};
  try{await store.save(recordKey,{...m,cutoutRequest:job},{etag:row.etag});}catch{return {ready:false};}
  let submitting=false;
  try{
   const directPortraits=!!m.sceneGeneration?.refs;
   const original=m.sceneUpload&&!directPortraits?(sourceBytes??await store.bytes(m.key)):null;
   if(original&&!m.sceneGeneration){
    await requireTransparentScene(original);
    return await saveCutout(store,recordKey,m,await sharp(original).rotate().png().toBuffer(),job.attempt);
   }
   await onStart();
   let image;
   if(m.characterSheet){
    const photo=await sharp(await store.bytes(m.key),{limitInputPixels:16000000}).rotate()
     .resize({width:1800,height:1800,fit:'inside',withoutEnlargement:true}).flatten({background:'white'}).jpeg({quality:94}).toBuffer();
    image='data:image/jpeg;base64,'+photo.toString('base64');
   }else if(!directPortraits)image='data:'+m.contentType+';base64,'+(original||await store.bytes(m.key)).toString('base64');
   const hook=callback(m.id,job.attempt);
   const inputs=directPortraits?await oneClickPortraits(store,m):[image];
   if(m.characterSheet?.hairSample){
    const path=m.characterSheet.hairSample;
    const art=await sharp(await readFile('public'+path)).png().toBuffer();
    inputs.push('data:image/png;base64,'+art.toString('base64'));
   }
   if(m.sceneGeneration?.sample){
    const sample=m.sceneGeneration.sample;
    const type=sample.endsWith('.webp')?'image/webp':/\.jpe?g$/i.test(sample)?'image/jpeg':'image/png';
    const studio=await readFile('public'+sample);
    inputs.unshift('data:'+type+';base64,'+studio.toString('base64'));
    if(m.sceneGeneration.faceDetail){
     const view=await studioFaceDetail(studio,m.sceneGeneration.faceDetail);
     const detail=await view.resize({width:900,height:900,fit:'inside'}).png().toBuffer();
     inputs.push('data:image/png;base64,'+detail.toString('base64'));
    }
   }
   submitting=true;
   const prediction=createPrediction?await createPrediction(image,hook):m.sceneGeneration?await provider.create({input_images:inputs,prompt:m.sceneGeneration.prompt,quality:m.characterSheet||m.sceneGeneration.sheets?'high':'low',complexity:'low',aspect_ratio:m.characterSheet?'3:2':'auto',background:'transparent',output_format:'png',number_of_images:1},hook,false):await provider.removeBackground(image,hook);
   await setPrediction(store,recordKey,job.attempt,prediction.id);
  }catch(error){
   if(m.sceneGeneration&&submitting&&error.status===429){
    const current=await store.read(recordKey);
    const throttles=(job.throttles||0)+1;
    const delay=Math.max(error.retryAfterMs||0,Math.min(120000,12000*2**Math.min(throttles-1,4)));
    const retryAt=Date.now()+delay;
    if(current?.value.cutoutRequest?.attempt===job.attempt&&!current.value.cutoutRequest.id){
     await store.save(recordKey,{...current.value,cutoutRequest:{...job,status:'queued',retryAt,throttles,number:job.number-1}},{etag:current.etag});
    }
    return {ready:false,retryAt};
   }
   if(!submitting||error.status===429||error.status===422||error.code==='CHARACTER_QUALITY'||error.providerStatus&&error.providerStatus<500){
    const current=await store.read(recordKey);
    if(current?.value.cutoutRequest?.attempt===job.attempt)await store.save(recordKey,{...current.value,cutoutRequest:{...job,status:'failed',reason:'submission'}},{etag:current.etag});
    throw error;
   }
  }
  return {ready:false};
 }
 if(job.local&&!job.id){
  if(Date.now()-job.since>30000){
   const latest=await store.read(recordKey);
   if(!latest.value.cutoutKey&&latest.value.cutoutRequest?.attempt===job.attempt){
    await store.save(recordKey,{...latest.value,cutoutRequest:{...job,status:'failed'}},{etag:latest.etag});
    return {ready:false,failed:true};
   }
  }
  return {ready:false};
 }
 if(!job.id){
  if(Date.now()-job.since>15000){const recent=await provider.recent(),match=recent.results?.find(p=>p.webhook===callback(m.id,job.attempt));if(match)await setPrediction(store,recordKey,job.attempt,match.id);else if(Date.now()-job.since>300000){await store.save(recordKey,{...m,cutoutRequest:{...job,status:'failed',reason:'unconfirmed'}},{etag:row.etag});return {ready:false,failed:true};}}
  return {ready:false};
 }
 const result=await provider.get(job.id);
 if(['failed','canceled'].includes(result.status)){await store.save(recordKey,{...m,cutoutRequest:{...job,status:'failed',reason:'generation'}},{etag:row.etag});return {ready:false,failed:true};}
 const url=Array.isArray(result.output)?result.output[0]:result.output;if(result.status!=='succeeded'||typeof url!=='string')return {ready:false};
 let png=await provider.output(url);
 try{
 if(m.sceneGeneration)await requireTransparentScene(png);
 else if(m.sceneUpload){
  const original=await sharp(await store.bytes(m.key),{limitInputPixels:16000000}).rotate().removeAlpha().toColourspace('srgb').png().toBuffer({resolveWithObject:true});
  if(!await transparentSubject(png))throw new HttpError(422,'Choose a picture with a clear subject.');
  const mask=await sharp(png).extractChannel('alpha').resize(original.info.width,original.info.height,{fit:'fill'}).raw().toBuffer();
  png=await sharp(original.data).joinChannel(mask,{raw:{width:original.info.width,height:original.info.height,channels:1}}).png().toBuffer();
 }
 return await saveCutout(store,recordKey,m,png,job.attempt);
 }catch(error){
  if(error.status===422||error.code==='CHARACTER_QUALITY'){
   const latest=await store.read(recordKey);
   if(!latest.value.cutoutKey&&latest.value.cutoutRequest?.attempt===job.attempt)await store.save(recordKey,{...latest.value,cutoutRequest:{...job,status:'failed',reason:'image-quality'}},{etag:latest.etag});
   return {ready:false,failed:true};
  }
  throw error;
 }
}
export function canRetryScene(job){
 // Older rejected submissions spent a retry before a prediction ID was issued.
 return (job.number||0)<2||job.number===2&&!job.id&&!job.reason;
}
export async function requireTransparentScene(bytes){
 if(!await transparentSubject(bytes))throw new HttpError(422,'This picture has a solid background. Ask ChatGPT for a transparent PNG and upload that file.');
}
async function transparentSubject(bytes){
 const image=sharp(bytes,{limitInputPixels:16000000});if(!(await image.metadata()).hasAlpha)return false;
 const alpha=await image.extractChannel('alpha').resize(96,96,{fit:'fill'}).raw().toBuffer();
 return alpha.filter(v=>v<20).length>alpha.length*.04&&alpha.filter(v=>v>128).length>alpha.length*.02;
}
async function saveCutout(store,recordKey,m,png,attempt){
 const definition=m.sceneUpload&&videoDefinition(m.sceneUpload.templateId,m.sceneUpload.masterVersion);
 const alignment=definition?.photoSlots?.find(s=>s.slot===m.sceneUpload?.slot);
 const align=definition?.characterProfile||alignment?.alignment==='reference';
 const sample=m.sceneGeneration?.sample||(align&&uploadReference(definition,m.sceneUpload.slot));
 if(sample){
  const studio=await readFile('public'+sample);
  if(m.sceneGeneration?.refs){
   // Catch returned studio artwork even when its PNG has been re-encoded.
   const thumbnail=async bytes=>{
    const {data,info}=await sharp(bytes,{limitInputPixels:16000000}).flatten({background:'white'}).removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true});
    return sharp(data,{raw:info}).resize(96,120,{fit:'fill'}).raw().toBuffer();
   };
   const [actual,original]=await Promise.all([thumbnail(png),thumbnail(studio)]);
   if(actual.every((v,i)=>Math.abs(v-original[i])<=2))throw new HttpError(422,'The illustration service returned the original scene. Retry this scene.');
  }
  if(align)png=(await alignToReference(png,studio,{minSilhouette:alignment?.minSilhouette||0})).bytes;
 }
 const image=sharp(png,{limitInputPixels:16000000}),meta=await image.metadata();
 if(meta.format!=='png'||!meta.hasAlpha)throw new HttpError(422,'The photo needs a transparent background. Choose another photo.');
 const alpha=await image.clone().ensureAlpha().extractChannel(3).resize(96,96,{fit:'fill'}).raw().toBuffer();
 if(!alpha.some(value=>value>64)||!alpha.some(value=>value<64))throw new HttpError(422,'Choose an image with a visible subject and a clear background.');
 const sha=hash(png);
 const key=m.durable?'persistent/'+m.owner+'/'+m.invitationId+'/'+m.id+'/cutout-'+sha+'.png':'cutouts/'+m.owner+'/'+m.id+'-'+sha+'.png';
 try{await store.putBytes(key,png,'image/png');}catch(error){if(hash(await store.bytes(key))!==sha)throw error;}
 const latest=await store.read(recordKey);
 if(latest.value.cutoutKey)return {ready:true};
 if(latest.value.cutoutRequest?.attempt!==attempt)return {ready:false};
 const review=m.sceneGeneration&&m.sceneUpload?{reviewPreview:await encodeReviewPreview(png)}:{};
 try{await store.save(recordKey,{...latest.value,cutoutKey:key,cutoutSha256:sha,...review},{etag:latest.etag});}
 catch(error){if(!(await store.read(recordKey))?.value.cutoutKey)throw error;}
 return {ready:true};
}
const callback=(id,attempt)=>'https://findmyinvite.com/api/video-characters?action=cutout-callback&id='+id+'&attempt='+attempt;
export async function setPrediction(store,key,attempt,id){
 const row=await store.read(key),job=row?.value?.cutoutRequest;
 if(!job||job.attempt!==attempt||job.id||!id)return;
 await store.save(key,{...row.value,cutoutRequest:{...job,id,status:'processing'}},{etag:row.etag});
}
export async function finishSceneCallback(store,id,attempt,predictionId,provider){
 const key='media/'+id+'.json';
 await setPrediction(store,key,attempt,predictionId);
 const m=(await store.read(key))?.value;
 if((m?.sceneUpload||m?.characterSheet)&&!m.cutoutKey&&m.cutoutRequest?.attempt===attempt&&m.cutoutRequest.id===predictionId){
  await photoCutout(store,m,{provider});
 }
}
