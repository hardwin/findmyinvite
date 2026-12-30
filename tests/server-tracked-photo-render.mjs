import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {TRACKED_FILMS} from '../shared/tracked-films.mjs';
import {SCENE_UPLOAD_WORKFLOW} from '../shared/scene-uploads.mjs';
import {validatePreparedCharacters} from '../server/video-character-access.mjs';
import {oneClickService} from '../server/video-one-click.mjs';
import {loadVideoMaster,videoService} from '../server/video-personalise.mjs';
import {hash} from '../server/video-personalise-store.mjs';
import {trackedFilmOverlayAssets,TRACKED_FILM_OVERLAY_CODE} from '../server/tracked-film-worker-overlay.mjs';
import {trackedPhotoUrls} from '../scripts/render-tracked-video.mjs';
import {serve} from '../scripts/render-personalized-video.mjs';

function fixture({definition,current}){
 const {id:templateId,photoSlots}=definition,slot=photoSlots[0].slot;
 const owner=randomUUID(),invitationId=randomUUID(),id=randomUUID();
 const records=new Map(),jobs=[];
 const store={
  read:async key=>records.has(key)?{value:records.get(key)}:null,
  save:async(key,value)=>records.set(key,value)
 };
 const photos={[slot]:{id,mode:'cutout',confirmed:true}};
 const checks=Object.fromEntries(photoSlots.map(s=>[s.slot,s.slot===slot?id:'studio']));
 const draft={id:invitationId,template_id:templateId,payload:{
  masterVersion:current,content:{...definition.example,photos},personalPhotosEnabled:true,
  photoPlan:'diy',photoWorkflow:SCENE_UPLOAD_WORKFLOW,sceneChecks:checks
 }};
 const media={id,owner,invitationId,kind:'image',status:'ready',cutoutKey:'private/'+id+'.png',
  cutoutSha256:hash('verified portrait'),sceneUpload:{templateId,slot,masterVersion:current}};
 records.set('media/'+id+'.json',media);
 const service=videoService({store,env:{VIDEO_PERSONALISE_ENABLED:'1'},launch:async j=>jobs.push(j),
  libraryMusic:async id=>({kind:'audio',id,library:true,sha256:hash(id)})});
 const validate=()=>validatePreparedCharacters(owner,invitationId,photos,undefined,{templateId,draft});
 const start=()=>service.start(owner,draft.payload.content,templateId,invitationId,current,checks);
 return {validate,start,owner,invitationId,slot,photos,checks,media,store,jobs,draft};
}

const editable=TRACKED_FILMS.filter(f=>f.definition.photoSlots?.some(s=>s.authoredLayer));
for(const film of editable){
 const {id,photoSlots}=film.definition;
 test(id+' validates every saved choice before handing a partial edit to the worker',async()=>{
  const f=fixture(film);
  await f.validate();
  const result=await f.start(),job=f.jobs[0];
  assert.equal(result.status,'queued');
  assert.ok(!JSON.stringify(result).includes(f.media.cutoutKey));
  assert.deepEqual(job.content.photos,f.photos);
  assert.deepEqual(job.media.filter(m=>m.kind==='image'),[{...f.media,slot:f.slot,mode:'cutout'}]);
  for(const patch of [
   {photoWorkflow:undefined},{personalPhotosEnabled:false},{sceneChecks:{}},
   {pending:{[f.slot]:{id:randomUUID()}}},{content:{photos:{}}},
  ]){
   const bad=fixture(film);
   Object.assign(bad.draft.payload,patch);
   await assert.rejects(bad.validate(),{status:409});
  }
  await validatePreparedCharacters(f.owner,f.invitationId,{},undefined,{templateId:id,draft:{payload:{masterVersion:film.current}}});
 });

 test(id+' requires the approved one-click batch including any approved studio fallback',async()=>{
  const f=fixture(film);
  const scenes=photoSlots.map(({slot})=>({slot,id:f.photos[slot]?.id||randomUUID(),original:slot!==f.slot}));
  const batch={scenes,version:film.current,approved:false};
  await f.store.save('persistent/'+f.owner+'/'+f.invitationId+'/oneclick.json',batch);
  const batchService=oneClickService(f.store,f.owner,f.draft);
  await assert.rejects(batchService.requireApproved(f.photos),{status:409});
  batch.approved=true;
  await batchService.requireApproved(f.photos);
  await assert.rejects(batchService.requireApproved({[f.slot]:{...f.photos[f.slot],id:randomUUID()}}),{status:409});
 });

 test(id+' refuses missing, unreviewed or misbound scene images before starting any worker',async()=>{
  for(const change of [
   f=>delete f.checks[f.slot], f=>delete f.media.cutoutKey, f=>delete f.media.cutoutSha256,
   f=>f.media.owner=randomUUID(), f=>f.media.invitationId=randomUUID(),
   f=>delete f.media.sceneUpload, f=>f.media.sceneUpload.masterVersion++,
   f=>f.media.sceneUpload.slot='wrong-scene', f=>f.media.sceneUpload.templateId='another-film',
   f=>f.photos[f.slot].confirmed=false
  ]){
   const f=fixture(film);change(f);
   await assert.rejects(f.start(),error=>[400,404,409].includes(error.status));
   assert.equal(f.jobs.length,0);
  }
 });

 test(id+' stages only public portrait assets and serves private cutouts over loopback',async t=>{
  const master=await loadVideoMaster(id,film.current);
  const plain=trackedFilmOverlayAssets(master,{personal:false}),personal=trackedFilmOverlayAssets(master,{personal:true});
  for(const path of [master.assets.personal.path,master.assets.portraits.path,...photoSlots.map(s=>s.reference)]){
   assert.ok(personal.some(a=>a.path===path&&a.sandbox==='public'+path),path);
   assert.ok(!plain.some(a=>a.path===path),path);
  }
  for(const script of ['video-personalise-worker','render-personalized-video','render-tracked-video'])
   assert.ok(TRACKED_FILM_OVERLAY_CODE.some(f=>f.sandbox==='scripts/'+script+'.mjs'));
  const {slot,photos,media}=fixture(film);
  const file=resolve('public'+photoSlots[0].reference);
  const inputs={[slot]:{file,mode:'cutout',id:media.id}};
  const {server,origin}=await serve('.',inputs);
  t.after(()=>{server.closeAllConnections();server.close();});
  const urls=trackedPhotoUrls(master,{photos},inputs,origin);
  assert.deepEqual(urls,{[slot]:{mode:'cutout',url:origin+'/_media/'+slot}});
  const response=await fetch(urls[slot].url);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.equal(hash(Buffer.from(await response.arrayBuffer())),hash(await readFile(file)));
  assert.throws(()=>trackedPhotoUrls(master,{photos},{},origin));
  assert.throws(()=>trackedPhotoUrls(master,{photos:{}},inputs,origin));
  inputs[slot].id=randomUUID();
  assert.throws(()=>trackedPhotoUrls(master,{photos},inputs,origin));
 });
}
