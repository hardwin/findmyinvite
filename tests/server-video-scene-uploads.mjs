import assert from 'node:assert/strict';
import {posix} from 'node:path';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import sharp from 'sharp';
import {randomUUID} from 'node:crypto';
import {videoDefinition} from '../shared/video-personalization.mjs';
import {oneClickScenePrompt} from '../server/video-scene-identities.mjs';
import {sheetSpec} from '../server/video-scene-sheet.mjs';
import {sceneUploadPrompt,uploadedEveryScene,uploadScenes} from '../shared/scene-uploads.mjs';
import {photoCutout} from '../server/video-photo-cutout.mjs';
import {validateSceneUpload,saveSceneSource} from '../server/video-scene-upload.mjs';
import {validatePreparedCharacters} from '../server/video-character-access.mjs';
const definition=videoDefinition('film-anbil-avan-v1',1);

test('the style sample sets the face direction and accessories for solo and group scene prompts',()=>{
 for(const template of [definition,videoDefinition('temple-v1'),videoDefinition('film-were-next-v1',1)]){
  for(const scene of uploadScenes(template)){
   const prompt=sceneUploadPrompt(template,scene,true);
   assert.match(prompt,/face direction in the Style sample: the same head turn, tilt, chin angle, expression and direction of gaze/);
   assert.match(prompt,/Style sample alone for every garment and accessory/);
   assert.match(prompt,/earrings, glasses and flowers or ornaments in the hair/);
   assert.match(prompt,/absent from the sample, leave it out/);
   assert.match(prompt,/underside of the chin to the collar or collarbones relative to that person’s head height/);
   assert.match(prompt,/Negative prompt.*elongated or stretched neck.*lowered shoulders/);
   assert.match(prompt,/Avoid reversed head tilts, a changed eye line or gaze target/);
   const identity=prompt.split('\n\n').find(part=>part.startsWith('Use the labeled'));
   assert.match(identity,/only for facial features, skin tone, natural build and proportions/);
   assert.doesNotMatch(identity,/gaze|expression|head turn|earrings|flowers/);
  }
 }
 const forSlot=slot=>sceneUploadPrompt(definition,definition.photoSlots.find(scene=>scene.slot===slot),true);
 assert.match(forSlot('openingCouple'),/pupil on screen right sits higher.*Both eyes look out toward the viewer/);
 assert.match(forSlot('openingCouple'),/original neck lengths and shoulder overlap/);
 for(const pose of definition.characterProfile.poses.filter(p=>p.people.length===2)){
  const [x,y,w,h]=pose.faceDetail;
  assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=1&&y+h<=1,pose.slot);
 }
 assert.match(forSlot('heartCouple'),/turned toward each other.*Their eyes meet/);
 assert.match(forSlot('closingCouple'),/Both smile at the viewer/);
 assert.match(forSlot('umbrellaBride'),/facing the viewer beneath the open yellow umbrella/);
});

test('the role shown in the prompt, review and saved selection belongs to this scene',async()=>{
 const scene=definition.photoSlots.find(s=>s.slot==='umbrellaBride'),names={bride:'Priya',groom:'Arun'};
 const prompt=sceneUploadPrompt(definition,scene,true,names);
 assert.match(prompt,/bride \(Priya\)/);assert.match(prompt,/labeled bride reference/);assert.match(prompt,/Style sample/);assert.doesNotMatch(prompt,/Arun/);
 const photos=Object.fromEntries(definition.photoSlots.map(s=>[s.slot,{id:randomUUID(),mode:'cutout',confirmed:true}]));
 const checks=Object.fromEntries(Object.entries(photos).map(([k,p])=>[k,p.id]));
 const payload={content:{photos},personalPhotosEnabled:true,sceneChecks:checks,photoWorkflow:'scene-uploads',masterVersion:1};
 const args={templateId:definition.id,draft:{payload}};
 assert.equal(uploadedEveryScene(definition,photos,checks),true);
 await validatePreparedCharacters('owner','draft',photos,undefined,args);
 checks.umbrellaBride=photos.groomPortrait.id;
 await assert.rejects(validatePreparedCharacters('owner','draft',photos,undefined,args),/confirm each scene/);
 const media={invitationId:'draft',sha256:'duplicate',sceneUpload:{slot:'umbrellaBride',templateId:definition.id,masterVersion:1}};
 await assert.rejects(validateSceneUpload(media,{id:'draft',template_id:definition.id,payload:{content:{photos:{groomPortrait:photos.groomPortrait}}}},async()=>({sha256:'duplicate'})),/Groom portrait/);
});

