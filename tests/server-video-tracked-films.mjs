import test from 'node:test';
import assert from 'node:assert/strict';
import {copyFile,mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {trackedFilmEdits} from './fixtures/tracked-film-edits.mjs';
import {TRACKED_FILMS,layerVisibility} from '../shared/tracked-films.mjs';
import {videoDefinition,assertMaster,normalizeVideoContent,trackAt,MUSIC} from '../shared/video-personalization.mjs';
import {pinVideoMasterVersion,videoNewOrSavedVersion} from '../shared/video-master-version.mjs';
import {inkVisibility} from '../src/video/film-ink.mjs';
import {loadVideoMaster,videoConfig} from '../server/video-personalise.mjs';
import {videoDefaultMusic} from '../server/video-music.mjs';
import {videoPrice} from '../server/video-payments.mjs';
import {isPublicVideo} from '../shared/video-visibility.mjs';
import {usesOriginalOrangeTreeAudio,usesOriginalTempleFilmAudio,usesOriginalTrackedAudio,usesOriginalJayaMangalamAudio} from '../shared/music-selection.mjs';
import {catalogPreviewPlayback} from '../shared/catalog-preview-playback.mjs';
import {jayaMangalamDefinition,jayaMangalamText,JAYA_MANGALAM_ID,JAYA_MANGALAM_MUSIC,JAYA_MANGALAM_MUSIC_ID} from '../shared/wedding-jaya-mangalam-video.mjs';
import {orangeTreeDefinition,orangeTreeText,ORANGE_TREE_ID,ORANGE_TREE_MUSIC,ORANGE_TREE_MUSIC_ID} from '../shared/under-the-orange-tree-video.mjs';
import {templeFilmDefinition,templeFilmText,TEMPLE_FILM_ID,TEMPLE_FILM_MUSIC,TEMPLE_FILM_MUSIC_ID} from '../shared/temple-film-video.mjs';
import {trackedFilmNeedsOverlay,trackedFilmOverlayAssets,TRACKED_FILM_OVERLAY_CODE,TRACKED_FILM_OVERLAY_BROWSER,stageTrackedFilmWorker,trackedFilmAssetOrigin} from '../server/tracked-film-worker-overlay.mjs';

const read=path=>readFile(new URL('../public'+path,import.meta.url));
for(const {definition,format,current,revisions,staged} of TRACKED_FILMS){
 const {id,form,defaults}=definition;
 if(revisions[current].cleanPlate)test(id+' uses each edited line and preserves intentionally cleared optional text',()=>{
  const questions=form.steps.flatMap(s=>s.questions);
  const answers=trackedFilmEdits[id]||definition.example;
  const renderValues=input=>format(normalizeVideoContent(input,{templateId:id,complete:true}));
  const values=renderValues(answers),example=renderValues(definition.example);
  for(const {path,type,required} of questions){
   if(trackedFilmEdits[id]){
    assert.notEqual(answers[path],definition.example[path],path+' should exercise a different answer');
    assert.notEqual(values[path],example[path],path+' must update in the export');
   }
   if(type==='time'){if(!required)assert.equal(renderValues({...answers,[path]:''})[path],'',path+' must stay off the card when empty');continue;}
   if(type!=='text')continue;
   const alternate=answers[path]==='One'?'Two':'One';
   const edited=renderValues({...answers,[path]:alternate});
   assert.deepEqual(edited,{...values,[path]:alternate},path+' must be independently editable');
   if(!required)assert.equal(renderValues({...answers,[path]:''})[path],'',path+' must stay empty');
  }
 });
 test(id+' binds the current definition, draft revision, clean plate and scene steps',async()=>{
  assert.equal(videoDefinition(id),definition);
  assert.equal(videoNewOrSavedVersion(id,null),current);
  assert.equal(videoNewOrSavedVersion(id,{}),1);
  for(const v of Object.keys(revisions).map(Number)){
   assert.equal(pinVideoMasterVersion(id,{masterVersion:v},{payload:{masterVersion:v}}),v);
   const master=await loadVideoMaster(id,v);
   assert.equal(master.version,v);
   const data=JSON.parse(await read(master.assets.surfaces.path));
   assert.deepEqual(master.scenes.map(s=>s.id),form.steps.filter(s=>s.questions.length).map(s=>s.scene));
   assert.deepEqual(master.scenes.map(s=>s.id),data.scenes.map(s=>s.id));
   if(!revisions[v].cleanPlate)continue;
   assert.throws(()=>assertMaster({...master,cleanTextRanges:[]}),/text-free/);
   const values=format(normalizeVideoContent(definition.example,{templateId:id,complete:true}));
   for(const s of data.scenes){
    const step=form.steps.find(q=>q.scene===s.id),hold=master.scenes.find(m=>m.id===s.id).reviewFrame;
    assert.deepEqual(new Set(s.fields.map(f=>f.binding)),new Set(step.questions.map(q=>q.path)));
    for(const field of s.fields){
     assert.ok(values[field.binding],field.binding);
     assert.ok(inkVisibility(field,hold,[.1,.9]).edge>=.9,field.binding);
     if(field.quads){
      // Native camera tracks project each line separately, including the exit.
      assert.equal(field.quads.length,s.end-s.start,field.binding);
      for(const quad of field.quads){
       assert.equal(quad.length,8);
       assert.ok(quad.every(Number.isFinite));
       const [ax,ay,bx,by,cx,cy,dx,dy]=quad;
       assert.ok(ax<bx&&dx<cx&&ay<dy&&by<cy,field.binding);
      }
     }
    }
    if(s.tracking){
     assert.ok(s.keyframes.some(k=>k.frame===s.tracking.anchor));
     for(const [i,key] of s.keyframes.entries()){
      assert.equal(key.frame,s.keyframes[0].frame+i);
      assert.equal(key.corners.length,4);
      assert.ok(key.corners.flat().every(Number.isFinite));
     }
    }
    for(let frame=s.start;frame<s.end;frame++){
     assert.deepEqual(layerVisibility(master,frame,true),{restore:false,text:true});
     const [a,b,c,d]=trackAt(s.keyframes,frame).corners;
     assert.ok(a[0]<b[0]&&d[0]<c[0]&&a[1]<d[1]&&b[1]<c[1]);
    }
   }
   for(const a of Object.values(master.assets))assert.equal(createHash('sha256').update(await read(a.path)).digest('hex'),a.sha256);
  }
  assert.throws(()=>normalizeVideoContent({...defaults,photos:{unknown:{}}},{templateId:id}),definition.photoSlots.length?/editable photo scene/:/original characters/);
  if(staged){
   const config=await videoConfig({VIDEO_PERSONALISE_ENABLED:'1'},id,{tracks:[],assignments:[]});
   assert.equal(config.ready,false);assert.equal(isPublicVideo(id),false);
   assert.deepEqual(config.master,await loadVideoMaster(id,current));
   assert.throws(()=>assertMaster(config.master,{released:true}),/prepared/);
   if(definition.lockedMusic?.mode==='library')assert.deepEqual(config.defaults.music,definition.lockedMusic);
  }else if(definition.lockedMusic?.mode==='library'){
   assert.equal(isPublicVideo(id),true);
   const config=await videoConfig({VIDEO_PERSONALISE_ENABLED:'1'},id,{tracks:[],assignments:[]});
   assert.equal(config.ready,true);
   assert.equal(assertMaster(config.master,{released:true}),config.master);
   const {lockedMusic}=definition;
   assert.deepEqual(config.defaults.music,lockedMusic);
   assert.deepEqual(videoDefaultMusic(id,{tracks:[],assignments:[{id,trackId:'heartwarming'}]}),lockedMusic);
   assert.equal(MUSIC[lockedMusic.id].label,definition.musicLabel);
   assert.doesNotMatch(MUSIC[lockedMusic.id].credit,/trimmed|faded/i);
   const {master}=config;
   const content=normalizeVideoContent({...definition.example,music:{mode:'none'}},{templateId:id,complete:true});
   assert.deepEqual(content.music,lockedMusic);
   assert.equal(usesOriginalTrackedAudio(master,content.music),true);
   assert.equal(usesOriginalTrackedAudio(undefined,content.music,id),true);
   assert.equal(usesOriginalTrackedAudio({...master,version:0},content.music),false);
   assert.equal(usesOriginalTrackedAudio(master,{mode:'library',id:'heartwarming'}),false);
   assert.equal(catalogPreviewPlayback(id,master.catalog.preview,null).embeddedMusic,true);
   assert.equal(createHash('sha256').update(await read(MUSIC[lockedMusic.id].path)).digest('hex'),master.assets.audio.sha256);
   assert.equal(trackedFilmNeedsOverlay(master),true);
  }
 });
}
test('the orange grove has the same Christmas price as Wedding Bells',()=>{
 const price=videoPrice({},orangeTreeDefinition.id);
 assert.deepEqual(price,videoPrice({},'wedding-bells-v1'));
 assert.equal(price.amount,82482);
});
test('the orange grove locks Perfect with no silence option',async()=>{
 assert.equal(orangeTreeDefinition.lockedMusic,ORANGE_TREE_MUSIC);
 assert.equal(orangeTreeDefinition.musicLabel,'Perfect');
 assert.equal(MUSIC[ORANGE_TREE_MUSIC_ID].label,'Perfect');
 assert.equal(orangeTreeDefinition.form.steps.some(s=>s.id==='music'),false);
 assert.equal(orangeTreeDefinition.form.steps.at(-1).id,'review');
 assert.deepEqual(videoDefaultMusic(ORANGE_TREE_ID,{tracks:[],assignments:[]}),ORANGE_TREE_MUSIC);
 assert.notEqual(videoDefaultMusic(ORANGE_TREE_ID,{tracks:[],assignments:[]}).mode,'none');
 assert.doesNotMatch(MUSIC[ORANGE_TREE_MUSIC_ID].credit,/trimmed|faded/i);
 const master=await loadVideoMaster(ORANGE_TREE_ID);
 const content=normalizeVideoContent({...orangeTreeDefinition.example,music:{mode:'none'}},{templateId:ORANGE_TREE_ID,complete:true});
 assert.deepEqual(content.music,ORANGE_TREE_MUSIC);
 assert.equal(usesOriginalOrangeTreeAudio(master,content.music),true);
 assert.equal(usesOriginalTrackedAudio(master,content.music),true);
 assert.equal(usesOriginalOrangeTreeAudio(master,{mode:'library',id:'heartwarming'}),false);
 const sha=b=>createHash('sha256').update(b).digest('hex');
 assert.equal(sha(await readFile(new URL('../public/assets/music-library/under-the-orange-tree-original.m4a',import.meta.url))),master.assets.audio.sha256);
 assert.equal(master.assets.audio.sha256,'8f98f2fc39e5c4b8e9d67cc3307cbb715776a9091ed0eea6f372d48d1f59c4ea');
 assert.equal(catalogPreviewPlayback(ORANGE_TREE_ID,'/assets/video-masters/under-the-orange-tree-v1/catalog-preview-v1.mp4',ORANGE_TREE_MUSIC).embeddedMusic,true);
});
test('the orange grove takes all personal details from the form and formats each board independently',()=>{
 const {id,defaults,example}=orangeTreeDefinition;
 const options={templateId:id,complete:true};
 for(const field of ['bride','groom','church','address','receptionVenue','receptionAddress','receptionTime','weddingDate','weddingTime','receptionDate'])assert.equal(orangeTreeText(defaults)[field],'');
 const lines=orangeTreeDefinition.form.steps.flatMap(s=>s.questions);
 const time=lines.find(q=>q.path==='weddingTime');
 assert.equal(time.required,false);assert.equal(time.type,'text');assert.match(time.label,/optional/i);
 for(const path of ['weddingDate','receptionDate','receptionTime'])assert.equal(lines.find(q=>q.path===path).type,'text',path);
 const edit=normalizeVideoContent({...example,bride:'Emilia',groom:'Stephen',weddingDate:'2028-02-29',weddingTime:'',receptionDate:'2028-03-01',receptionTime:'00:05',address:''},options);
 const result=orangeTreeText(edit);
 assert.equal(result.bride,'Emilia');assert.equal(result.groom,'Stephen');
 assert.equal(result.address,'');assert.equal(result.weddingDate,'29.02.2028');assert.equal(result.weddingTime,'');
 assert.equal(orangeTreeText(normalizeVideoContent({...example,weddingTime:'18:30'},options)).weddingTime,'6:30 PM');
 assert.equal(result.receptionDate,'1 March 2028');assert.equal(result.receptionTime,'12:05 AM');
 const words=orangeTreeText(normalizeVideoContent({...example,weddingDate:'Together',weddingTime:'At dusk',receptionDate:'Dinner follows',receptionTime:'onwards'},options));
 assert.equal(words.weddingDate,'Together');assert.equal(words.weddingTime,'At dusk');
 assert.equal(words.receptionDate,'Dinner follows');assert.equal(words.receptionTime,'onwards');
 assert.equal(orangeTreeText(normalizeVideoContent({...edit,weddingDate:'2027-02-29',weddingTime:'25:00'},options)).weddingDate,'2027-02-29');
 assert.equal(orangeTreeText(normalizeVideoContent({...edit,weddingTime:'25:00'},options)).weddingTime,'25:00');
 assert.throws(()=>normalizeVideoContent({...edit,groom:''},options),/groom/);
});
test('write-on keys are absolute and scale to the actual ink of the replacement text',()=>{
 const field={write:[[20,0],[30,.25],[60,1]],opacity:[[60,1],[75,0]]};
 for(const bounds of [[.08,.94],[.37,.51]]){
  assert.ok(inkVisibility(field,60,bounds).edge>bounds[1]);
  assert.equal(inkVisibility(field,75,bounds).opacity,0);
  assert.ok(inkVisibility(field,19,bounds).edge<bounds[0]);
  assert.ok(Math.abs(inkVisibility(field,40,bounds).edge-(bounds[0]+bounds[1])/2)<.0001);
 }
});

test('the orange grove copies its plate and compositor into the Wedding Bells worker',async()=>{
 const master=await loadVideoMaster(ORANGE_TREE_ID);
 assert.equal(trackedFilmNeedsOverlay(master),true);
 assert.equal(trackedFilmNeedsOverlay(await loadVideoMaster('wedding-bells-v1')),false);
 const assets=trackedFilmOverlayAssets(master);
 assert.ok(assets.some(a=>a.path.endsWith('/plate-v1.mp4')));
 assert.ok(assets.some(a=>a.path.endsWith('/surfaces-v1.json')));
 assert.ok(assets.some(a=>a.sandbox==='dist/video-render.html'));
 assert.ok(TRACKED_FILM_OVERLAY_CODE.some(f=>f.sandbox==='shared/video-personalization.mjs'));
 assert.ok(TRACKED_FILM_OVERLAY_CODE.some(f=>f.sandbox==='shared/music-seeds.json'));
 assert.ok(TRACKED_FILM_OVERLAY_CODE.some(f=>f.sandbox==='shared/tracked-films.mjs'));
 assert.ok(TRACKED_FILM_OVERLAY_CODE.some(f=>f.sandbox==='scripts/render-tracked-video.mjs'));
 assert.ok(TRACKED_FILM_OVERLAY_BROWSER.some(f=>f.path.endsWith('/render.js')));
 assert.equal(trackedFilmAssetOrigin({}),'https://findmyinvite.com');
 assert.equal(trackedFilmAssetOrigin({VERCEL_ENV:'production',VERCEL_URL:'preview-123.vercel.app',VERCEL_PROJECT_PRODUCTION_URL:'findmyinvite.com'}),'https://findmyinvite.com');
 assert.equal(trackedFilmAssetOrigin({VERCEL_ENV:'preview',VERCEL_URL:'preview-123.vercel.app',VERCEL_PROJECT_PRODUCTION_URL:'findmyinvite.com'}),'https://preview-123.vercel.app');
 const written=[];
 const localFetch=async url=>{
  const path=new URL(url).pathname;
  const buf=path.startsWith('/assets/video-workers/')?Buffer.from('browser-bundle:'+path):await read(path);
  return {ok:true,status:200,arrayBuffer:async()=>buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength)};
 };
 const commands=[];
 let directLargeRejected=false;
 const box={
  writeFiles:async files=>{
   for(const f of files){
    assert.ok(f.path.startsWith('/vercel/sandbox/'),'overlay path must be absolute: '+f.path);
    if(f.path.endsWith('/plate-v1.mp4')&&!directLargeRejected){directLargeRejected=true;throw Error('HTTP 413');}
    written.push(f.path);
   }
  },
  runCommand:async args=>{commands.push(args);return {exitCode:0};}
 };
 const paths=await stageTrackedFilmWorker(box,{master},{fetchImpl:localFetch});
 assert.ok(paths.includes('/vercel/sandbox/shared/video-personalization.mjs'));
 assert.ok(paths.includes('/vercel/sandbox/shared/music-seeds.json'));
 for(const file of TRACKED_FILM_OVERLAY_CODE)assert.ok(paths.includes('/vercel/sandbox/'+file.sandbox),file.sandbox);
 assert.ok(paths.includes('/vercel/sandbox/shared/wedding-jaya-mangalam-video.mjs'));
 assert.ok(paths.includes('/vercel/sandbox/shared/engagement-video.mjs'));
 assert.ok(paths.includes('/vercel/sandbox/dist/video-render.html'));
 assert.ok(paths.includes('/vercel/sandbox/dist/tracked-film-render.js'));
 assert.ok(paths.includes('/vercel/sandbox/public/assets/video-masters/under-the-orange-tree-v1/plate-v1.mp4'));
 assert.equal(directLargeRejected,true);
 assert.deepEqual(commands.map(c=>c.cmd),['node','sh']);
 assert.ok(written.some(p=>p.endsWith('/plate-v1.mp4.part.000')));
 const urls=[];
 await assert.rejects(stageTrackedFilmWorker({writeFiles:async()=>{},runCommand:async()=>({exitCode:0})},{master},{fetchImpl:async url=>{urls.push(url);return {ok:false,status:404};}}),/could not be copied/);
 assert.ok(urls.some(url=>url.endsWith('/plate-v1.mp4')));
 const bells=[];
 assert.deepEqual(await stageTrackedFilmWorker({writeFiles:async files=>bells.push(...files)},{master:await loadVideoMaster('wedding-bells-v1')}),[]);
 assert.equal(bells.length,0);
});

