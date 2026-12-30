import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import sharp from 'sharp';
import {TRACKED_FILMS} from '../shared/tracked-films.mjs';
import {jayaMangalamDefinition} from '../shared/wedding-jaya-mangalam-video.mjs';
import {normalizeVideoContent} from '../shared/video-personalization.mjs';
import {activeVideoContent,nextEditorStepIndex,resumeEditorStepId,videoEditorForm} from '../shared/video-editor-flow.mjs';
import {sceneRoles,uploadScenes,uploadedEveryScene} from '../shared/scene-uploads.mjs';
import {sheetSpec} from '../server/video-scene-sheet.mjs';
import {oneClickScenePrompt} from '../server/video-scene-identities.mjs';
import {characterSheetRef} from '../server/video-role-character-sheets.mjs';
import {sceneGenerationInput} from '../server/video-character-provider.mjs';

for(const {definition,current} of TRACKED_FILMS){
 const slots=uploadScenes(definition);
 if(!slots.length)continue;
 const options={templateId:definition.id,masterVersion:current,complete:true};
 const normalize=photos=>normalizeVideoContent({...definition.example,photos},options);
 test(definition.name+' accepts original, mixed and fully personalised scene choices',()=>{
  const photos={},checks={};
  assert.deepEqual(normalize(photos),definition.example);
  for(const {slot} of slots){
   const p={id:randomUUID(),mode:'cutout',confirmed:true};
   for(const invalid of [{...p,id:'bad-id'},{...p,mode:'prepared'},{...p,mode:'frame'},{...p,confirmed:false}]){
    assert.throws(()=>normalize({[slot]:invalid}),/photo presentation/);
   }
   checks[slot]='studio';
  }
  assert.ok(uploadedEveryScene(definition,photos,checks));
  for(const {slot} of slots){
   const id=randomUUID();
   photos[slot]={id,mode:'cutout',confirmed:true};
   assert.equal(uploadedEveryScene(definition,photos,checks),false);
   checks[slot]=id;
   assert.ok(uploadedEveryScene(definition,photos,checks));
   assert.deepEqual(normalize(photos).photos,photos);
  }
  assert.deepEqual(activeVideoContent(normalize(photos),false),definition.example);
  assert.throws(()=>normalize({unlisted:photos[slots[0].slot]}),/editable photo scene/);
 });
}

test('Jaya offers Photos after the seven scene edits and resumes an existing review',()=>{
 const {form,photoSlots}=jayaMangalamDefinition;
 const {steps}=videoEditorForm(form,photoSlots.length);
 const ids=steps.map(step=>step.id);
 assert.deepEqual(ids.slice(-3),['close','characters','review']);
 const index=ids.indexOf('characters'),offer=steps[index].offerOnNext;
 for(const plan of ['original','diy','oneclick']){
  assert.equal(nextEditorStepIndex(steps,index-1,plan),index);
  assert.equal(nextEditorStepIndex(steps,index,plan),index+1);
  for(const id of ['characters','review'])assert.equal(resumeEditorStepId({formStepId:id},null,ids,plan,offer),id);
 }
});

test('the four Jaya studio portraits supply the same people and poses to DIY and AI with any template ID',async()=>{
 const design={...jayaMangalamDefinition,id:'another-authored-wedding'};
 const roles={cover:['bride','groom'],bride:['bride'],groom:['groom'],close:['bride','groom']};
 const references={bride:{id:randomUUID()},groom:{id:randomUUID()}};
 assert.deepEqual(uploadScenes(design).map(s=>s.slot),Object.keys(roles));
 for(const scene of design.photoSlots){
  const {slot,authoredLayer,direction,wardrobe,reference,faceDetail}=scene;
  assert.deepEqual(sceneRoles(design,{slot}),roles[slot]);
  const spec=sheetSpec(design,scene,{version:1},{references});
  assert.deepEqual(spec.refs,roles[slot].map(role=>({role,id:references[role].id})));
  assert.equal(spec.sample,reference);
  for(const role of roles[slot]){
   const missing={...references};delete missing[role];
   assert.throws(()=>sheetSpec(design,scene,{version:1},{references:missing}),{status:409});
   const sheet=characterSheetRef('owner','draft',{role,...references[role]},design);
   assert.equal(sheet.model,design.sceneGenerationModel);
   assert.ok(sheet.identityPrompt.includes(role));
  }
  const meta=await sharp('public'+reference).metadata();
  assert.ok(meta.hasAlpha);
  assert.deepEqual(authoredLayer.rect,[0,0,meta.width,meta.height]);
  const [x,y,w,h]=faceDetail;
  assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=1&&y+h<=1);
  const oneclick=oneClickScenePrompt(design,slot,spec.refs);
  for(const prompt of [oneclick,spec.prompt]){
   for(const phrase of [design.artDirection,direction,wardrobe,'transparent PNG'])assert.ok(prompt.includes(phrase),phrase);
   if(roles[slot].includes('bride'))assert.match(prompt,/kumkum bindi/);
   assert.doesNotMatch(prompt,/without a bindi/);
  }
  const input=sceneGenerationInput({model:design.sceneGenerationModel,prompt:oneclick},['studio',...roles[slot]],false,meta);
  assert.equal(input.transparent_background,true);
  assert.equal(input.aspect_ratio,slot==='bride'?'2:3':'4:5');
 }
});