test('transparent DIY images retain their pixels and opaque uploads never incur a background request',async()=>{
 const base=await sharp({create:{width:160,height:200,channels:3,background:'#cc3322'}}).png().toBuffer();
 const shape=await sharp({create:{width:90,height:150,channels:3,background:'blue'}}).png().toBuffer();
 const matte=await sharp({create:{width:160,height:200,channels:4,background:'#0000'}}).composite([{input:shape,left:35,top:25}]).png().toBuffer();
 for(const transparent of [false,true]){
  const media={id:randomUUID(),owner:'owner',invitationId:'draft',key:'source',kind:'image',status:'ready',contentType:'image/png',sceneUpload:{templateId:definition.id,masterVersion:1,slot:'umbrellaBride'}};
  let record=media,maskCalls=0;
  const blobs=new Map([['source',transparent?matte:base]]);
  const store={read:async()=>({value:record,etag:record}),save:async(k,v,{etag})=>{if(etag!==record)throw Error('Conflict');record=v;},bytes:async k=>blobs.get(k),putBytes:async(k,v)=>blobs.set(k,v)};
  const provider={create:async()=>{maskCalls++;},removeBackground:async()=>{maskCalls++;}};
  assert.equal((await photoCutout(store,media,{provider})).started,false);
  if(!transparent){
   await assert.rejects(photoCutout(store,media,{start:true,provider}),/transparent PNG/);
   assert.equal(maskCalls,0);assert.equal(record.cutoutKey,undefined);continue;
  }
  assert.deepEqual(await photoCutout(store,media,{start:true,provider}),{ready:true});assert.equal(maskCalls,0);
  const img=sharp(blobs.get(record.cutoutKey)),info=await img.metadata();assert.equal(info.width,1122);assert.equal(info.height,1402);
  const raw=await img.raw().toBuffer(),pos=raw.findIndex((v,i)=>i%4===3&&v===255)-3;
  assert.ok(pos>=0);assert.deepEqual(Array.from(raw.subarray(pos,pos+3)),[0,0,255]);
 }
});

test('a retried upload reuses its durable source and rejects a matching pending image in a different role',async()=>{
 const bytes=await sharp({create:{width:50,height:70,channels:3,background:'red'}}).png().toBuffer();
 const draft={id:randomUUID(),template_id:definition.id,payload:{pending:{}}},owner=randomUUID();
 const records=new Map(),blobs=new Map();
 const store={read:async key=>records.has(key)?{value:records.get(key)}:null,save:async(key,v)=>{assert.ok(!records.has(key));records.set(key,v);},putBytes:async(key,value)=>blobs.set(key,value)};
 const save=slot=>saveSceneSource(store,draft,owner,1,slot,'image/png',bytes,id=>records.get('media/'+id+'.json'));
 const first=await save('groomPortrait');
 records.set('media/'+first.id+'.json',{...first,cutoutRequest:{status:'processing',id:'existing'}});
 assert.equal((await save('groomPortrait')).cutoutRequest.id,'existing');
 assert.equal(blobs.size,1);assert.equal(first.durable,true);
 draft.payload.pending.groomPortrait={id:first.id};
 await assert.rejects(save('umbrellaBride'),/Groom portrait/);
 assert.equal(records.size,1);
});


test('a new template supplies its own brief and artwork to DIY and paid generation through data alone',async()=>{
 const scene={slot:'arrival',label:'Arrival',people:['groom','bride'],reference:'/assets/video-scenes/new-film/assets/ref-arrival.webp',
  direction:'Groom on screen right in profile.',wardrobe:'Bride in a cobalt jacket with silver buttons.'};
 const design={id:'previously-unseen-design',name:'Evening arrival',artDirection:'Render in textured gouache.',photoSlots:[scene]};
 const references={bride:{id:randomUUID()},groom:{id:randomUUID()}};
 const spec=sheetSpec(design,scene,{version:1},{references});
 assert.equal(spec.sample,scene.reference);
 const {functions}=JSON.parse(await readFile('vercel.json','utf8'));
 for(const fn of ['api/video-personalise.mjs','api/video-characters.mjs'])assert.ok(posix.matchesGlob('public'+spec.sample,functions[fn].includeFiles),fn);
 assert.deepEqual(spec.refs,[{role:'groom',id:references.groom.id},{role:'bride',id:references.bride.id}]);
 const paid=oneClickScenePrompt(design,scene.slot,spec.refs);
 for(const prompt of [spec.prompt,paid]){
  for(const detail of [design.name,scene.label,design.artDirection,scene.wardrobe,scene.direction])assert.ok(prompt.includes(detail),detail);
 }
 assert.match(paid,/Picture 2 supplies the real groom/);
 assert.match(paid,/Picture 3 supplies the real bride/);
});
