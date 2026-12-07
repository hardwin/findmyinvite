import {videoPublicCatalog} from '../server/video-public-catalog.mjs';
import {isVersionedVideo,videoDraftVersion,videoMasterVersion,videoNewOrSavedVersion} from '../shared/video-master-version.mjs';
import {withCatalogIdentity} from '../server/catalog-identity.mjs';
import {deliveryLink,deliverVideo} from '../server/video-delivery.mjs';
import {videoDownloadTicket} from '../server/video-download-ticket.mjs';
import {queueVideoRender} from '../server/video-render-queue.mjs';
import {handleUpload} from '@vercel/blob/client';
import {get,head} from '@vercel/blob';
import {randomUUID} from 'node:crypto';
import {waitUntil} from '@vercel/functions';
import {HttpError,bodyJson,method,respond,fail,rate} from '../server/core.mjs';
import {videoActor} from '../server/video-assistance.mjs';
import {operator} from '../server/template-cms.mjs';
import {DEFAULT_PUBLIC_VIDEO_ID} from '../shared/video-visibility.mjs';
import {requireVideoVisibility} from '../server/video-visibility.mjs';
import {videoStore,hash,VIDEO_TTL} from '../server/video-personalise-store.mjs';
import {videoConfig,videoService,publicJob,loadVideoMaster,requireVideoRelease} from '../server/video-personalise.mjs';
import {launchVideoRender,stopVideoSandbox} from '../server/video-personalise-cloud.mjs';
import {uploadScenes} from '../shared/scene-uploads.mjs';
import {oneClickService} from '../server/video-one-click.mjs';
import {sheetSpec,sceneSheet} from '../server/video-scene-sheet.mjs';
import {photoCutout,requireTransparentScene} from '../server/video-photo-cutout.mjs';
import {validateSceneUpload,saveSceneSource} from '../server/video-scene-upload.mjs';
import {SCENE_PNG_UPLOAD_BYTES} from '../shared/template-image.mjs';
import {matchesMediaType} from '../server/template-file-validation.mjs';
import {mediaRange} from '../server/template-media-range.mjs';
import {videoDefinition,DEFAULT_VIDEO_ID} from '../shared/video-personalization.mjs';
import {PHOTO_FEES} from '../shared/video-pricing.mjs';
import {videoPaymentService,videoPrice} from '../server/video-payments.mjs';
import {recordVideoCheckout} from '../server/owner/events.mjs';
import {draftService} from '../server/personalization-drafts.mjs';
import {db} from '../server/core.mjs';
import {validatePreparedCharacters} from '../server/video-character-access.mjs';
const types={image:['image/jpeg','image/png','image/webp'],audio:['audio/mpeg','audio/mp4','audio/ogg','audio/wav','audio/aac']};
const limits={image:1048576,audio:20*1048576};
export const config={maxDuration:300,memory:1024};
export function uploadSignature(bytes,type){return matchesMediaType(bytes,type)||type==='audio/wav'&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WAVE'||type==='audio/aac'&&bytes[0]===255&&(bytes[1]&246)===240;}
async function stopCompletedRender(store,job){if(store.local||!job.sandboxId||job.sandboxStoppedAt||!['ready','failed'].includes(job.status))return;try{await stopVideoSandbox(job.sandboxId);const row=await store.read('jobs/'+job.id+'.json');if(row?.value.attempt===job.attempt)await store.save('jobs/'+job.id+'.json',{...row.value,sandboxStoppedAt:new Date().toISOString()},{etag:row.etag});}catch(e){console.error('Video worker cleanup will retry:',job.id,e.message);}}
export default async function handler(req,res){const store=videoStore(),service=videoService({store,launch:(job,secret)=>queueVideoRender(job,secret,{launch:launchVideoRender,finish:(...args)=>service.finish(...args),waitUntil})});try{
 const q=new URL(req.url,'https://findmyinvite.com').searchParams,action=q.get('action')||'template';
 if(action==='delivery-file'||action==='delivery-check'){
  method(req,['POST']);let token;
  if(String(req.headers['content-type']||'').startsWith('application/x-www-form-urlencoded')){
   if(req.body&&typeof req.body==='object')token=req.body.token;
   else {let raw=typeof req.body==='string'?req.body:'';if(req.body===undefined)for await(const part of req){raw+=part;if(raw.length>1024)throw new HttpError(413,'Invalid link.');}token=new URLSearchParams(raw).get('token');}
  }else token=(await bodyJson(req,1024)).token;
  try{return await deliverVideo(req,res,store,action,token);}catch(error){
   if(action==='delivery-file'&&error.status===410){res.setHeader('Location','/download/video');res.statusCode=303;return res.end();}
   throw error;
  }
 }
 if(action==='templates'){
  method(req,['GET']);const includeHidden=q.get('includeHidden')==='1';if(includeHidden)await operator(req);
  const {templates,musicUnavailable}=await videoPublicCatalog({includeHidden});
  res.setHeader('Cache-Control',includeHidden?'private, no-store':musicUnavailable?'no-store':'public, max-age=0, must-revalidate, s-maxage=60');if(includeHidden)res.setHeader('Vary','Cookie, Authorization');res.setHeader('X-Content-Type-Options','nosniff');return res.status(200).json({templates});
 }
 if(action==='template'){
  method(req,['GET']);
  const templateId=q.get('template')||DEFAULT_PUBLIC_VIDEO_ID;
  await requireVideoVisibility(req,templateId,q.get('invitationId'),req.headers['x-fmi-assist']?{user:await videoActor(req,'video',action,{store})}:{});
  const requested=q.get('masterVersion');
  const version=isVersionedVideo(templateId)&&(requested||templateId!=='film-oonjal-v1')
   ?videoMasterVersion(templateId,Number(requested||(['wedding-bells-v1','film-were-next-v1','film-anbil-avan-v1','film-lotus-courtyard-v1'].includes(templateId)?1:3))):undefined;
  const config=await videoConfig(process.env,templateId,undefined,version);
  return respond(res,200,{...(await withCatalogIdentity([config],'video'))[0],price:videoPrice(process.env,templateId)});
 }
 if(action==='retention'){method(req,['GET']);if(!process.env.CRON_SECRET||req.headers.authorization!=='Bearer '+process.env.CRON_SECRET)throw new HttpError(401,'Unauthorized');await store.expired();await draftService({store}).cleanupDeleted();return respond(res,200,{ok:true});}
 if(action==='callback'){method(req,['POST']);const b=await bodyJson(req),secret=String(req.headers['x-video-secret']||'');const result=await service.finish(b.id,secret,b);const row=await store.read('jobs/'+b.id+'.json');if(['ready','failed'].includes(result.status)&&row?.value.sandboxId)waitUntil(stopVideoSandbox(row.value.sandboxId).catch(()=>{}));return respond(res,200,result);}
 if(action==='upload'){method(req,['POST']);const body=await bodyJson(req);return respond(res,200,await handleUpload({request:req,body,onBeforeGenerateToken:async pathname=>{const user=await videoActor(req,'video',action,{uploadPath:pathname,store}),m=/^video-personalise\/(?:uploads\/([a-f0-9-]{36})\/([a-f0-9-]{36})|persistent\/([a-f0-9-]{36})\/([a-f0-9-]{36})\/([a-f0-9-]{36})\/original)$/.exec(pathname);if(!m||(m[1]||m[3])!==user.id)throw new HttpError(403,'Upload not reserved.');const record=await service.media(user.id,m[2]||m[5]);if(pathname!==store.prefix+record.key)throw new HttpError(403,'Upload not reserved.');if(record.status!=='pending')throw new HttpError(409,'Upload already completed.');return {allowedContentTypes:types[record.kind],maximumSizeInBytes:limits[record.kind],addRandomSuffix:false,allowOverwrite:false,validUntil:Date.now()+600000};},onUploadCompleted:async()=>{}}));}
 const user=await videoActor(req,'video',action,{store});
 if(action==='assist-status'){
  method(req,['GET']);const order=user.assistedOrder;if(!order)throw new HttpError(403,'Owner access is required.');
  const drafts=draftService({store}),d=await drafts.get(user.id,order.id,{optional:true});
  const jobId=d?.last_job_id||d?.payload?.job?.id,job=jobId?await drafts.jobView(user.id,jobId):null;
  let step=d?.payload?.formStepId||'details';
  if(d?.payload?.charactersChoice==='personal'&&videoDefinition(order.template_id).characterProfile){
   const [set]=await db('video_character_sets?invitation_id=eq.'+order.id+'&owner_id=eq.'+user.id+'&status=neq.superseded&order=created_at.desc&select=id,status&limit=1');
   if(set){
    const labels={identities:'Preparing faces',identity_review:'Faces ready for review',poses:'Preparing scene illustrations',review:'Scenes ready for approval',approved:'Illustrations approved'};
    step=labels[set.status]||step;
    if(['identities','poses'].includes(set.status)){
     const [failed]=await db('video_character_assets?set_id=eq.'+set.id+'&status=eq.failed&select=id&limit=1');
     if(failed)step='Illustrations need a retry';
    }
   }
  }
  return respond(res,200,{templateId:order.template_id,step,job});
 }
 if(['payment-status','payment-order','payment-verify','payment-promo','payment-photo-plan'].includes(action)){
  method(req,action==='payment-status'?['GET']:['POST']);
  const b=action==='payment-status'?Object.fromEntries(q):await bodyJson(req,4000),templateId=b.templateId||DEFAULT_VIDEO_ID;
  await requireVideoVisibility(req,templateId,b.invitationId,{user});
  requireVideoRelease(await loadVideoMaster(templateId),process.env);
  await rate(req,'video-'+(action==='payment-promo'?'promo':'checkout')+':'+user.id,action==='payment-promo'?10:60,3600);
  const draft=await draftService({store}).get(user.id,b.invitationId,{optional:true});
  const plan=b.photoPlan||draft?.payload?.photoPlan||'original';
  if(!Object.hasOwn(PHOTO_FEES,plan))throw new HttpError(400,'Choose a photo option.');
  if(['payment-order','payment-promo','payment-photo-plan'].includes(action)){
   const payload=draft?.payload,definition=videoDefinition(templateId,isVersionedVideo(templateId)?videoNewOrSavedVersion(templateId,payload):undefined);
   if(!draft||draft.template_id!==templateId)throw new HttpError(409,'Save the invitation before checkout.');
   if(PHOTO_FEES[plan]&&!uploadScenes(definition).length)throw new HttpError(400,'This photo option needs a template with editable scenes.');
  }
  const payments=videoPaymentService(),args=[user.id,b.invitationId,templateId];
  if(action==='payment-photo-plan')return respond(res,200,await payments.switchPromoPlan(...args,plan));
  const result=action==='payment-status'?await payments.status(...args):action==='payment-order'?await payments.order(...args,plan):action==='payment-promo'?await payments.promo(...args,b.code,plan):await payments.verify(...args,b);
  if(b.analytics)waitUntil(recordVideoCheckout(req,action,result,b.analytics,templateId).catch(()=>console.warn('Video checkout reporting could not be saved.')));
  return respond(res,200,result);
 }
 if(action==='scene-sheet'||action.startsWith('oneclick-')){
  const reading=['scene-sheet','oneclick-status'].includes(action);
  method(req,reading?['GET']:['POST']);
  const b=reading?Object.fromEntries(q):await bodyJson(req,4000),{invitationId,templateId}=b;
  await videoPaymentService().requirePlan(user.id,invitationId,templateId,action==='scene-sheet'?'diy':'oneclick');
  const draft=await draftService({store}).get(user.id,invitationId);
  if(draft.template_id!==templateId||draft.kind!=='video')throw new HttpError(404,'Invitation unavailable.');
  const master=await loadVideoMaster(templateId,isVersionedVideo(templateId)?videoDraftVersion(templateId,draft.payload):undefined),definition=videoDefinition(templateId,master.version);
  requireVideoRelease(master,process.env);
  const workflow=oneClickService(store,user.id,draft,definition,master);
  if(action==='scene-sheet'){
   const scene=uploadScenes(definition).find(s=>s.slot===b.slot);if(!scene)throw new HttpError(400,'Unknown scene.');
   const spec=sheetSpec(definition,scene,master,draft.payload);
   const bytes=await sceneSheet(store,user.id,invitationId,spec);
   res.setHeader('Cache-Control','private, no-store');res.setHeader('Content-Type','image/png');
   res.setHeader('X-Scene-Prompt',encodeURIComponent(spec.prompt));return res.end(bytes);
  }
  if(action==='oneclick-status')return respond(res,200,await workflow.status());
  if(action==='oneclick-original')return respond(res,200,await workflow.keepOriginal(b.slot));
  if(action==='oneclick-approve')return respond(res,200,await workflow.approve());
  if(['oneclick-start','oneclick-resume','oneclick-retry'].includes(action)){
   await rate(req,'scene-generation:'+user.id,90,3600);
   const batch=action==='oneclick-start'?await workflow.begin():(await workflow.read())?.value;
   if(!batch)throw new HttpError(409,'Start scene creation first.');
   if(action==='oneclick-retry'&&!batch.scenes.some(s=>s.slot===b.slot))throw new HttpError(400,'Choose a scene to retry.');
   if(!batch.approved){
    if(action==='oneclick-retry')await workflow.process(batch,b.slot);
    else waitUntil(workflow.process(batch,undefined,{waitForQueue:action==='oneclick-start'}).catch(()=>console.warn('Scene batch needs a status check.')));
   }
   return respond(res,202,await workflow.status());
  }
  throw new HttpError(404,'Unknown scene action.');
 }
 if(action==='scene-upload'){
  method(req,['POST']);
  const templateId=q.get('templateId'),invitationId=q.get('invitationId'),slot=q.get('slot');
  await videoPaymentService().requirePlan(user.id,invitationId,templateId,'diy');
  await requireVideoVisibility(req,templateId,invitationId,{user});
  await rate(req,'video-upload:'+user.id,40,3600);
  const draft=await draftService({store}).get(user.id,invitationId);
  if(draft.kind!=='video'||draft.template_id!==templateId)throw new HttpError(400,'Open the invitation before uploading a scene.');
  const master=await loadVideoMaster(templateId,isVersionedVideo(templateId)?videoDraftVersion(templateId,draft.payload):undefined);
  requireVideoRelease(master,process.env);
  if(!uploadScenes(videoDefinition(templateId,master.version)).some(scene=>scene.slot===slot))throw new HttpError(400,'Choose an editable scene.');
  const transport=String(req.headers['content-type']||'').split(';')[0];
  const type=transport==='application/octet-stream'?req.headers['x-fmi-image-type']:transport;
  if(!types.image.includes(type))throw new HttpError(400,'Choose a supported image.');
  const limit=type==='image/png'?SCENE_PNG_UPLOAD_BYTES:limits.image;
  if(Number(req.headers['content-length'])>limit)throw new HttpError(413,'File exceeds the upload limit.');
  let bytes=req.body;
  if(!Buffer.isBuffer(bytes)){
   const chunks=[];let length=0;
   for await(const chunk of req){length+=chunk.length;if(length>limit)throw new HttpError(413,'File exceeds the upload limit.');chunks.push(chunk);}
   bytes=Buffer.concat(chunks);
  }
  if(bytes.length>limit)throw new HttpError(413,'File exceeds the upload limit.');
  if(bytes.length<12||!uploadSignature(bytes,type))throw new HttpError(400,'The file contents do not match its type.');
  await requireTransparentScene(bytes);
  const media=await saveSceneSource(store,draft,user.id,master.version,slot,type,bytes,id=>service.media(user.id,id));
  if(!media.cutoutKey)waitUntil(photoCutout(store,media,{start:true,retryFailed:false,sourceBytes:bytes,onStart:()=>rate(req,'video-cutout:'+user.id,12,3600)}).catch(()=>console.warn('Scene preparation needs a status check.')));
  return respond(res,200,{id:media.id});
 }
 if(action==='reserve'){method(req,['POST']);const b=await bodyJson(req);await requireVideoVisibility(req,b.templateId||DEFAULT_VIDEO_ID,b.invitationId,{user});requireVideoRelease(await loadVideoMaster(b.templateId||DEFAULT_VIDEO_ID),process.env);await rate(req,'video-upload:'+user.id,40,3600);if(!types[b.kind])throw new HttpError(400,'Unsupported media type.');const draft=b.invitationId?await draftService({store}).get(user.id,b.invitationId):null;let sceneUpload;
 if(b.kind==='image'){
  if(!draft||draft.template_id!==b.templateId)throw new HttpError(409,'Save your invitation before uploading photos.');
  await videoPaymentService().requirePlan(user.id,draft.id,b.templateId,b.sceneSlot?'diy':draft.payload?.photoPlan==='oneclick'?'oneclick':'diy');
 }
 if(b.sceneSlot){
  if(b.kind!=='image'||!draft||draft.template_id!==b.templateId)throw new HttpError(400,'Open the invitation before uploading a scene.');
  const master=await loadVideoMaster(draft.template_id,isVersionedVideo(draft.template_id)?videoDraftVersion(draft.template_id,draft.payload):undefined);
  if(!uploadScenes(videoDefinition(master.id,master.version)).some(s=>s.slot===b.sceneSlot))throw new HttpError(400,'Choose an editable scene.');
  sceneUpload={templateId:master.id,masterVersion:master.version,slot:b.sceneSlot};
 }
 const id=randomUUID(),key=draft?'persistent/'+user.id+'/'+draft.id+'/'+id+'/original':'uploads/'+user.id+'/'+id;await store.save('media/'+id+'.json',{id,owner:user.id,kind:b.kind,key,status:'pending',...(sceneUpload?{sceneUpload}:{}),...(draft?{invitationId:draft.id,durable:true,expiresAt:null}:{expiresAt:new Date(Date.now()+VIDEO_TTL).toISOString()})},{create:true});return respond(res,201,{id,pathname:store.prefix+key});}
 if(action==='local-upload'){method(req,['POST']);if(!store.local)throw new HttpError(404,'Unknown video action.');const m=await service.media(user.id,q.get('id'));if(m.status!=='pending')throw new HttpError(409,'Upload already completed.');const type=String(req.headers['content-type']||'').split(';')[0];if(!types[m.kind].includes(type))throw new HttpError(400,'Unsupported file type.');const chunks=[];let length=0;for await(const chunk of req){length+=chunk.length;if(length>limits[m.kind])throw new HttpError(413,'File exceeds the upload limit.');chunks.push(chunk);}const bytes=Buffer.concat(chunks);if(bytes.length<12||!uploadSignature(bytes,type))throw new HttpError(400,'The file contents do not match its type.');await store.putBytes(m.key,bytes,type);const current=await store.read('media/'+m.id+'.json');await store.save('media/'+m.id+'.json',{...m,status:'ready',sha256:hash(bytes),contentType:type,bytes:bytes.length},{etag:current.etag});return respond(res,200,{id:m.id});}
 if(action==='complete'){method(req,['POST']);const m=await service.media(user.id,q.get('id'));if(m.status==='ready')return respond(res,200,{id:m.id});const meta=await head(store.prefix+m.key);if(!types[m.kind].includes(meta.contentType)||meta.size>limits[m.kind]||meta.size<12)throw new HttpError(400,'Unsupported file type or size.');const bytes=await store.bytes(m.key);if(!uploadSignature(bytes,meta.contentType))throw new HttpError(400,'The file contents do not match its type.');const current=await store.read('media/'+m.id+'.json');await store.save('media/'+m.id+'.json',{...m,status:'ready',sha256:hash(bytes),contentType:meta.contentType,bytes:bytes.length},{etag:current.etag});return respond(res,200,{id:m.id});}
 if(action==='illustrate-photo')throw new HttpError(410,'Reopen Photos to upload your scene image.');
 if(action==='cutout'){method(req,['GET','POST']);const media=await service.media(user.id,q.get('id'));if(req.method==='GET'&&media.sceneUpload&&q.get('stored')==='1')return respond(res,200,{ready:!!media.cutoutKey,started:!!media.cutoutRequest,failed:media.cutoutRequest?.status==='failed'});if(req.method==='POST'&&(!media.sceneUpload||media.sceneGeneration))throw new HttpError(400,'Open the corresponding scene to continue.');if(media.sceneOption&&req.method==='POST')throw new HttpError(400,'Use the scene illustration option.');if(media.sceneUpload&&req.method==='POST'&&!media.cutoutKey){const draft=await draftService({store}).get(user.id,media.invitationId);await validateSceneUpload(media,draft,id=>service.media(user.id,id));}const result=await photoCutout(store,media,{start:req.method==='POST',retryFailed:q.get('initial')!=='1',onStart:()=>rate(req,'video-cutout:'+user.id,12,3600)});return respond(res,result.ready?200:202,result);}
 if(action==='render'){method(req,['POST']);const b=await bodyJson(req,64000),templateId=b.templateId||DEFAULT_VIDEO_ID;await requireVideoVisibility(req,templateId,b.invitationId,{user});const savedDraft=await draftService({store}).get(user.id,b.invitationId,{optional:true});if(savedDraft&&savedDraft.template_id!==templateId)throw new HttpError(404,'Invitation not found.');const payments=videoPaymentService(),selectedPlan=savedDraft?.payload?.photoPlan;
  const purchase=Object.hasOwn(PHOTO_FEES,selectedPlan)&&PHOTO_FEES[selectedPlan]
   ?await payments.requirePlan(user.id,b.invitationId,templateId,selectedPlan)
   :await payments.requireAccess(user.id,b.invitationId,templateId);
  if((selectedPlan==='original'||purchase.photo_plan==='original')&&Object.keys(b.content?.photos||{}).length)throw new HttpError(402,'This purchase includes the original artwork.');
  if(purchase.photo_plan==='oneclick'&&selectedPlan!=='original'){
   if(!savedDraft)throw new HttpError(409,'Open your saved invitation and approve your scene images.');
   await oneClickService(store,user.id,savedDraft).requireApproved(b.content?.photos);
  }
  if(purchase.photo_plan!==selectedPlan&&PHOTO_FEES[purchase.photo_plan])await payments.requirePlan(user.id,b.invitationId,templateId,purchase.photo_plan);
  await rate(req,'video-render:'+user.id,5,3600);await validatePreparedCharacters(user.id,purchase.id,b.content?.photos,undefined,{templateId,draft:savedDraft});const job=await service.start(user.id,b.content,templateId,purchase.id,isVersionedVideo(templateId)?videoDraftVersion(templateId,savedDraft?.payload):undefined,savedDraft?.payload?.sceneChecks);await db('personalization_drafts?id=eq.'+purchase.id+'&owner_id=eq.'+user.id,{method:'PATCH',body:{last_job_id:job.id}});return respond(res,202,job);}
 if(action==='status'){method(req,['GET']);const job=await service.job(user.id,q.get('id'));waitUntil(stopCompletedRender(store,job));return respond(res,200,publicJob(job));}
 if(action==='delivery-link'){method(req,['GET']);const job=await service.job(user.id,q.get('id'));return respond(res,200,deliveryLink(job));}
 if(action==='download-ticket'){method(req,['GET']);const j=await service.job(user.id,q.get('id'));if(j.status!=='ready')throw new HttpError(409,'Video is not ready.');return respond(res,200,store.local?{url:null}:{...await videoDownloadTicket(store.prefix+j.resultKey),bytes:j.bytes,sha256:j.resultSha256});}
 if(action==='download'||action==='media'){
  method(req,['GET']);let key,type,size;
  if(action==='download'){const j=await service.job(user.id,q.get('id'));if(j.status!=='ready')throw new HttpError(409,'Video is not ready.');key=j.resultKey;type='video/mp4';size=j.bytes;res.setHeader('Content-Disposition','attachment; filename="'+videoDefinition(j.templateId).filename+'"');}
  else{const m=await service.media(user.id,q.get('id'));if(m.status!=='ready')throw new HttpError(404,'Media not ready.');
   const cutout=q.get('cutout')==='1',preview=!cutout&&q.get('preview')==='1'&&m.previewKey;
   key=cutout?m.cutoutKey:preview?m.previewKey:m.key;if(!key)throw new HttpError(404,'Cutout not ready.');
   type=cutout?'image/png':preview?m.previewContentType:m.contentType;
   size=cutout?(store.local?(await store.bytes(key)).length:(await head(store.prefix+key)).size):preview?m.previewBytes:m.bytes;
  }
  let range;try{range=mediaRange(String(req.headers.range||''),size);}catch{res.setHeader('Content-Range','bytes */'+size);throw new HttpError(416,'Invalid byte range.');}res.setHeader('Content-Type',type);res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Accept-Ranges','bytes');
  if(store.local){const b=await store.bytes(key);if(range){res.statusCode=206;res.setHeader('Content-Range',`bytes ${range.start}-${range.end}/${size}`);res.end(b.subarray(range.start,range.end+1));}else res.end(b);return;}
  const blob=await get(store.prefix+key,{access:'private',headers:range?{Range:`bytes=${range.start}-${range.end}`}:undefined});if(!blob||blob.statusCode!==200)throw new HttpError(404,'File unavailable.');if(range){const expected=`bytes ${range.start}-${range.end}/${size}`;if(blob.headers.get('content-range')!==expected){await blob.stream.cancel();throw new HttpError(503,'Download range unavailable.');}res.statusCode=206;res.setHeader('Content-Range',expected);res.setHeader('Content-Length',range.end-range.start+1);}const {Readable}=await import('node:stream'),{pipeline}=await import('node:stream/promises');await pipeline(Readable.fromWeb(blob.stream),res);return;
 }
 throw new HttpError(404,'Unknown video action.');
}catch(e){if(!(e instanceof HttpError))console.error('Video request failed:',String(e.message||e.name).replace(/https?:\/\/\S+/g,'[service URL]').replace(/[A-Za-z0-9_=-]{32,}/g,'[redacted]').slice(0,600));if(!res.headersSent)fail(res,e);else res.destroy();}}
