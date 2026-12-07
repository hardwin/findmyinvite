import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import sharp from 'sharp';
import {videoDefinition} from '../shared/video-personalization.mjs';
import {VIDEO_CATALOG} from '../shared/video-catalog.mjs';
import {uploadScenes,sceneRoles,uploadReference} from '../shared/scene-uploads.mjs';
import {oneClickService} from '../server/video-one-click.mjs';
import {ONE_CLICK_REVISION} from '../server/video-scene-identities.mjs';
import {sheetSpec} from '../server/video-scene-sheet.mjs';
import {finishSceneCallback} from '../server/video-photo-cutout.mjs';

test('paid Anbil creates two sheets from uncropped portraits, reuses the correct sheets for nine scenes and rejects studio copies',async()=>{
 const records=new Map(),blobs=new Map(),jobs=new Map(),owner=randomUUID();
 const store={read:async key=>records.has(key)?{value:records.get(key),etag:records.get(key)}:null,
  save:async(key,value,{create,etag}={})=>{if(create?records.has(key):etag&&etag!==records.get(key))throw Error('Conflict');records.set(key,value);},
  putBytes:async(key,bytes)=>{if(blobs.has(key))throw Error('Already exists');blobs.set(key,bytes);},bytes:async key=>blobs.get(key)};
 const definition=videoDefinition('film-anbil-avan-v1',1),draft={id:randomUUID(),payload:{references:{},content:{bride:'Priya',groom:'Arun'}}},master={version:1};
 const expected=await readFile('public'+uploadReference(definition,definition.photoSlots[0].slot));
 for(const role of ['bride','groom']){
  const id=randomUUID();
  records.set('media/'+id+'.json',{owner,invitationId:draft.id,kind:'image',status:'ready',key:id});
  blobs.set(id,await sharp({create:{width:50,height:135,channels:3,background:role==='bride'?'red':'blue'}}).png().toBuffer());
  draft.payload.references[role]={id};
 }
 let output=await sharp(expected).tint('#318375').png().toBuffer();
 const provider={create:async(input,webhook,wait)=>{
  assert.equal(input.quality,'high');assert.equal(input.background,'transparent');assert.equal(input.output_format,'png');assert.equal(wait,false);
  const id=randomUUID();jobs.set(id,{input,hook:new URL(webhook)});return {id};
 },get:async()=>({status:'succeeded',output:'image'}),output:async()=>output,removeBackground:()=>assert.fail('Unexpected paid background removal')};
 const workflow=oneClickService(store,owner,draft,definition,master,provider);
 assert.equal((await workflow.status()).started,false);
 const [batch,duplicate]=await Promise.all([workflow.begin(),workflow.begin()]);
 assert.deepEqual(duplicate,batch);assert.equal(batch.scenes.length,9);
 // An existing order can have a prepared request from before pose guidance was added.
 const oldBatch={...batch,scenes:batch.scenes.map(({revision,faceDetail,...s})=>({...s,prompt:'Earlier prompt'}))};
 const first=oldBatch.scenes[0],existingKey='media/'+first.id+'.json';
 records.set(existingKey,{id:first.id,owner,invitationId:draft.id,kind:'image',status:'ready',key:'old-sheet',sceneGeneration:{prompt:first.prompt},cutoutRequest:{status:'queued',retryAt:0,number:0}});
 const savedReferences=draft.payload.references;
 draft.payload.references={}; // Pin the photos the customer selected when they started the batch.
 await workflow.process(oldBatch);await assert.rejects(workflow.approve(),{status:409});
 assert.equal(jobs.size,2);
 const sheetPixels=new Map();
 for(const [id,{input,hook}] of jobs){
  const sheet=records.get('media/'+hook.searchParams.get('id')+'.json'),role=sheet.characterSheet.role;
  assert.match(input.prompt,/Remove every bindi, tilak/);
  assert.equal(sheet.characterSheet.source,savedReferences[role].id);
  assert.equal(input.input_images.length,role==='bride'?2:1);
  if(role==='bride'){assert.match(input.prompt,/Picture 1 alone supplies her face/);assert.ok(sheet.characterSheet.hairSample.endsWith('.webp'));}
  const source=sharp(Buffer.from(input.input_images[0].split(',')[1],'base64'));
  const {width,height}=await source.metadata();
  assert.deepEqual([width,height],[50,135]);
  const [r,,b]=await source.raw().toBuffer();
  assert.ok(role==='bride'?r>b+200:b>r+200);
  output=await sharp(expected).tint(role==='bride'?'#ee3330':'#2020ef').png().toBuffer();
  await finishSceneCallback(store,sheet.id,hook.searchParams.get('attempt'),id,provider);
  sheetPixels.set(role,blobs.get(records.get('media/'+sheet.id+'.json').cutoutKey));
 }
 const sheetIds=new Set(jobs.keys());
 await workflow.process(oldBatch);
 draft.payload.references=savedReferences;
 assert.equal(jobs.size,11);
 for(const [id,{input,hook}] of jobs){
  if(sheetIds.has(id))continue;
  const item=batch.scenes.find(s=>s.id===hook.searchParams.get('id')),scene=definition.photoSlots.find(s=>s.slot===item.slot);
  const spec=sheetSpec(definition,scene,master,draft.payload);
  assert.match(input.prompt,/face, ears, neck, chest, arms and hands/);
  assert.match(input.prompt,/Keep the clothing exactly as painted in Picture 1/);
  assert.equal(input.input_images.length,1+spec.refs.length+Number(!!spec.faceDetail));
  if(spec.faceDetail){assert.match(input.prompt,/enlarged detail of Picture 1/);assert.equal((await sharp(Buffer.from(input.input_images.at(-1).split(',')[1],'base64')).metadata()).format,'png');}
  assert.deepEqual(Buffer.from(input.input_images[0].split(',')[1],'base64'),await readFile('public'+spec.sample));
  for(const [i,{role}] of spec.refs.entries()){
   assert.ok(input.prompt.includes('Picture '+(i+2)+' supplies the real '+role));
   assert.deepEqual(Buffer.from(input.input_images[1+i].split(',')[1],'base64'),sheetPixels.get(role));
  }
  if(item.slot==='openingCouple')output=await sharp(expected).png().toBuffer();
  await finishSceneCallback(store,item.id,hook.searchParams.get('attempt'),id,provider);
  if(item.slot==='openingCouple'){
   assert.equal((await workflow.status()).scenes[0].reason,'image-quality');
   output=await sharp(expected).tint('#318375').png().toBuffer();
  }
 }
 await workflow.process(batch,first.slot);
 const [retryId,retryJob]=[...jobs.entries()].at(-1);
 await finishSceneCallback(store,first.id,retryJob.hook.searchParams.get('attempt'),retryId,provider);
 await workflow.process(batch);assert.equal(jobs.size,12);
 const ready=await workflow.status();
 for(const scene of ready.scenes){
  const preview=await sharp(Buffer.from(scene.preview.split(',')[1],'base64')).metadata();
  assert.equal(preview.format,'webp');assert.ok(preview.width<=384&&preview.height<=384);
 }
 const known=await workflow.status(undefined,new Set([first.id]));
 assert.equal(known.scenes[0].preview,undefined);assert.ok(known.scenes[1].preview);
 const photos=Object.fromEntries(batch.scenes.map(s=>[s.slot,{id:s.id,mode:'cutout',confirmed:true}]));
 await assert.rejects(workflow.requireApproved(photos),{status:409});assert.ok((await workflow.approve()).approved);
 await workflow.requireApproved(photos);await assert.rejects(workflow.requireApproved({}),{status:409});
});

