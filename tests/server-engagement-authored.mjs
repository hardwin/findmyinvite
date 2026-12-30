import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {videoDefinition} from '../shared/video-personalization.mjs';
import {sceneUploadPrompt,uploadReference,sceneRoles} from '../shared/scene-uploads.mjs';
import {sceneGenerationInput,replicateProvider} from '../server/video-character-provider.mjs';
import {characterSheetRef} from '../server/video-role-character-sheets.mjs';
import {oneClickScenePrompt} from '../server/video-scene-identities.mjs';

const design=videoDefinition('film-engagement-v1',1);

test('authored portrait briefs follow the declared roles, with the same identity keys after a deployment',async()=>{
 const owner=randomUUID(),invitation=randomUUID();
 for(const role of ['bride','groom']){
  const ref={id:randomUUID(),role};
  const sheet=characterSheetRef(owner,invitation,ref,design);
  assert.equal(sheet.id,characterSheetRef(owner,invitation,ref).id);
  assert.equal(sheet.identityPrompt,design.identityPrompts[role]);
  assert.equal(sheet.model,'google/nano-banana-3');
  assert.match(sheet.identityPrompt,/no teeth/i);
  assert.equal(sceneGenerationInput(sheet,['photo'],true).aspect_ratio,'3:2');
 }
 // A new design with equivalent metadata must work without an ID switch.
 const duplicate={...design,id:'unlisted-authored-scene-test'};
 for(const scene of duplicate.photoSlots){
  const {slot,authoredLayer,people,prompts}=scene;
  assert.equal(uploadReference(duplicate,slot),scene.reference);
  assert.deepEqual(sceneRoles(duplicate,{slot}),people);
  assert.equal(sceneUploadPrompt(duplicate,{slot},true),prompts.diy);
  assert.equal(oneClickScenePrompt(duplicate,slot,people.map(role=>({role}))),prompts.oneclick);
  if(people.includes('bride'))for(const prompt of Object.values(prompts)){
   assert.match(prompt,/kumkum bindi/);
   assert.doesNotMatch(prompt,/without a bindi/);
  }
  const meta=await sharp('public'+scene.reference).metadata();
  const [,,w,h]=authoredLayer.rect;
  assert.ok(meta.hasAlpha&&Math.abs(w/h-meta.width/meta.height)<.002,slot);
  const inputs=['sample',...people];
  const payload=sceneGenerationInput({model:duplicate.sceneGenerationModel,prompt:prompts.oneclick},inputs,false,meta);
  assert.deepEqual(payload,{image_input:inputs,transparent_background:true,output_format:'png',
   aspect_ratio:people.length===1?'1:1':'2:3',prompt:prompts.oneclick});
 }
});

test('the original request shape is unchanged and arbitrary model routes are rejected without submitting',()=>{
 assert.deepEqual(sceneGenerationInput({prompt:'pose'},['photo'],false),{
  prompt:'pose',input_images:['photo'],background:'transparent',output_format:'png',quality:'low',
  complexity:'low',number_of_images:1,aspect_ratio:'auto'
 });
 assert.throws(()=>replicateProvider({}).create({},null,false,'unconfigured/example'),{status:422});
});
