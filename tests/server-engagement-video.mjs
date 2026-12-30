import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {loadVideoMaster,requireVideoRelease,videoConfig} from '../server/video-personalise.mjs';
import {prepareSceneMaster} from '../server/video-scene-details.mjs';
import {nextEditorStepIndex,resumeEditorStepId,videoEditorForm} from '../shared/video-editor-flow.mjs';
import {assertMaster,normalizeVideoContent,videoDefinition} from '../shared/video-personalization.mjs';

const id='film-engagement-v1',design=videoDefinition(id);
const env={VIDEO_PERSONALISE_ENABLED:'1',VERCEL:'1',BLOB_READ_WRITE_TOKEN:'test',VIDEO_SCENE_SNAPSHOT_ID:'legacy'};
test('Engagement uses its verified authored worker and original frame geometry',async()=>{
 const master=await loadVideoMaster(id);
 const {path,sha256}=master.assets.sceneBundle;
 assert.equal(createHash('sha256').update(await readFile('public'+path)).digest('hex'),sha256);
 assert.deepEqual(master.output,{width:1080,height:1920,fps:30,frames:890,duration:890/30});
 assert.equal(master.sceneFrame,'/assets/video-scenes/engagement-v1/frame.html');
 assert.throws(()=>requireVideoRelease(master,env),{status:503});
 requireVideoRelease(master,{...env,VIDEO_ENGAGEMENT_PHOTOS_SNAPSHOT_ID:'authored'});
 for(const patch of [{sceneFrame:'/assets/unrelated.html'},{output:{...master.output,width:720}},{release:{...master.release,cloudVerified:false}}]){
  assert.throws(()=>assertMaster({...master,...patch},{released:true}));
 }
 const prepared=await prepareSceneMaster(master,design.example);
 assert.deepEqual(prepared.output,master.output);
 assert.deepEqual(prepared.scenes.map(s=>s.id),['opening','bride','groom','ceremony','venue','closing']);
 await assert.rejects(prepareSceneMaster(master,design.defaults),{code:'TEXT_FIT'});
});

test('Engagement offers the optional photo step and keeps saved music, names and approved cutouts',async()=>{
 const {steps}=videoEditorForm(design.form,design.photoSlots.length);
 const ids=steps.map(s=>s.id);
 assert.deepEqual(ids,['bride','groom','ceremony','venue','characters','music','review']);
 assert.equal(nextEditorStepIndex(steps,3,'original'),4);
 assert.equal(resumeEditorStepId({formStepId:'characters'},null,ids,'original',steps[4].offerOnNext),'characters');
 assert.equal(nextEditorStepIndex(steps,4,'original'),5);
 const trackId=randomUUID();
 const config=await videoConfig({...env,VIDEO_ENGAGEMENT_PHOTOS_SNAPSHOT_ID:'authored'},id,{tracks:[{id:trackId}],assignments:[{id,trackId}]});
 assert.equal(config.ready,true);
 assert.deepEqual(config.defaults.music,{mode:'library',id:trackId});
 const original={...config.example,bride:'Isha',groom:'Rahul',music:config.defaults.music};
 const options={templateId:id,complete:true};
 assert.deepEqual(normalizeVideoContent(original,options),original);
 for(const {slot} of config.photoSlots){
  const content={...original,photos:{[slot]:{id:randomUUID(),mode:'cutout',confirmed:true}}};
  assert.deepEqual(normalizeVideoContent(content,options),content);
  content.photos[slot].mode='frame';
  assert.throws(()=>normalizeVideoContent(content,options),/photo presentation/);
 }
});
