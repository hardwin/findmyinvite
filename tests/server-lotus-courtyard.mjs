import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {randomUUID} from 'node:crypto';import {PGlite} from '@electric-sql/pglite';
import {LOTUS_ID,LOTUS_DEFINITION,LOTUS_OUTPUT} from '../shared/lotus-courtyard-video.mjs';
import {videoQuote,photoFee} from '../shared/video-pricing.mjs';
import {assertMaster,normalizeVideoContent} from '../shared/video-personalization.mjs';
import {videoNewOrSavedVersion,pinVideoMasterVersion} from '../shared/video-master-version.mjs';
import {uploadReference,sceneRoles,sceneUploadPrompt} from '../shared/scene-uploads.mjs';
import {catalogPreviewPlayback} from '../shared/catalog-preview-playback.mjs';
import {usesOriginalLotusAudio} from '../shared/music-selection.mjs';
import {dateLabel,timeLabel,validateFields} from '../public/assets/video-scenes/lotus-courtyard-v1/content.js';
import sharp from 'sharp';
import {photoCutout,finishSceneCallback} from '../server/video-photo-cutout.mjs';
import {oneClickService} from '../server/video-one-click.mjs';
import {videoDefaultMusic} from '../server/video-music.mjs';

test('both Lotus photo paths align one private couple layer and require approval before rendering',async()=>{
 const records=new Map(),blobs=new Map(),owner=randomUUID(),draft={id:randomUUID(),payload:{content:{...LOTUS_DEFINITION.example},references:{}}};
 const store={read:async k=>records.has(k)?{value:records.get(k),etag:records.get(k)}:null,save:async(k,v,{create,etag}={})=>{if(create&&records.has(k)||etag&&etag!==records.get(k))throw Error('Conflict');records.set(k,v);},bytes:async k=>blobs.get(k),putBytes:async(k,v)=>blobs.set(k,v)};
 const reference=await readFile('public'+uploadReference(LOTUS_DEFINITION,'couple'));
 const smaller=await sharp(reference).resize(512,768).png().toBuffer();
 const shifted=await sharp({create:{width:800,height:1000,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite([{input:smaller,left:100,top:100}]).png().toBuffer();
 const diy={id:randomUUID(),owner,invitationId:draft.id,kind:'image',status:'ready',key:'diy',sceneUpload:{templateId:LOTUS_ID,masterVersion:1,slot:'couple'}};
 records.set('media/'+diy.id+'.json',diy);blobs.set('diy',shifted);
 assert.deepEqual(await photoCutout(store,diy,{start:true,provider:{}}),{ready:true});
 const prepared=blobs.get(records.get('media/'+diy.id+'.json').cutoutKey),meta=await sharp(prepared).metadata();assert.equal(meta.width,1024);assert.equal(meta.height,1536);assert.ok(meta.hasAlpha);
 for(const role of ['bride','groom']){const id=randomUUID();draft.payload.references[role]={id};records.set('media/'+id+'.json',{owner,invitationId:draft.id,kind:'image',status:'ready',key:id});blobs.set(id,reference);}
 const generated=await sharp(prepared).modulate({saturation:.75}).png().toBuffer();
 const predictions=[];const provider={create:async(input,hook)=>{predictions.push({input,hook:new URL(hook)});return {id:'lotus-prediction'};},get:async()=>({status:'succeeded',output:'fixture'}),output:async()=>generated};
 const flow=oneClickService(store,owner,draft,LOTUS_DEFINITION,{version:1},provider),batch=await flow.begin();assert.equal(batch.scenes.length,1);await flow.process(batch);assert.equal(predictions.length,2);
 for(const {hook,input} of predictions){const sheet=records.get('media/'+hook.searchParams.get('id')+'.json');assert.equal(input.input_images.length,sheet.characterSheet.role==='bride'?2:1);await finishSceneCallback(store,hook.searchParams.get('id'),hook.searchParams.get('attempt'),'lotus-prediction',provider);}
 await flow.process(batch);assert.equal(predictions.length,3);
 assert.equal(predictions[2].input.input_images.length,4);assert.match(predictions[2].input.prompt,/lifting the bride/);await assert.rejects(flow.approve(),{status:409});
 const scene=batch.scenes[0];await finishSceneCallback(store,scene.id,predictions[2].hook.searchParams.get('attempt'),'lotus-prediction',provider);assert.ok((await flow.approve()).approved);await flow.requireApproved({couple:{id:scene.id,mode:'cutout',confirmed:true}});await assert.rejects(flow.requireApproved({couple:{id:diy.id,mode:'cutout'}}),{status:409});
 assert.deepEqual(videoDefaultMusic(LOTUS_ID,{tracks:[],assignments:[{id:LOTUS_ID,trackId:'wrong-track'}]},1),{mode:'library',id:'lotus-courtyard-original'});
});
test('Lotus prices, photo choices, version pinning and music are scoped to this design',async()=>{
 const deployment=JSON.parse(await readFile('vercel.json'));for(const f of Object.values(deployment.functions))if(f.includeFiles)assert.ok(f.includeFiles.length<=256,'Vercel includeFiles exceeds its schema limit');
 assert.equal(videoQuote(LOTUS_ID).totalPaise,47082);for(const p of ['diy','oneclick']){assert.equal(photoFee(LOTUS_ID,p),9900);assert.equal(videoQuote(LOTUS_ID,Date.now(),p).totalPaise,58764);}
 assert.equal(photoFee('film-anbil-avan-v1','oneclick'),29900);assert.equal(videoQuote('wedding-bells-v1').basePaise,69900);
 assert.equal(videoNewOrSavedVersion(LOTUS_ID),1);assert.throws(()=>pinVideoMasterVersion(LOTUS_ID,{masterVersion:2}),/unavailable/);
 const master=JSON.parse(await readFile('public/assets/video-masters/'+LOTUS_ID+'/manifest-v1.json'));assert.deepEqual(assertMaster(master).output,LOTUS_OUTPUT);assert.throws(()=>assertMaster({...master,output:{...master.output,frames:470}}),/Unsupported/);
 const content=normalizeVideoContent(LOTUS_DEFINITION.example,{templateId:LOTUS_ID,complete:true});assert.equal(content.music.id,'lotus-courtyard-original');assert.ok(usesOriginalLotusAudio(master,content.music));assert.equal(catalogPreviewPlayback(LOTUS_ID,'/assets/catalog-previews/lotus-courtyard-v1/preview.mp4',content.music).embeddedMusic,true);
 const scene=LOTUS_DEFINITION.photoSlots[0];assert.deepEqual(sceneRoles(LOTUS_DEFINITION,scene),['bride','groom']);assert.match(uploadReference(LOTUS_DEFINITION,'couple'),/couple-style\.png$/);const prompt=sceneUploadPrompt(LOTUS_DEFINITION,scene,true);assert.match(prompt,/lifting the bride/);assert.match(prompt,/No kumkum/);assert.match(prompt,/same head turn/);
 assert.equal(dateLabel('2028-02-29'),'29th February 2028');assert.equal(dateLabel('2027-02-29'),'');assert.equal(timeLabel('18:45'),'6:45 PM onwards');assert.equal(validateFields({...content,bride:'',weddingVenue:''}).ok,false);
});
test('database reserves identical Lotus quotes for both paid photo workflows and rejects tampering',async()=>{
 const pg=new PGlite();try{
 await pg.exec('create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);');
 for(const f of ['20261112070852_video_invitation_checkout','20261115130956_checkout_card_prices','20261117011141_wedding_bells_premium_price'])await pg.exec(await readFile('supabase/migrations/'+f+'.sql','utf8'));
 await pg.exec("alter table public.video_invitation_orders add column free_access boolean not null default false;create table public.personalization_drafts(id uuid primary key,owner_id uuid,template_id text,kind text,deleted_at timestamptz);create table public.catalog_identity(kind text,template_id text,micro_description text,unique(kind,template_id));create function public.fmi_free_video(text) returns boolean language sql as 'select false';");
 for(const f of ['20261203090700_video_photo_plans','20261207194000_lotus_courtyard_template'])await pg.exec(await readFile('supabase/migrations/'+f+'.sql','utf8'));
 const owner=randomUUID(),other=randomUUID();await pg.query('insert into auth.users values($1),($2)',[owner,other]);
 for(const plan of ['original','diy','oneclick']){const id=randomUUID();await pg.query("insert into public.personalization_drafts values($1,$2,$3,'video',null)",[id,owner,LOTUS_ID]);const row=(await pg.query('select * from public.fmi_reserve_video_photo_plan($1,$2,$3,$4)',[id,owner,LOTUS_ID,plan])).rows[0];assert.equal(row.total_paise,plan==='original'?47082:58764);assert.equal(row.photo_plan,plan);assert.equal(row.status,'pending');
 await assert.rejects(pg.query('update public.video_invitation_orders set tax_bps=null where id=$1',[id]),/check constraint/);await assert.rejects(pg.query('update public.video_invitation_orders set total_paise=1 where id=$1',[id]),/check constraint/);await assert.rejects(pg.query('select * from public.fmi_reserve_video_photo_plan($1,$2,$3,$4)',[id,other,LOTUS_ID,plan]),/Save your invitation/);
 assert.equal((await pg.query('select * from public.fmi_reserve_video_photo_plan($1,$2,$3,$4)',[id,owner,LOTUS_ID,plan])).rows[0].total_paise,row.total_paise);}
 for(const role of ['anon','authenticated']){await pg.exec('set role '+role);await assert.rejects(pg.query('select * from public.fmi_reserve_video_photo_plan($1,$2,$3,$4)',[randomUUID(),owner,LOTUS_ID,'diy']),/permission denied/);await pg.exec('reset role');}
 }finally{await pg.close();}
});