test('tracked board lettering follows linked poses without stretching on near-still frames',async()=>{
 let linked=0;
 for(const {definition,current,revisions} of TRACKED_FILMS){
  if(!revisions[current].cleanPlate)continue;
  const master=await loadVideoMaster(definition.id,current);
  const surfaces=JSON.parse(await read(master.assets.surfaces.path));
  // Measured board landmarks apply to tracked footage only. Native camera
  // projections have their complete per-line geometry in the master itself.
  if(!surfaces.scenes.some(s=>s.tracking&&s.inkSampling==='area'&&!s.fields.every(f=>f.quads)))continue;
  const specs=JSON.parse(await readFile(new URL('../scripts/tracking/'+definition.id+'.json',import.meta.url)));
  for(const scene of surfaces.scenes){
   const spec=specs[scene.id];
   if(!spec?.landmarks)continue;
   assert.equal(scene.inkSampling,'area');
   assert.equal(scene.keyframes.length,spec.end-spec.start+1);
   for(const [frame,dx,dy] of spec.landmarks.rigidSteps){
    const first=trackAt(scene.keyframes,frame-1).corners;
    const last=trackAt(scene.keyframes,frame).corners;
    for(let i=0;i<4;i++){
     assert.ok(Math.abs(last[i][0]-first[i][0]-dx)<.002);
     assert.ok(Math.abs(last[i][1]-first[i][1]-dy)<.002);
    }
    linked++;
   }
  }
 }
 assert.ok(linked>0);
});

