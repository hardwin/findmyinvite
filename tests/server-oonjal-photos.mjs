import test from 'node:test';
import assert from 'node:assert/strict';
import {videoDefinition} from '../shared/video-personalization.mjs';
import {photoFee,videoQuote} from '../shared/video-pricing.mjs';
import {sceneUploadPrompt,uploadScenes,sceneRoles,uploadReference} from '../shared/scene-uploads.mjs';
import {oneClickScenePrompt} from '../server/video-scene-identities.mjs';
import {sceneReferencePath} from '../shared/scene-photo-art.mjs';
import {invitationSceneFrame,maaplaCompositorContent,MAAPLA_ART_DIRECTION,MAAPLA_PHOTO_SLOTS,MAAPLA_ID} from '../shared/oonjal-photo.mjs';
import {videoEditorForm,nextEditorStepIndex,resumeEditorStepId} from '../shared/video-editor-flow.mjs';
import {videoRequiresLocalPreview} from '../shared/video-preview-requirement.mjs';
import {access} from 'node:fs/promises';

const definition=videoDefinition(MAAPLA_ID,3);
const master={id:MAAPLA_ID,version:3,assetRevision:2,sceneFrame:'/assets/video-scenes/oonjal-v3/frame-r2.html'};

test('Maapla reuses Anbil scene-upload prompts, ChatGPT ₹69, AI ₹129, and keeps original film as the default',async()=>{
 assert.deepEqual(uploadScenes(definition).map(s=>s.slot),['bride','groom','swing']);
 assert.deepEqual(definition.photoSlots.map(s=>s.slot),[...MAAPLA_PHOTO_SLOTS.map(s=>s.slot)]);
 assert.equal(definition.artDirection,MAAPLA_ART_DIRECTION);
 assert.equal(photoFee(MAAPLA_ID,'original'),0);
 assert.equal(photoFee(MAAPLA_ID,'diy'),6900);
 assert.equal(photoFee(MAAPLA_ID,'oneclick'),12900);
 assert.equal(photoFee('film-anbil-avan-v1','diy'),9900);
 assert.equal(photoFee('film-anbil-avan-v1','oneclick'),29900);
 assert.equal(videoQuote(MAAPLA_ID).totalPaise,35282);
 assert.equal(videoQuote(MAAPLA_ID,Date.now(),'diy').totalPaise,43424);
 assert.equal(videoQuote(MAAPLA_ID,Date.now(),'oneclick').totalPaise,50504);
 const form=videoEditorForm(definition.form,uploadScenes(definition).length);
 assert.deepEqual(form.steps.map(s=>s.id),['bride','groom','closing','characters','review']);
 assert.equal(nextEditorStepIndex(form.steps,2,'original'),4);
 assert.equal(nextEditorStepIndex(form.steps,2,'diy'),3);
 assert.equal(resumeEditorStepId({formStepId:'characters'},null,form.steps.map(s=>s.id),'original'),'review');
 assert.equal(videoRequiresLocalPreview(master),false);
 assert.equal(videoRequiresLocalPreview(master,{bride:{id:'x'}}),true);
 assert.equal(invitationSceneFrame(master,{}),master.sceneFrame);
 assert.equal(invitationSceneFrame(master,{bride:{url:'blob:1'}}),'/assets/video-scenes/v1/frame.html');
 const layered=maaplaCompositorContent(master,{brideEn:'Mozhi',groomEn:'Arjun',weddingDate:'2027-09-22'},{bride:{url:'blob:1'}});
 assert.equal(layered.intro1,'MAPLA VEETLA OKAY!');
 assert.equal(layered.brideEn,'Mozhi');
 assert.equal(maaplaCompositorContent(master,{brideEn:'Mozhi'},{}).intro1,undefined);
 for(const scene of uploadScenes(definition)){
  assert.ok(sceneReferencePath(definition,scene.slot));
  await access(new URL('../public'+uploadReference(definition,scene.slot),import.meta.url));
  const diy=sceneUploadPrompt(definition,scene,true,{bride:'Priya',groom:'Arun'});
  const paid=oneClickScenePrompt(definition,scene.slot,sceneRoles(definition,scene).map(role=>({role})));
  for(const prompt of [diy,paid]){
   assert.match(prompt,new RegExp(scene.label));
   assert.match(prompt,/Maapla Veetla Double okay/);
   assert.ok(prompt.includes(MAAPLA_ART_DIRECTION));
   assert.ok(prompt.includes(scene.wardrobe));
   assert.ok(prompt.includes(scene.direction.split('.')[0]));
  }
  assert.match(diy,/Create one illustration/);
  assert.match(diy,/transparent PNG/);
  assert.match(paid,/Picture 1 is the studio guide/);
 }
});
