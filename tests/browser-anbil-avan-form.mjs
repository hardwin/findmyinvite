// Exercise the actual editor/photo approval UX with deterministic API/provider fixtures.
// Real generation and rendering have separate production-environment proofs.
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rmdir,unlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {build} from 'esbuild';
import {chromium,webkit} from 'playwright-core';
import sharp from 'sharp';
import {photoCutout} from '../server/video-photo-cutout.mjs';
import {sceneSheet,sheetSpec} from '../server/video-scene-sheet.mjs';
import {videoConfig} from '../server/video-personalise.mjs';
import {ANBIL_AVAN_DEFINITION as def} from '../shared/anbil-avan-video.mjs';
import {uploadReference,sceneRoles} from '../shared/scene-uploads.mjs';
import {videoQuote} from '../shared/video-pricing.mjs';
const config=await videoConfig({VIDEO_PERSONALISE_ENABLED:'1'},def.id,{tracks:[],assignments:[]},1);
config.ready=true;config.localUploads=true;config.templateCode='FMI#0111';
const bundle=await build({stdin:{loader:'tsx',resolveDir:process.cwd(),contents:`import './src/style.css';import './src/iteration2.css';import './src/discovery.css';import './src/glass-theme.css';import './src/storefront-density.css';import React from 'react';import{createRoot}from'react-dom/client';import Editor from './src/video/VideoPersonalise';createRoot(document.getElementById('app')).render(<Editor/>);`},bundle:true,write:false,platform:'browser',format:'iife',jsx:'automatic',loader:{'.css':'css'},define:{'process.env.NODE_ENV':'"production"'},external:['/assets/*'],outfile:'fixture.js',logLevel:'silent'});
const resultPng=await sharp('public'+uploadReference(def,'openingCouple')).resize(240,320,{fit:'inside'}).modulate({saturation:.8}).png().toBuffer();
const png=resultPng;
const reviewPreview='data:image/webp;base64,'+(await sharp(png).webp().toBuffer()).toString('base64');
const benchmark=process.env.FMI_SCENE_BENCHMARK;
const legacy=benchmark?.startsWith('baseline');
const benchmarkAlpha=benchmark?.endsWith('-alpha');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
// Use the editor's real iframe compositor. The delayed film makes the gap
// between mounting the iframe and drawing its first frame observable.
const filmFixture=`<!doctype html><script>
 let initialized=false;
 window.fmiFilmReady=new Promise(resolve=>setTimeout(()=>resolve({
  init(content,photos){this.photos=photos;initialized=true;},
  setContent(){},
  render(){if(!initialized)throw Error('Film was not initialized');document.body.dataset.photoCount=Object.keys(this.photos).filter(k=>this.photos[k].url.startsWith('blob:')).length;},
  validate(){},destroy(){initialized=false;}
 }),100));
</script>`;
const browser=process.env.FMI_BROWSER==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.VIDEO_CHROMIUM_PATH});
const fixtureDir=await mkdtemp(join(tmpdir(),'fmi-scene-')),uploadFile=join(fixtureDir,'scene.png');
await writeFile(uploadFile,png);
try{for(const width of (benchmark?[390]:[390,768,375,430,320,360])){
 const promo=width===320||width===360,assisted=width===768,generated=width===375||width===320,original=width===430;
 let plan=generated?'oneclick':original?'original':'diy';
 let releaseOrder;
 const orderGate=width===375?new Promise(resolve=>{releaseOrder=resolve;}):undefined;
 let generationStarted=false,approved=false,releaseImages=false,retried=false,keptOriginal=false;
 const results=def.photoSlots.map(s=>({slot:s.slot,id:randomUUID()}));
 const refBytes=new Map(),refIDs=new Set();
 const bride=await sharp({create:{width:80,height:90,channels:3,background:'#ff0000'}}).png().toBuffer();
 const groom=await sharp({create:{width:80,height:90,channels:3,background:'#0000ff'}}).png().toBuffer();
 const cutouts=new Map(),sceneBytes=new Map(),sceneIds=new Map();
 let providerCalls=0;
 async function timeCutout(id,key){
  if(!benchmarkAlpha){cutouts.set(id,Date.now()+12000);return;}
  const source=sceneBytes.get(key);
  let media={id,key:'source',owner:'fixture',status:'ready',kind:'image',contentType:source.type,sceneUpload:{slot:sceneIds.get(id),templateId:def.id,masterVersion:1}};
  const store={read:async()=>({value:media,etag:media}),save:async(k,v)=>{media=v;},bytes:async()=>source.bytes,putBytes:async()=>{}};
  cutouts.set(id,'preparing');
  const result=await photoCutout(store,media,{start:true,provider:{sceneBackgroundMask:async()=>{providerCalls++;return {id:'fake'};}}});
  cutouts.set(id,result.ready?'ready':Date.now()+12000);
 }
 let holdFirst=!benchmark&&width===390,finishUpload;
 const uploadGate=new Promise(resolve=>{finishUpload=resolve;});
 let lostSave=false,failedUpload=false,reloading=false;
 const viewportOptions={viewport:{width,height:promo?568:844},hasTouch:true};
 let context=await browser.newContext(viewportOptions),page=await context.newPage();
 const owner=randomUUID(),invitation=randomUUID(),errors=[],calls=[];
 let record={id:invitation,owner,kind:'video',templateId:def.id,payload:{masterVersion:1,content:structuredClone(def.example),formStepId:'characters',personalPhotosEnabled:true,references:{}},revision:1,updatedAt:new Date().toISOString()},paid=false;
 if(assisted){paid=true;const id=randomUUID();record.payload.references={bride:{id}};refBytes.set(id,bride);}
 async function connectPage(){
 // WebKit's route interception omits Blob request bodies. Capture the same
 // bytes sent by the editor so our private-media fixture serves the actual photo.
 if(benchmarkAlpha)await page.exposeFunction('fixtureScene', (key,type,encoded)=>sceneBytes.set(key,{type,bytes:Buffer.from(encoded,'base64')})&&true);
 await page.exposeFunction('fixtureReference', (id,type,bytes)=>{
  if(refIDs.has(id))refBytes.set(id,{type,bytes:Buffer.from(bytes)});
 });
 page.setDefaultTimeout(15000);page.on('pageerror',e=>{
  // Windows WebKit reports a canceled pagehide fetch as a page error while the
  // old document unloads. Below we verify that this exact upload survives reload.
  if(reloading&&process.env.FMI_BROWSER==='webkit'&&e.message.includes('/api/drafts?action=save due to access control checks.'))return;
  errors.push(e.message);
 });
 await page.addInitScript(()=>{
  window.previewFailures=[];
  const send=window.fetch.bind(window);
  window.fetch=async(url,init)=>{
   if(window.fixtureScene&&typeof url==='string'&&/action=(local-upload|scene-upload)/.test(url)&&init?.body instanceof Blob){
    const query=new URL(url,location.origin).searchParams;
    const data=await new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(init.body);});
    await window.fixtureScene(query.get('slot')||query.get('id'),init.body.type,data);
   }
   if(!window.fixtureScene&&typeof url==='string'&&url.includes('action=local-upload')&&init?.body instanceof Blob){
    const id=new URL(url,location.origin).searchParams.get('id');
    await window.fixtureReference(id,init.body.type,Array.from(new Uint8Array(await init.body.arrayBuffer())));
   }
   return send(url,init);
  };
  Object.defineProperties(navigator,{
   canShare:{configurable:true,value:({files})=>!!files?.length&&!window.noShare&&(!window.singleFile||files.length===1)},
   share:{value:async({text,files})=>{
    if(!navigator.userActivation.isActive)throw Error('Share needs a tap');
    if(window.cancelShare)throw new DOMException('Dismissed','AbortError');
    const file=files.at(-1),img=new Image(),url=URL.createObjectURL(file);img.src=url;await img.decode();
    const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
    const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);URL.revokeObjectURL(url);
    const pixel=(x,y)=>Array.from(ctx.getImageData(x,y,1,1).data).slice(0,3);
    window.shared={name:file.name,type:file.type,text,files:files.map(f=>f.name),pair:[pixel(1136,930),pixel(1472,930)],solo:[pixel(1304,600)]};
   }},
   clipboard:{value:{writeText:async text=>{if(window.denyCopy)throw Error('Blocked');window.copied=text;}}}
  });
  const exec=document.execCommand.bind(document);document.execCommand=(cmd,...args)=>window.denyCopy&&cmd==='copy'?false:exec(cmd,...args);
  new MutationObserver(()=>{
   const error=document.querySelector('.vp-film-message h2');
   if(error?.textContent==='Check your invitation')window.previewFailures.push(error.parentElement.textContent);
  }).observe(document,{childList:true,subtree:true});
 });
 await page.addInitScript(({owner,assisted})=>{if(assisted)sessionStorage.setItem('fmi-owner-csrf','fixture-csrf');else sessionStorage.setItem('findmyinvite-auth-session-v1',JSON.stringify({access_token:'fixture',expires_at:Date.now()+3600000,user:{id:owner}}));HTMLMediaElement.prototype.play=async function(){this.dispatchEvent(new Event('playing'));};window.Razorpay=class{constructor(o){this.options=o;}open(){void this.options.handler({razorpay_order_id:'order_fixture',razorpay_payment_id:'pay_fixture',razorpay_signature:'fixture'});}};},{owner,assisted});
 await page.route('https://**/*',async route=>{const req=route.request(),u=new URL(req.url()),action=u.searchParams.get('action'),body=req.method()==='POST'&&req.headers()['content-type']?.includes('json')?req.postDataJSON():{};const reply=json=>route.fulfill({json});
  if(benchmark&&u.pathname.startsWith('/api/'))await delay(100);
  if(u.pathname===config.master.sceneFrame)return route.fulfill({contentType:'text/html',body:filmFixture});
  if(req.resourceType()==='document')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en" class="di-site"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><link rel="stylesheet" href="/fixture.css"><body class="di-site"><div id="app"></div><script src="/fixture.js"></script></body></html>'});
  if(/^\/assets\/fonts\/[a-z0-9_/.-]+\.woff2$/i.test(u.pathname))return route.fulfill({contentType:'font/woff2',body:await readFile('public'+u.pathname)});
  if(u.pathname.startsWith('/assets/video-scenes/anbil-avan-v1/assets/')&&u.pathname.endsWith('.webp'))return route.fulfill({contentType:'image/webp',body:await readFile('public'+u.pathname)});
  if(u.pathname==='/fixture.js'||u.pathname==='/fixture.css')return route.fulfill({contentType:u.pathname.endsWith('js')?'application/javascript':'text/css',body:legacy?await readFile('work/scene-baseline.'+(u.pathname.endsWith('js')?'js':'css')):bundle.outputFiles.find(f=>f.path.endsWith(u.pathname.slice(1))).text});
  if(assisted&&['/api/drafts','/api/video-personalise','/api/video-characters'].includes(u.pathname)){
   assert.equal(req.headers()['x-fmi-assist'],invitation);
   if(req.method()==='POST')assert.equal(req.headers()['x-owner-csrf'],'fixture-csrf');
  }
  if(u.pathname==='/api/drafts'){if(action==='save'){assert.equal(body.revision,record.revision);record={...record,...body,owner,revision:record.revision+1,updatedAt:new Date().toISOString()};if(!benchmark&&width===390&&!lostSave){lostSave=true;return route.abort('timedout');}}return reply({draft:record});}
  if(u.pathname==='/api/video-characters'){calls.push('generation');throw Error('Unexpected character generation route');}
  if(u.pathname==='/api/video-personalise'){
   if(action?.startsWith('oneclick-')){
    assert.ok(plan==='oneclick'&&paid);calls.push(action);
    if(action==='oneclick-start')generationStarted=true;
    if(action==='oneclick-retry'){assert.equal(body.slot,results[0].slot);retried=true;}
    if(action==='oneclick-original'){assert.equal(body.slot,results[2].slot);keptOriginal=true;}
    if(action==='oneclick-approve'){assert.ok(releaseImages);approved=true;}
    return reply({started:generationStarted,approved,scenes:generationStarted?results.map((s,i)=>{
     if(i===0&&!retried)return {...s,state:'failed',retryable:true};
     if(i===2)return {...s,state:keptOriginal?'original':'failed',retryable:false,reason:'image-quality'};
     return {...s,state:i===1||releaseImages?'ready':'queued',...(releaseImages&&!(u.searchParams.get('knownPreviews')||'').split(',').includes(s.id)?{preview:reviewPreview}:{})};
    }):[]});
   }
   if(action==='scene-sheet'){
    assert.ok(paid);
    const scene=def.photoSlots.find(s=>s.slot===u.searchParams.get('slot'));
    const spec=sheetSpec(def,scene,config.master,record.payload);
    const store={read:async key=>({value:{key:key.slice(6,-5),owner,invitationId:invitation,kind:'image',status:'ready'}}),bytes:async id=>refBytes.get(id)?.bytes||refBytes.get(id)};
    return route.fulfill({contentType:'image/png',headers:{'X-Scene-Prompt':encodeURIComponent(spec.prompt)},body:await sceneSheet(store,owner,invitation,spec)});
   }
   if(action==='scene-upload'){
    assert.equal(u.searchParams.get('invitationId'),invitation);assert.ok(def.photoSlots.some(s=>s.slot===u.searchParams.get('slot')));
    const id=randomUUID();calls.push('upload');if(holdFirst&&calls.filter(c=>c==='upload').length===1)await uploadGate;
    if(!benchmark&&!assisted&&u.searchParams.get('slot')===def.photoSlots[4].slot&&!failedUpload){failedUpload=true;return route.fulfill({status:503,json:{error:'Upload interrupted'}});}
    sceneIds.set(id,u.searchParams.get('slot'));
    if(benchmark)void timeCutout(id,u.searchParams.get('slot'));else cutouts.set(id,holdFirst?'running':'ready');return reply({id});
   }
   if(action==='cutout'){
    const id=u.searchParams.get('id');
    if(req.method()==='POST'){calls.push('cutout');if(benchmark)await timeCutout(id,id);else cutouts.set(id,'ready');}
    const state=cutouts.get(id);
    if(typeof state==='number')return reply({ready:Date.now()>=state,started:true});
    if(state==='preparing')return reply({ready:false,started:true});
    if(state==='running')return reply({ready:false,started:true,failed:!holdFirst});
    return reply(state?{ready:true}:{ready:false,started:false});
   }
   if(action==='media'&&u.searchParams.get('review')==='1'){calls.push('read-review-preview');return reply({preview:reviewPreview});}
   if(action==='media'){const ref=refBytes.get(u.searchParams.get('id'));if(ref)calls.push('read-reference');return route.fulfill({contentType:ref?.type||'image/png',body:ref?.bytes||ref||(u.searchParams.has('cutout')?resultPng:png)});}
   if(action==='render'){calls.push(action);return reply({id:'a'.repeat(64),status:'ready',download:'/api/video-personalise?action=download&id='+('a'.repeat(64)),expiresAt:new Date(Date.now()+86400000).toISOString()});}
   if(action==='delivery-link')return reply({path:'/download/video#fixture'});
   if(action==='reserve'){const id=randomUUID();if(body.sceneSlot){assert.ok(def.photoSlots.some(s=>s.slot===body.sceneSlot));sceneIds.set(id,body.sceneSlot);}else{assert.equal(body.kind,'image');assert.equal(body.invitationId,invitation);refIDs.add(id);}return reply({id,pathname:'fixture.png'});}
   if(action==='local-upload'){const id=u.searchParams.get('id');if(refIDs.has(id))assert.ok(refBytes.get(id)?.bytes.length);else{calls.push('upload');if(holdFirst)await uploadGate;}return reply({ready:true});}
   if(action?.startsWith('payment-')){
    calls.push(action);
    if(action==='payment-photo-plan'){
     assert.ok(promo&&paid);assert.ok(['diy','oneclick'].includes(body.photoPlan));plan=body.photoPlan;
    }
    if(action==='payment-status'&&width===375&&!paid)return route.abort('timedout');
    if(action==='payment-order'){assert.equal(body.photoPlan,plan);await orderGate;}
    if(action==='payment-promo'){
     assert.equal(body.photoPlan,plan);
     if(body.code!=='FIXTURE-PROMO')return route.fulfill({status:400,json:{error:'That promo code is not valid.'}});
     paid=true;
    }
    if(action==='payment-verify')paid=true;
    const quote=videoQuote(def.id,Date.now(),plan);
    return reply({invitationId:invitation,photoPlan:paid&&!assisted?plan:null,amount:quote.totalPaise,currency:'INR',quote,status:paid?(promo?'complimentary':'captured'):'pending',discount:paid&&promo?quote.totalPaise:0,unlocked:paid,keyId:'fixture',orderId:'order_fixture'});
   }
   return reply(config);
  }
  return route.fulfill({status:204,body:''});
 });
 }
 await connectPage();
 await page.goto('https://shop.test/video-personalise?template='+def.id+'&draft='+invitation+(assisted?'&assist=1':''));
 const footer=page.locator('.vp-form-footer');
 if(promo){
  await page.getByRole('radio',{name:generated?/Let AI personalise for you/:/Personalise with ChatGPT/}).check();
  const button=footer.getByRole('button',{name:/Continue with/});
  await button.waitFor();
  const bounds=await button.boundingBox();assert.ok(bounds.y>=0&&bounds.y+bounds.height<=568);
  await footer.getByText('Have a promo code?',{exact:true}).tap();
  const code=footer.getByRole('textbox',{name:'Promo code',exact:true});
  await code.fill('INVALID');await footer.getByRole('button',{name:'Apply',exact:true}).tap();
  await page.getByText(/That promo code is not valid/).waitFor();
  await code.fill('FIXTURE-PROMO');await footer.getByRole('button',{name:generated?'Apply code and continue':'Apply',exact:true}).tap();
  await page.getByLabel('Add bride photo',{exact:true}).waitFor();
  assert.equal(calls.filter(action=>action==='payment-promo').length,2);
  assert.equal(calls.includes('payment-order'),false);
  await page.reload();await page.getByLabel('Add bride photo',{exact:true}).waitFor();
  if(width===360){
   for(const [role,bytes] of [['bride',bride],['groom',groom]]){
    await page.getByLabel('Add '+role+' photo',{exact:true}).setInputFiles({name:role+'.png',mimeType:'image/png',buffer:bytes});
    await page.getByRole('img',{name:role[0].toUpperCase()+role.slice(1)+' photo',exact:true}).waitFor();
   }
   await page.getByRole('button',{name:'Continue',exact:true}).tap();
   const savedReferences=structuredClone(record.payload.references);
   await page.getByText('Change photo option',{exact:true}).tap();
   assert.deepEqual(await page.locator('.vp-plan-price strong').allTextContents(),['₹0','₹0','₹0']);
   await page.getByRole('radio',{name:/Let AI personalise for you/}).tap();
   await page.getByRole('button',{name:'Create my illustrations'}).waitFor();
   await page.waitForFunction(()=>!document.querySelector('.vp-plan-change input:disabled'));
   assert.equal(record.payload.photoPlan,'oneclick');
   await page.reload();await page.getByRole('button',{name:'Create my illustrations'}).waitFor();
   await page.getByText('Change photo option',{exact:true}).tap();
   await page.getByRole('radio',{name:/Personalise with ChatGPT/}).tap();
   await page.getByRole('article',{name:'Opening couple',exact:true}).waitFor();
   assert.deepEqual(record.payload.references,savedReferences);
   assert.equal(calls.filter(action=>action==='payment-photo-plan').length,2);
   assert.equal(calls.filter(action=>action==='payment-promo').length,2);
   assert.ok(!calls.some(action=>['payment-order','payment-verify','oneclick-start','render'].includes(action)));
  }
  console.log(width+'px '+(generated?'AI':'DIY')+' full promo and resume passed');await context.close();continue;
 }
 if(original||generated){
  await page.getByRole('radio').first().waitFor();assert.equal(await page.getByRole('radio').count(),3);
  const choices=page.getByRole('group',{name:'Personalise with your photos'});
  assert.deepEqual(await choices.locator('.vp-plan-fee').allTextContents(),['Free','+₹99','+₹299']);
  const totals=['original','diy','oneclick'].map(plan=>'₹'+(videoQuote(def.id,Date.now(),plan).totalPaise/100).toLocaleString('en-IN'));
  assert.deepEqual(await choices.locator('.vp-plan-price strong').allTextContents(),totals);
  assert.equal(await choices.getByText('Including GST',{exact:true}).count(),3);
  await choices.getByRole('radio',{name:/Let AI personalise for you.*Easiest option/}).check();
  await footer.getByRole('button',{name:'Continue with AI personalisation'}).waitFor();
  if(original){
   await choices.getByRole('radio',{name:/Keep original photos/}).check();
   await page.getByRole('button',{name:'Continue with original photos'}).click();
   await page.locator('#video-confirm').check();
   await page.getByRole('button',{name:/^Pay ₹/}).click();
   await page.getByRole('button',{name:'Create my video',exact:true}).click();
   await page.getByRole('button',{name:'Download HD MP4',exact:true}).first().waitFor();
   assert.equal(calls.includes('upload'),false);
  }else{
   assert.equal(await page.getByLabel('Add bride photo',{exact:true}).count(),0);
   await footer.getByRole('button',{name:'Continue with AI personalisation'}).tap();
   const opening=footer.getByRole('button',{name:'Opening checkout…'});
   await opening.waitFor();assert.ok(await opening.isDisabled());releaseOrder();
   for(const [role,bytes] of [['bride',bride],['groom',groom]]){
    const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.getByLabel('Add '+role+' photo',{exact:true}).tap()]);
    await chooser.setFiles({name:role+'.png',mimeType:'image/png',buffer:bytes});
   }
   await page.getByRole('button',{name:'Continue',exact:true}).click();
   await page.getByRole('button',{name:'Create my illustrations'}).click();
   const nextScene=footer.getByRole('button',{name:'Next scene'});
   await nextScene.waitFor();assert.ok(await nextScene.isEnabled());
   await page.getByText('1 of 9 ready',{exact:true}).waitFor();
   await page.getByRole('button',{name:'View a ready illustration'}).tap();
   await page.getByRole('img',{name:def.photoSlots[1].label+' personalised illustration',exact:true}).waitFor();
   await footer.getByRole('button',{name:'Previous'}).tap();
   await page.getByRole('button',{name:'Retry this illustration'}).tap();
   await page.getByText('In the queue',{exact:true}).waitFor();await nextScene.tap();await nextScene.tap();
   await page.getByRole('button',{name:'Use original for this scene'}).tap();
   await page.getByText('Original illustration selected for this scene.').waitFor();
   await footer.getByRole('button',{name:'Previous'}).tap();await footer.getByRole('button',{name:'Previous'}).tap();
   const previewReads=calls.filter(v=>v==='read-review-preview').length;
   assert.ok(previewReads>=1,'older ready scenes use the compact preview fallback');
   releaseImages=true;reloading=true;await page.reload();
   await page.getByRole('article',{name:def.photoSlots[0].label,exact:true}).waitFor();reloading=false;
   for(const scene of def.photoSlots.slice(0,-1)){
    await page.getByRole('article',{name:scene.label,exact:true}).waitFor();
    assert.equal(await page.locator('.vp-scene-upload').count(),1);
    if(scene.slot!==results[2].slot){
     const src=await page.getByRole('img',{name:scene.label+' personalised illustration',exact:true}).evaluate(async img=>{await img.decode();return img.src;});
     assert.ok(src.startsWith('data:image/webp;base64,'));
    }
    await nextScene.click();
   }
   await footer.getByRole('button',{name:'Approve illustrations'}).click();await page.locator('#video-confirm').waitFor();
   assert.ok(approved);assert.equal(calls.includes('render'),false);
   assert.equal(calls.filter(v=>v==='read-review-preview').length,previewReads,'all ready scenes open without another media request');
   await page.locator('#video-confirm').check();await page.getByRole('button',{name:'Create my video'}).click();
   await page.getByRole('button',{name:'Download HD MP4',exact:true}).first().waitFor();
   assert.deepEqual(Object.keys(record.payload.content.photos).sort(),results.filter((_,i)=>i!==2).map(s=>s.slot).sort());
   assert.equal(record.payload.sceneChecks[results[2].slot],'studio');
   assert.equal(calls.filter(v=>v==='oneclick-start').length,1);
  }
  assert.equal(calls.filter(v=>v==='payment-order').length,1);assert.deepEqual(errors,[]);
  console.log((original?'Original artwork':'One-click payment, resume and approval')+' passed');await context.close();continue;
 }
 if(!assisted&&!legacy){
  await page.getByRole('radio',{name:/Personalise with ChatGPT/}).check();
  assert.equal(await page.getByLabel('Add bride photo',{exact:true}).count(),0);
  await footer.getByRole('button',{name:'Continue with ChatGPT'}).tap();
 }
 if(legacy)await page.getByRole('article',{name:'Opening couple',exact:true}).waitFor();
 else{
  await page.getByLabel(assisted?'Add groom photo':'Add bride photo',{exact:true}).waitFor();
  assert.equal(await page.getByRole('article',{name:'Opening couple',exact:true}).count(),0);
  const header=await page.locator('.vp-photos-header').boundingBox();
  assert.ok(header.height<=(assisted?85:55),'Photos header height '+header.height);
  if(process.env.FMI_MOBILE_SCREENSHOT&&width===390)await page.screenshot({path:process.env.FMI_MOBILE_SCREENSHOT.replace(/\.png$/,'-photos.png')});
 }
 if(width===768)await page.waitForFunction(()=>document.querySelector('iframe[title="Personalised invitation"]')?.contentDocument?.body?.dataset.photoCount==='0');
 if(benchmark){
  if(!legacy){
   for(const [role,bytes] of [['bride',bride],['groom',groom]])await page.getByLabel('Add '+role+' photo',{exact:true}).setInputFiles({name:role+'.png',mimeType:'image/png',buffer:bytes});
   await page.getByRole('button',{name:'Continue',exact:true}).click();
  }
  const waits=[];
  for(const [i,scene] of def.photoSlots.entries()){
   const card=page.getByRole('article',{name:scene.label,exact:true});await card.waitFor();
   if(legacy)await card.getByRole('button',{name:'My photo',exact:true}).click();
   if(i)await delay(12000); // Time in ChatGPT before returning with the next image.
   const artwork=sharp('public'+uploadReference(def,scene.slot));
   const bytes=await (benchmarkAlpha?artwork:artwork.flatten({background:'#faf9f7'}).resize(720,900,{fit:'inside'})).png().toBuffer();
   const input=card.locator('input[type=file]');
   const began=performance.now();await input.setInputFiles({name:scene.slot+'.png',mimeType:'image/png',buffer:bytes});
   if(legacy){
    await card.getByRole('checkbox',{name:/I confirm/}).check({timeout:45000});
    await card.getByRole('button',{name:'Click to Proceed'}).click();
   }
   if(i<def.photoSlots.length-1){
    const next=page.getByRole('article',{name:def.photoSlots[i+1].label,exact:true});
    await next.waitFor();if(legacy)await next.getByRole('button',{name:'My photo',exact:true}).click({trial:true});
   }else await page.locator('#video-confirm').waitFor({timeout:45000});
   waits.push(Math.round(performance.now()-began));
  }
  console.log(JSON.stringify({benchmark,waitsMs:waits,totalMs:waits.reduce((a,b)=>a+b,0),...(benchmarkAlpha?{providerCalls}:{})}));
  await context.close();continue;
 }
 for(const role of (assisted?['groom']:['bride','groom'])){
  const [picker]=await Promise.all([page.waitForEvent('filechooser'),page.getByLabel('Add '+role+' photo',{exact:true}).tap()]);
  const path=join(fixtureDir,role+'.png');await writeFile(path,role==='bride'?bride:groom);
  try{
   await picker.setFiles(path);
   if(role==='bride')await page.getByRole('img',{name:'Bride photo',exact:true}).waitFor();
   else await page.getByRole('img',{name:'Groom photo',exact:true}).waitFor();
  }catch(cause){throw Error('Reference upload: '+await page.locator('.vp-reference-setup').innerText()+'; reserved '+refIDs.size+', available '+refBytes.size+'; bytes '+[...refBytes.values()].map(v=>v.bytes?.length??v.length??'unavailable')+'; draft roles '+Object.keys(record.payload.references)+'; calls '+calls+'; '+errors.join(', '),{cause});}
  finally{await unlink(path);}
 }
 const photos=page.getByRole('region',{name:'Your photos'});
 await photos.getByRole('button',{name:'Continue',exact:true}).click();
 await photos.getByRole('button',{name:/Photos added.*Edit/}).tap();
 await photos.getByRole('img',{name:'Groom photo',exact:true}).waitFor();
 await photos.getByRole('button',{name:'Continue',exact:true}).tap();
 assert.ok(record.payload.references.bride.id&&record.payload.references.groom.id);
 let nav=page.getByRole('navigation',{name:'Personalization steps'});
 for(const [index,scene] of def.photoSlots.entries()){
  if(index===1||index===3){
   const resume=page.url(),stored=structuredClone(record.payload);
   assert.equal(stored.sceneUploadSlot,scene.slot);assert.ok(stored.content.photos.openingCouple?.id||stored.pending.openingCouple?.id);
   await context.close();context=await browser.newContext(viewportOptions);page=await context.newPage();await connectPage();
   await page.goto(resume);nav=page.getByRole('navigation',{name:'Personalization steps'});
   assert.deepEqual(record.payload.content.photos,stored.content.photos);
  }
  const card=page.getByRole('article',{name:scene.label,exact:true});
  await card.waitFor();assert.equal(await page.locator('.vp-scene-upload').count(),1);
  if(index===1&&width===390){
   await page.getByRole('group',{name:'Scene navigation'}).getByRole('button',{name:'Previous'}).tap();
   const previous=page.getByRole('article',{name:def.photoSlots[0].label,exact:true});await previous.waitFor();
   await previous.locator('.vp-selected-image').waitFor();
   await page.getByRole('group',{name:'Scene navigation'}).getByRole('button',{name:'Next scene'}).tap();
   await card.waitFor();
  }
  if(index===2&&width===390){
   await card.getByRole('button',{name:'Keep original & skip',exact:true}).tap();await page.getByRole('article',{name:def.photoSlots[index+1].label,exact:true}).waitFor();continue;
  }
  assert.equal(await card.getByText((width===390&&index>2?index-1:index)+' personalised',{exact:true}).count(),1);
  const tiles=await card.locator('.vp-image-choices figure').evaluateAll(nodes=>nodes.map(x=>x.getBoundingClientRect().toJSON()));
  assert.equal(tiles[0].top,tiles[1].top);assert.ok(tiles[1].right<=width);
  const preview=page.locator('.vp-preview');if(width===390)assert.equal(await preview.isVisible(),false);
  const create=card.getByRole('button',{name:'Create with ChatGPT',exact:true});
  const sheet=page.getByRole('dialog',{name:'Create your illustration'});
  const open=sheet.getByRole('button',{name:'Open ChatGPT',exact:true});
  assert.ok(!await sheet.isVisible());await create.tap();await sheet.waitFor();
  if(index===0){
   if(process.env.FMI_MOBILE_SCREENSHOT&&width===390){
    await open.waitFor();await page.screenshot({path:process.env.FMI_MOBILE_SCREENSHOT.replace(/\.png$/,'-instructions.png')});
   }
   await page.evaluate(()=>{window.cancelShare=true;});await open.tap();
   assert.equal(await card.getByLabel('Scene prompt').isVisible(),false);
   await page.evaluate(()=>{window.cancelShare=false;});
  }
  await page.evaluate(single=>{window.singleFile=single;},index%2===1);
  await open.tap();
  const shared=await page.waitForFunction(slot=>window.shared?.name===slot+'-chatgpt.png'&&window.shared,scene.slot).then(handle=>handle.jsonValue());
  assert.equal(shared.type,'image/png');assert.ok(shared.text.includes(scene.label));
  assert.match(shared.text,/face direction in the Style sample/);
  assert.match(shared.text,/Style sample alone for every garment and accessory/);
  assert.match(shared.text,/Negative prompt.*elongated or stretched neck/);
  assert.deepEqual(shared.files,index%2===1?[shared.name]:['01-'+scene.slot+'-style.webp',shared.name]);
  const roles=sceneRoles(def,scene),pixels=roles.length===2?shared.pair:shared.solo;
  roles.forEach((role,i)=>assert.ok(pixels[i][role==='bride'?0:2]>245&&pixels[i][role==='bride'?2:0]<10,'Incorrect reference for '+scene.slot));
  await page.evaluate(()=>{window.noShare=true;});await create.tap();await open.tap();
  assert.equal(await sheet.getByRole('link',{name:'ChatGPT',exact:true}).getAttribute('href'),'https://chatgpt.com/');
  assert.equal(await sheet.getByRole('link',{name:'Save prepared request'}).getAttribute('download'),shared.name);
  await sheet.getByRole('button',{name:'Copy ChatGPT prompt'}).tap();
  assert.equal(await page.evaluate(()=>window.copied),shared.text);
  if(index===0){
   await page.evaluate(()=>{window.denyCopy=true;});
   await sheet.getByRole('button',{name:'Copy ChatGPT prompt'}).tap();
   await sheet.getByText('Select and copy the prompt below.').waitFor();
   assert.equal(await card.getByLabel('Scene prompt').inputValue(),shared.text);
  }
  await page.evaluate(()=>{window.noShare=false;window.denyCopy=false;});
  await sheet.getByRole('button',{name:'Close instructions'}).tap();
  if(process.env.FMI_MOBILE_SCREENSHOT&&width===390&&index===0){
   await card.locator('.vp-choice-art img').first().evaluate(img=>img.decode());
   await page.locator('.vp-form-body').evaluate(el=>{el.scrollTop=0;});
   await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:process.env.FMI_MOBILE_SCREENSHOT});
   const body=page.locator('.vp-form-body'),extra=await body.evaluate(el=>Math.max(0,el.scrollHeight-el.clientHeight));
   await page.setViewportSize({width,height:844+extra+4});await page.waitForFunction(()=>{const el=document.querySelector('.vp-form-body');return el.scrollHeight<=el.clientHeight+4;});
   await page.screenshot({path:process.env.FMI_MOBILE_SCREENSHOT.replace(/\.png$/,'-full.png')});
   await page.setViewportSize({width,height:844});

  }
  {
   assert.ok(await page.getByRole('group',{name:'Scene navigation'}).getByRole('button',{name:index===def.photoSlots.length-1?'Review invitation':'Next scene'}).isDisabled());
   if(index===0){
    await nav.getByRole('combobox',{name:'Invitation step'}).selectOption('review');
    await page.getByRole('button',{name:'Continue scene choices',exact:true}).click();await card.waitFor();
   }
   const [picker]=await Promise.all([page.waitForEvent('filechooser'),card.getByLabel('Upload created image',{exact:true}).tap()]);
   await picker.setFiles(uploadFile);
  }
  if(index===4&&!assisted){await card.getByRole('button',{name:'Retry upload'}).click();}
  if(index===0&&holdFirst){
   await card.getByRole('progressbar',{name:'Uploading your picture…'}).waitFor();
   assert.equal(await page.getByRole('article',{name:def.photoSlots[1].label,exact:true}).isVisible(),false);
   const saved=page.waitForResponse(response=>response.ok()&&new URL(response.url()).pathname==='/api/drafts'&&response.request().method()==='POST'&&!!response.request().postDataJSON()?.payload?.pending?.openingCouple?.id);
   finishUpload();
   await saved;
   await page.getByRole('article',{name:def.photoSlots[1].label,exact:true}).waitFor();
   assert.ok(record.payload.pending.openingCouple.id);
   holdFirst=false;
  }
  if(index+1<def.photoSlots.length)await page.getByRole('article',{name:def.photoSlots[index+1].label,exact:true}).waitFor();
  assert.equal(await page.getByRole('checkbox',{name:/I confirm that the image/}).count(),0);
  assert.equal(calls.filter(c=>c==='payment-order').length,assisted?0:1);assert.equal(calls.includes('render'),false);
 }
 if(!assisted){
  const row=page.getByRole('region',{name:'Scene images'}).locator('.vp-final-scene').filter({hasText:'Opening couple'});
  const retry=row.getByRole('button',{name:'Retry',exact:true});await retry.waitFor();
  assert.equal(await page.locator('#video-confirm').count(),0);
  const uploadCount=calls.filter(c=>c==='upload').length;await retry.click();
  await page.locator('#video-confirm').waitFor();assert.equal(calls.filter(c=>c==='upload').length,uploadCount);
 }
 await page.locator('#video-confirm').waitFor();
 await page.waitForFunction(()=>document.querySelector('.vp-form').textContent.includes('Picture ready'));
 await page.waitForFunction(()=>!document.querySelector('.vp-final-scenes')?.textContent.includes('Loading picture…'));
 await page.waitForTimeout(1200);
 assert.equal(record.payload.formStepId,'review');assert.equal(Object.keys(record.payload.content.photos).length,assisted?9:8);assert.equal(Object.keys(record.payload.sceneChecks).length,9);
 assert.equal(calls.filter(c=>c==='cutout').length,assisted?0:1);assert.equal(calls.includes('generation'),false);
 await page.locator('#video-confirm').check();

 await page.getByRole('button',{name:'Create my video',exact:true}).waitFor();assert.equal(calls.includes('render'),false);
 assert.equal(calls.filter(c=>c==='payment-order').length,assisted?0:1);
 await page.getByRole('button',{name:'Create my video',exact:true}).click();
 await page.getByRole('button',{name:'Download HD MP4',exact:true}).first().waitFor();
 assert.deepEqual(errors,[]);console.log(width+'px scene uploads, automatic advance, recovery, review and checkout passed');await context.close();
}}finally{await browser.close();await unlink(uploadFile);await rmdir(fixtureDir);}