test('throttled scenes stay queued without spending a generation attempt and existing drafts can recover',async()=>{
 const owner=randomUUID(),draft={id:randomUUID()},definition={id:'temple-v1'},master={version:1};
 const key='persistent/'+owner+'/'+draft.id+'/oneclick.json';
 const scenes=['couple','bride','groom'].map(slot=>({slot,id:randomUUID()}));
 const records=new Map([[key,{scenes,approved:false,createdAt:0}]]);
 const media=s=>'media/'+s.id+'.json';
 for(const s of scenes)records.set(media(s),{id:s.id,owner,kind:'image',status:'ready',key:s.slot,contentType:'image/png',sceneUpload:{},sceneGeneration:{prompt:'Fixture',revision:ONE_CLICK_REVISION}});
 const store={read:async k=>records.has(k)?{value:records.get(k),etag:records.get(k)}:null,
  save:async(k,v,{etag})=>{assert.equal(etag,records.get(k));records.set(k,v);},bytes:async()=>Buffer.from('sheet')};
 let submissions=0;
 const provider={create:async()=>{if(++submissions===1)throw Object.assign(Error('Busy'),{status:429,retryAfterMs:60000});return {id:'prediction-'+submissions};},
  get:async()=>({status:'processing'})};
 const workflow=oneClickService(store,owner,draft,definition,master,provider);
 const batch=records.get(key),[opening,second,last]=scenes;
 const putJob=(scene,job)=>{records.set(media(scene),{...records.get(media(scene)),cutoutRequest:job});};
 putJob(opening,{status:'failed',number:2}); // Older throttled requests did not store their reason.
 assert.equal((await workflow.status()).scenes[0].retryable,true);
 await workflow.process(batch,opening.slot);
 const queued=records.get(media(opening)).cutoutRequest;
 assert.equal(queued.status,'queued');assert.equal(queued.number,2);assert.ok(queued.retryAt>Date.now()+59000);
 await workflow.process(batch);assert.equal(submissions,1);
 assert.deepEqual((await workflow.status()).scenes.map(s=>s.state),['queued','queued','queued']);
 putJob(opening,{...queued,retryAt:0});
 await workflow.process(batch);assert.equal(submissions,4);
 await workflow.process(batch);assert.equal(submissions,4);
 await assert.rejects(workflow.keepOriginal(opening.slot),{status:409});
 putJob(opening,{status:'failed',number:3,id:'prediction-2',reason:'generation'});
 records.set(media(second),{...records.get(media(second)),cutoutKey:'finished'});
 putJob(last,{status:'failed',number:2,id:'prediction-4',reason:'image-quality'});
 assert.deepEqual((await workflow.status()).scenes.map(s=>[s.state,s.retryable]),[['failed',false],['ready',false],['failed',false]]);
 await workflow.keepOriginal(opening.slot);await assert.rejects(workflow.approve(),{status:409});
 await workflow.keepOriginal(last.slot);assert.ok((await workflow.approve()).approved);
 const photos={[second.slot]:{id:second.id,mode:'cutout'}};
 await workflow.requireApproved(photos);
 await assert.rejects(workflow.requireApproved({...photos,[last.slot]:{id:last.id,mode:'cutout'}}),{status:409});
 assert.equal(submissions,4);
});


