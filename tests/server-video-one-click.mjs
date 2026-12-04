import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import sharp from 'sharp';
import {videoDefinition} from '../shared/video-personalization.mjs';
import {sceneUploadPrompt,uploadReference} from '../shared/scene-uploads.mjs';
import {oneClickService} from '../server/video-one-click.mjs';
import {sceneSheet,sheetSpec} from '../server/video-scene-sheet.mjs';
import {finishSceneCallback} from '../server/video-photo-cutout.mjs';

test('one approved nine-scene set uses identical DIY and Flare inputs, one prediction per scene and no background service',async()=>{
 const records=new Map(),blobs=new Map(),jobs=new Map(),owner=randomUUID();
 const store={read:async key=>records.has(key)?{value:records.get(key),etag:records.get(key)}:null,
  save:async(key,value,{create,etag}={})=>{if(create?records.has(key):etag&&etag!==records.get(key))throw Error('Conflict');records.set(key,value);},
  putBytes:async(key,bytes)=>{if(blobs.has(key))throw Error('Already exists');blobs.set(key,bytes);},bytes:async key=>blobs.get(key)};
 const definition=videoDefinition('film-anbil-avan-v1',1),draft={id:randomUUID(),payload:{references:{},content:{bride:'Priya',groom:'Arun'}}},master={version:1};
 const expected=await readFile('public'+uploadReference(definition,definition.photoSlots[0].slot));
 for(const role of ['bride','groom']){
  const id=randomUUID();
  records.set('media/'+id+'.json',{owner,invitationId:draft.id,kind:'image',status:'ready',key:id});
  blobs.set(id,await sharp({create:{width:50,height:70,channels:3,background:role==='bride'?'red':'blue'}}).png().toBuffer());
  draft.payload.references[role]={id};
 }
 const provider={create:async(input,webhook,wait)=>{
  assert.equal(input.quality,'low');assert.equal(input.background,'transparent');assert.equal(input.output_format,'png');assert.equal(wait,false);
  const id=randomUUID();jobs.set(id,{input,hook:new URL(webhook)});return {id};
 },get:async()=>({status:'succeeded',output:'image'}),output:async()=>expected,removeBackground:()=>assert.fail('Unexpected paid background removal')};
 const workflow=oneClickService(store,owner,draft,definition,master,provider);
 assert.equal((await workflow.status()).started,false);
 const [batch,duplicate]=await Promise.all([workflow.begin(),workflow.begin()]);
 assert.deepEqual(duplicate,batch);assert.equal(batch.scenes.length,9);
 await workflow.process(batch);await assert.rejects(workflow.approve(),{status:409});
 assert.equal(jobs.size,9);
 for(const [id,{input,hook}] of jobs){
  const item=batch.scenes.find(s=>s.id===hook.searchParams.get('id')),scene=definition.photoSlots.find(s=>s.slot===item.slot);
  const spec=sheetSpec(definition,scene,master,draft.payload);
  assert.equal(input.prompt,sceneUploadPrompt(definition,scene,true,draft.payload.content));
  assert.ok(input.prompt.includes(definition.characterProfile.poses.find(p=>p.slot===scene.slot).direction));
  assert.equal(input.prompt,spec.prompt);
  assert.deepEqual(Buffer.from(input.input_images[0].split(',')[1],'base64'),await sceneSheet(store,owner,draft.id,spec));
  await finishSceneCallback(store,item.id,hook.searchParams.get('attempt'),id,provider);
 }
 await workflow.process(batch);assert.equal(jobs.size,9);
 const photos=Object.fromEntries(batch.scenes.map(s=>[s.slot,{id:s.id,mode:'cutout',confirmed:true}]));
 await assert.rejects(workflow.requireApproved(photos),{status:409});assert.ok((await workflow.approve()).approved);
 await workflow.requireApproved(photos);await assert.rejects(workflow.requireApproved({}),{status:409});
});