test('Temple shares Christmas pricing, locks its original soundtrack, and stages the tracked-film worker overlay',async()=>{
 const price=videoPrice({},TEMPLE_FILM_ID);
 assert.deepEqual(price,videoPrice({},'wedding-bells-v1'));
 assert.equal(price.amount,82482);
 assert.equal(templeFilmDefinition.lockedMusic,TEMPLE_FILM_MUSIC);
 assert.equal(MUSIC[TEMPLE_FILM_MUSIC_ID].label,'Temple — original soundtrack');
 assert.equal(templeFilmDefinition.form.steps.some(s=>s.id==='music'),false);
 assert.equal(templeFilmDefinition.form.steps.at(-1).id,'review');
 assert.deepEqual(videoDefaultMusic(TEMPLE_FILM_ID,{tracks:[],assignments:[]}),TEMPLE_FILM_MUSIC);
 assert.doesNotMatch(MUSIC[TEMPLE_FILM_MUSIC_ID].credit,/trimmed|faded/i);
 const master=await loadVideoMaster(TEMPLE_FILM_ID);
 const content=normalizeVideoContent({...templeFilmDefinition.example,music:{mode:'none'}},{templateId:TEMPLE_FILM_ID,complete:true});
 assert.deepEqual(content.music,TEMPLE_FILM_MUSIC);
 assert.equal(usesOriginalTempleFilmAudio(master,content.music),true);
 assert.equal(usesOriginalTrackedAudio(master,content.music),true);
 assert.equal(usesOriginalTempleFilmAudio(master,{mode:'library',id:'heartwarming'}),false);
 const sha=b=>createHash('sha256').update(b).digest('hex');
 assert.equal(sha(await readFile(new URL('../public/assets/music-library/temple-film-original.m4a',import.meta.url))),master.assets.audio.sha256);
 assert.equal(catalogPreviewPlayback(TEMPLE_FILM_ID,'/assets/video-masters/temple-film-v1/catalog-preview-v1.mp4',TEMPLE_FILM_MUSIC).embeddedMusic,true);
 assert.equal(trackedFilmNeedsOverlay(master),true);
 const assets=trackedFilmOverlayAssets(master);
 assert.ok(assets.some(a=>a.path.endsWith('/temple-film-v1/plate-v1.mp4')));
 assert.ok(assets.some(a=>a.path.endsWith('/temple-film-v1/surfaces-v1.json')));
 assert.ok(TRACKED_FILM_OVERLAY_CODE.some(f=>f.sandbox==='shared/temple-film-video.mjs'));
 const formatted=templeFilmText(normalizeVideoContent({...templeFilmDefinition.example,weddingDate:'2027-02-01',weddingTime:'07:15',receptionDate:'2027-02-02',receptionTime:'19:45'},{templateId:TEMPLE_FILM_ID,complete:true}));
 assert.equal(formatted.weddingDate,'1st February 2027');
 assert.equal(formatted.weddingTime,'7:15 a.m.');
 assert.equal(formatted.receptionDate,'2nd February 2027');
 assert.equal(formatted.receptionTime,'7:45 p.m. onwards');
});

