import test from 'node:test';
import assert from 'node:assert/strict';
import {appendFile,copyFile,cp,mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join,posix} from 'node:path';
import {pathToFileURL} from 'node:url';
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
import {usesOriginalOrangeTreeAudio,usesOriginalTempleFilmAudio,usesOriginalTrackedAudio} from '../shared/music-selection.mjs';
import {catalogPreviewPlayback} from '../shared/catalog-preview-playback.mjs';
import {orangeTreeDefinition,orangeTreeText,ORANGE_TREE_ID,ORANGE_TREE_MUSIC,ORANGE_TREE_MUSIC_ID} from '../shared/under-the-orange-tree-video.mjs';
import {templeFilmDefinition,templeFilmText,TEMPLE_FILM_ID,TEMPLE_FILM_MUSIC,TEMPLE_FILM_MUSIC_ID} from '../shared/temple-film-video.mjs';
import {trackedFilmNeedsOverlay,trackedFilmOverlayAssets,TRACKED_FILM_OVERLAY_BROWSER,stageTrackedFilmWorker,trackedFilmAssetOrigin} from '../server/tracked-film-worker-overlay.mjs';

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
  assert.throws(()=>normalizeVideoContent({...defaults,photos:{couple:{}}},{templateId:id}),/original characters/);
  if(staged){
   const config=await videoConfig({VIDEO_PERSONALISE_ENABLED:'1'},id,{tracks:[],assignments:[]});
   assert.equal(config.ready,false);assert.equal(isPublicVideo(id),false);
   assert.deepEqual(config.master,await loadVideoMaster(id,current));
   assert.throws(()=>assertMaster(config.master,{released:true}),/prepared/);
   if(definition.lockedMusic?.mode==='library')assert.deepEqual(config.defaults.music,definition.lockedMusic);
  }else if(id===ORANGE_TREE_ID||id===TEMPLE_FILM_ID){
   assert.equal(isPublicVideo(id),true);
   const config=await videoConfig({VIDEO_PERSONALISE_ENABLED:'1'},id,{tracks:[],assignments:[]});
   assert.equal(config.ready,true);
   assert.equal(assertMaster(config.master,{released:true}),config.master);
   assert.deepEqual(config.defaults.music,definition.lockedMusic);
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
 assert.ok(paths.includes('/vercel/sandbox/dist/video-render.html'));
 assert.ok(paths.includes('/vercel/sandbox/dist/tracked-film-render.js'));
 assert.ok(paths.includes('/vercel/sandbox/public/assets/video-masters/under-the-orange-tree-v1/plate-v1.mp4'));
 assert.equal(directLargeRejected,true);
 assert.equal(commands.length,2);
 assert.equal(commands[0].cmd,'node');
 assert.equal(commands[1].cmd,'sh');
 assert.ok(paths.includes('/vercel/sandbox/shared/tracked-films.mjs'));
 assert.ok(paths.includes('/vercel/sandbox/scripts/render-tracked-video.mjs'));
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
  if(!surfaces.scenes.some(s=>s.tracking&&s.inkSampling==='area'))continue;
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
 const formatted=templeFilmText(normalizeVideoContent({...templeFilmDefinition.example,weddingDate:'2027-02-01',weddingTime:'07:15',receptionDate:'2027-02-02',receptionTime:'19:45'},{templateId:TEMPLE_FILM_ID,complete:true}));
 assert.equal(formatted.weddingDate,'1st February 2027');
 assert.equal(formatted.weddingTime,'7:15 a.m.');
 assert.equal(formatted.receptionDate,'2nd February 2027');
 assert.equal(formatted.receptionTime,'7:45 p.m. onwards');
});

test('tracked exports load new catalog dependencies in a clean worker before downloading assets',async t=>{
 const root=await mkdtemp('work/tracked-worker-');
 t.after(()=>rm(root,{recursive:true,force:true}));
 const source=join(root,'deployment'),worker=join(root,'worker');
 const {functions}=JSON.parse(await readFile('vercel.json','utf8'));
 const pattern=functions['api/video-personalise.mjs'].includeFiles;
 for(const dir of [source,worker]){
  await mkdir(join(dir,'server'),{recursive:true});
  await mkdir(join(dir,'scripts'));
 }
 await cp('shared',join(source,'shared'),{recursive:true});
 await copyFile('server/tracked-film-worker-overlay.mjs',join(source,'server/tracked-film-worker-overlay.mjs'));
 await copyFile('scripts/render-tracked-video.mjs',join(source,'scripts/render-tracked-video.mjs'));
 await appendFile(join(source,"shared/video-catalog.mjs"),"\nimport './new-design-video.mjs';\n");
 await writeFile(join(source,'shared/new-design-video.mjs'),"export {label} from './new-label.mjs';");
 await writeFile(join(source,'shared/new-label.mjs'),"export const label='Example';");
 // Supply the two entry points already present in the base snapshot.
 await copyFile('scripts/render-personalized-video.mjs',join(worker,'scripts/render-personalized-video.mjs'));
 await writeFile(join(worker,'server/video-personalise.mjs'),`export * from '${pathToFileURL('server/video-personalise.mjs')}';`);
 const {stageTrackedFilmWorker:stage}=await import(pathToFileURL(join(source,'server/tracked-film-worker-overlay.mjs')));
 const box={
  async writeFiles(files){
   for(const file of files){
    const path=file.path.slice('/vercel/sandbox/'.length);
    if(path.startsWith('public/')||path.startsWith('dist/'))continue;
    assert.ok(posix.matchesGlob(path,pattern),path+' must ship with the API');
    await mkdir(join(worker,posix.dirname(path)),{recursive:true});
    await writeFile(join(worker,path),file.content);
   }
  },
  async runCommand({cmd,args}){
   assert.equal(cmd,'node');
   execFileSync(process.execPath,args,{cwd:worker});
   return {exitCode:0};
  }
 };
 for(const {definition} of TRACKED_FILMS){
  const master=await loadVideoMaster(definition.id);
  if(!trackedFilmNeedsOverlay(master))continue;
  const paths=await stage(box,{master},{fetchImpl:async url=>{
   const path=new URL(url).pathname;
   return {ok:true,arrayBuffer:async()=>path.startsWith('/assets/video-workers/')?Buffer.from('browser'):read(path)};
  }});
  assert.ok(paths.includes('/vercel/sandbox/shared/new-label.mjs'));
  assert.ok(paths.includes('/vercel/sandbox/shared/temple-film-video.mjs'));
  const module=await import(pathToFileURL(join(worker,'shared/video-personalization.mjs')));
  assert.equal(module.videoDefinition(master.id).id,master.id);
 }
});

test('failed worker imports reject launch before asset transfer',async()=>{
 const master=await loadVideoMaster(TEMPLE_FILM_ID);
 const box={writeFiles:async()=>{},runCommand:async()=>({exitCode:1})};
 await assert.rejects(stageTrackedFilmWorker(box,{master},{fetchImpl:()=>assert.fail()}),/could not load its modules/);
});