test('every editable template uses the same isolated role sheets, scene-specific directions and compact review previews',async()=>{
 const definitions=[...VIDEO_CATALOG,videoDefinition('temple-v1'),videoDefinition('kerala-christian-v1')];
 assert.equal(uploadScenes(videoDefinition('film-oonjal-v1',3)).length,0);
 for(const definition of definitions){
  const slots=uploadScenes(definition);
  if(!slots.length||definition.id==='film-anbil-avan-v1')continue; // Covered with retry and copy rejection above.
  const roles=[...new Set(slots.flatMap(slot=>sceneRoles(definition,slot)))];
  const owner=randomUUID(),draft={id:randomUUID(),payload:{references:{}}};
  const records=new Map(),blobs=new Map(),jobs=[];
  const store={
   read:async k=>records.has(k)?{value:records.get(k),etag:records.get(k)}:null,
   save:async(k,v,{create,etag}={})=>{if(create)assert.ok(!records.has(k));if(etag)assert.equal(etag,records.get(k));records.set(k,v);},
   bytes:async k=>blobs.get(k),putBytes:async(k,b)=>blobs.set(k,b)
  };
  const master=definition.photoSlots?{version:1}:JSON.parse(await readFile('public/assets/video-masters/'+definition.id+'/manifest.json','utf8'));
  for(const [i,role] of roles.entries()){
   const id=randomUUID();draft.payload.references[role]={id};
   records.set('media/'+id+'.json',{owner,invitationId:draft.id,kind:'image',status:'ready',key:id});
   blobs.set(id,await sharp({create:{width:30,height:90,channels:3,background:i?'blue':'red'}}).png().toBuffer());
  }
  let output;
  const provider={
   create:async(input,url)=>{const job={id:randomUUID(),input,hook:new URL(url).searchParams};jobs.push(job);return job;},
   get:async()=>({status:'succeeded',output:'result'}),output:async()=>output
  };
  const workflow=oneClickService(store,owner,draft,definition,master,provider),batch=await workflow.begin();
  await workflow.process(batch);
  assert.equal(jobs.length,roles.length,definition.id);
  const sheetBytes=new Map();
  for(const [i,job] of [...jobs].entries()){
   const media=records.get('media/'+job.hook.get('id')+'.json'),role=media.characterSheet.role;
   assert.equal(media.characterSheet.source,draft.payload.references[role].id);
   assert.equal(job.input.input_images.length,role==='bride'?2:1);
   const photo=await sharp(Buffer.from(job.input.input_images[0].split(',')[1],'base64')).metadata();
   assert.deepEqual([photo.width,photo.height],[30,90]);
   output=await sharp({create:{width:64,height:64,channels:4,background:'transparent'}}).composite([{input:await sharp({create:{width:32,height:32,channels:3,background:i?'blue':'red'}}).png().toBuffer()}]).png().toBuffer();
   await finishSceneCallback(store,media.id,job.hook.get('attempt'),job.id,provider);
   sheetBytes.set(role,output);
  }
  await workflow.process(batch);
  assert.equal(jobs.length,roles.length+slots.length,definition.id);
  for(const job of jobs.slice(roles.length)){
   const scene=batch.scenes.find(s=>s.id===job.hook.get('id')),slot=slots.find(s=>s.slot===scene.slot);
   const sample=await readFile('public'+scene.sample),inputs=job.input.input_images.map(url=>Buffer.from(url.split(',')[1],'base64'));
   if(scene.faceDetail){assert.match(job.input.prompt,/enlarged detail of Picture 1/);assert.equal((await sharp(inputs.pop()).metadata()).format,'png');}
   const roles=sceneRoles(definition,slot);
   for(const prompt of [scene.prompt,job.input.prompt]){
    assert.equal(prompt.includes("bride's entire hairstyle"),roles.includes('bride'));
    assert.equal(prompt.includes("groom's haircut"),roles.includes('groom'));
    assert.match(prompt,/pupils.*gaze target/);assert.match(prompt,/Never transfer a bindi/);
   }
   assert.deepEqual(inputs,[sample,...sceneRoles(definition,slot).map(r=>sheetBytes.get(r))],definition.id+'/'+slot.slot);
   if(slot.direction)assert.ok(job.input.prompt.includes(slot.direction));
   if(slot.slot==='child')assert.ok(job.input.prompt.includes("real child's identity"));
   // Exercise the same callback used in production, including transparent output for photographic baby samples.
   const image=await sharp(sample).ensureAlpha().modulate({brightness:.7}).png().toBuffer();
   output=slot.alignment==='reference'?image:await sharp(image).extend({top:80,bottom:80,left:80,right:80,background:'transparent'}).png().toBuffer();
   await finishSceneCallback(store,scene.id,job.hook.get('attempt'),job.id,provider);
  }
  const result=await workflow.status();
  assert.ok(result.scenes.every(s=>s.state==='ready'&&s.preview.startsWith('data:image/webp;base64,')),definition.id);
  await workflow.process(batch);
  assert.equal(jobs.length,roles.length+slots.length,definition.id);
 }
});