test('Wedding-Jaya Mangalam uses the CMS soundtrack, with original SFX as fallback',async()=>{
 const id=JAYA_MANGALAM_ID,original={id:JAYA_MANGALAM_MUSIC_ID},assigned={id:'heartwarming'};
 assert.equal(jayaMangalamDefinition.lockedMusic,undefined);
 assert.equal(jayaMangalamDefinition.form.steps.some(s=>s.id==='music'),false);
 assert.deepEqual(videoDefaultMusic(id,{tracks:[],assignments:[]}),JAYA_MANGALAM_MUSIC);
 assert.deepEqual(videoDefaultMusic(id,{tracks:[original,assigned],assignments:[]}),JAYA_MANGALAM_MUSIC);
 assert.deepEqual(videoDefaultMusic(id,{tracks:[original,assigned],assignments:[{id,trackId:'heartwarming'}]}),{mode:'library',id:'heartwarming'});
 assert.deepEqual(videoDefaultMusic(id,{tracks:[original],assignments:[{id,trackId:'missing-track'}]}),JAYA_MANGALAM_MUSIC);
 const config=await videoConfig({VIDEO_PERSONALISE_ENABLED:'1'},id,{tracks:[original,assigned],assignments:[{id,trackId:'heartwarming'}]});
 assert.deepEqual(config.defaults.music,{mode:'library',id:'heartwarming'});
 const content=normalizeVideoContent({...jayaMangalamDefinition.example,music:{mode:'library',id:'heartwarming'}},{templateId:id,complete:true});
 assert.deepEqual(content.music,{mode:'library',id:'heartwarming'});
 const fallback=normalizeVideoContent(jayaMangalamDefinition.example,{templateId:id,complete:true});
 assert.deepEqual(fallback.music,JAYA_MANGALAM_MUSIC);
 const master=await loadVideoMaster(id);
 assert.equal(usesOriginalJayaMangalamAudio(master,fallback.music),true);
 assert.equal(usesOriginalTrackedAudio(master,fallback.music),true);
 assert.equal(usesOriginalJayaMangalamAudio(master,content.music),false);
 assert.equal(usesOriginalTrackedAudio(master,content.music),false);
 assert.deepEqual(catalogPreviewPlayback(id,master.catalog.preview,content.music),{preview:master.catalog.preview,embeddedMusic:false,mutePreviewAudio:true});
 assert.equal(createHash('sha256').update(await read(MUSIC[JAYA_MANGALAM_MUSIC_ID].path)).digest('hex'),master.assets.audio.sha256);
 assert.doesNotMatch(MUSIC[JAYA_MANGALAM_MUSIC_ID].credit,/trimmed|faded/i);
 assert.equal(MUSIC[JAYA_MANGALAM_MUSIC_ID].label,jayaMangalamDefinition.musicLabel);
});
test('Wedding-Jaya Mangalam keeps personal answers blank and puts the date only on the last card',async()=>{
 const {id,form,defaults,example}=jayaMangalamDefinition;
 const fields=form.steps.flatMap(step=>step.questions.map(q=>q.path));
 assert.equal(fields.length,25);
 assert.equal(new Set(fields).size,25);
 assert.equal(form.steps.at(-1).id,'review');
 assert.equal(form.steps.some(step=>step.id==='music'),false);
 assert.equal(form.steps.find(step=>step.questions.some(q=>q.path==='weddingDate')).scene,'close');
 const options={templateId:id,complete:true};
 for(const key of ['bride','brideParents','groom','groomParents','weddingTime','venueName','venueName2','venueCity','venueState','lunchTime','weddingDate'])assert.equal(defaults[key],'',key);
 for(const key of ['bride','groom','weddingDate','venueName','venueCity','weddingTime','lunchTime'])assert.throws(()=>normalizeVideoContent({...example,[key]:''},options));
 const values=jayaMangalamText(normalizeVideoContent(example,options));
 assert.deepEqual(fields.map(key=>values[key]),[
  'Its our','WEDDING','THE BRIDE','MEERA','DAUGHTER OF','Lakshmi & Anand','THE GROOM','ARJUN','SON OF','Kavitha & Ravi',
  'Wedding','CEREMONY','9:04 AM','The Venue','PADMA','MAHAL','Tirupati','ANDHRA PRADESH','Join us for','LUNCH','12 NOON',
  'Save the','DATE','Sunday, 14 February 2027','We can’t wait to celebrate with you!'
 ]);
 const different=jayaMangalamText(normalizeVideoContent(trackedFilmEdits[id],options));
 assert.equal(different.weddingDate,'Tuesday, 29 February 2028');
 assert.equal(different.weddingTime,'7:45 AM');
 assert.equal(different.lunchTime,'7:30 PM');
 const words={weddingTime:'At sunrise',lunchTime:'After the ceremony',weddingDate:'This spring'};
 assert.deepEqual(jayaMangalamText(words),words);
 assert.equal(jayaMangalamText({...words,weddingDate:'2027-13-40'}).weddingDate,'2027-13-40');
 const master=await loadVideoMaster(id);
 assert.deepEqual(master.scenes.map(s=>s.reviewFrame),[83,185,310,438,575,725,879]);
 const preview=await read('/assets/video-masters/'+id+'/'+master.catalog.preview);
 assert.equal(createHash('sha256').update(preview).digest('hex'),'0c0feb27481ef0419aa3de6c65f3d4e1c9d86b281a56c7545748cfe5ffce7735');
});

test('the tracked worker boots in isolation with every shared import supplied by the overlay',async t=>{
 // Keep the native dependencies in node_modules but do not give this isolated
 // worker access to any shared module that the overlay did not actually write.
 const root=await mkdtemp('.tracked-worker-');
 t.after(()=>rm(root,{recursive:true,force:true}));
 for(const file of ['scripts/render-personalized-video.mjs','server/video-personalise.mjs',
  'server/video-scene-details.mjs','server/video-music.mjs','server/video-personalise-store.mjs',
  'server/core.mjs','server/website-music.mjs','server/owner/store.mjs']){
  await mkdir(join(root,dirname(file)),{recursive:true});
  await copyFile(file,join(root,file));
 }
 const {id}=jayaMangalamDefinition;
 const master={id,rendererVersion:'tracked-film-v1',assets:{}};
 let started=false;
 const box={
  async writeFiles(files){
   for(const file of files){
    const local=join(root,file.path.slice('/vercel/sandbox/'.length));
    await mkdir(dirname(local),{recursive:true});
    await writeFile(local,file.content);
   }
  },
  async runCommand({cmd,args}){
   assert.equal(cmd,'node');
   execFileSync(process.execPath,args,{cwd:root});
   started=true;
   return {exitCode:0};
  }
 };
 await stageTrackedFilmWorker(box,{master},{fetchImpl:async()=>{
  assert.ok(started);
  return {ok:true,arrayBuffer:async()=>Buffer.from('test bundle')};
 }});
 const templates=[...TRACKED_FILMS.map(f=>f.definition.id),'film-engagement-v1'];
 const definitions=await import('../'+root+'/shared/video-personalization.mjs');
 for(const name of templates)assert.equal(definitions.videoDefinition(name).id,name);
 await assert.rejects(stageTrackedFilmWorker({...box,runCommand:async()=>({exitCode:1})},{master},{fetchImpl:()=>assert.fail('Asset fetched before startup')}),/could not load its modules/);
});
