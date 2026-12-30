// Exercise a returning customer on the compiled app. The test has no network
// path to a payment service, generation provider, or an actual customer draft.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {videoConfig} from '../server/video-personalise.mjs';
import {TRACKED_FILMS} from '../shared/tracked-films.mjs';
import {videoQuote} from '../shared/video-pricing.mjs';
import {SCENE_UPLOAD_WORKFLOW} from '../shared/scene-uploads.mjs';
import tracks from '../shared/music-seeds.json' with {type:'json'};

const server=await preview({configFile:false,preview:{host:'127.0.0.1',port:0}});
const origin=server.resolvedUrls.local[0];
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.VIDEO_CHROMIUM_PATH||undefined,
  args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 for(const {definition:d,current} of TRACKED_FILMS.filter(f=>f.definition.photoSlots?.length)){
  const config=await videoConfig({VIDEO_PERSONALISE_ENABLED:'1'},d.id,{tracks,assignments:[]},current);
  const owner=randomUUID(),id=randomUUID(),errors=[],calls=[];
  let approved=false;
  let draft={id,owner,kind:'video',templateId:d.id,revision:1,updatedAt:new Date().toISOString(),
   payload:{masterVersion:current,content:d.example,formStepId:'characters',references:{},photoPlan:'oneclick',personalPhotosEnabled:true,photoWorkflow:SCENE_UPLOAD_WORKFLOW}};
  const quote=videoQuote(d.id,Date.now(),'oneclick');
  const scenes=d.photoSlots.map(({slot,reference})=>({slot,id:randomUUID(),state:'ready',preview:reference}));
  const page=await browser.newPage({viewport:{width:390,height:844}});
  page.setDefaultTimeout(45000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(owner=>sessionStorage.setItem('findmyinvite-auth-session-v1',JSON.stringify({
   access_token:'fixture',expires_at:Date.now()+3600_000,user:{id:owner}
  })),owner);
  await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin!==new URL(origin).origin)return route.abort();
   if(!url.pathname.startsWith('/api/'))return route.continue();
   const action=url.searchParams.get('action'),reply=json=>route.fulfill({json});
   if(url.pathname==='/api/drafts'){
    if(action==='save')draft={...draft,...req.postDataJSON(),revision:draft.revision+1,updatedAt:new Date().toISOString()};
    return reply({draft});
   }
   if(url.pathname!=='/api/video-personalise')return route.fulfill({status:204});
   calls.push(action);
   if(action==='payment-status')return reply({invitationId:id,status:'captured',photoPlan:'oneclick',amount:quote.totalPaise,currency:'INR',unlocked:true,quote});
   if(action==='oneclick-status'||action==='oneclick-approve'){
    if(action==='oneclick-approve')approved=true;
    return reply({started:true,approved,scenes});
   }
   if(action==='media'){
    const picked=scenes.find(s=>s.id===url.searchParams.get('id'));
    assert(picked&&approved&&url.searchParams.get('cutout')==='1');
    return route.fulfill({path:'public'+picked.preview,contentType:'image/webp'});
   }
   if(!action||action==='template')return reply(config);
   errors.push('Unexpected action '+action);
   return route.abort();
  });
  try{
   await page.goto(origin+'video-personalise?template='+d.id+'&draft='+id);
   for(const [i,s] of d.photoSlots.entries()){
    const panel=page.getByRole('article',{name:s.label,exact:true});
    await panel.waitFor();
    await page.waitForFunction(()=>document.querySelectorAll('.vp-image-choices img').length===2&&
     [...document.querySelectorAll('.vp-image-choices img')].every(img=>img.complete&&img.naturalWidth));
    const label=i===scenes.length-1?'Approve illustrations':'Next scene';
    await page.getByRole('button',{name:label,exact:true}).click();
    console.log(d.name,s.slot,'reviewed');
   }
   await page.locator('.vp-review-details').waitFor();
   await page.locator('canvas[data-rendered-frame="'+config.master.scenes[0].reviewFrame+'"]').waitFor();
   await page.waitForFunction(()=>document.querySelector('.vp-film canvas')?.width===720);
   assert(approved);
   assert.equal(calls.filter(v=>v==='media').length,scenes.length);
   assert.equal(calls.filter(v=>v==='oneclick-approve').length,1);
   assert.deepEqual(Object.keys(draft.payload.content.photos).sort(),scenes.map(s=>s.slot).sort());
   assert.deepEqual(errors,[]);
   console.log(d.name,'approval, saved answers and portrait preview passed');
  }catch(e){console.error(errors,calls,(await page.locator('body').innerText()).slice(-570));throw e;}
  finally{await page.close();}
 }
}finally{await browser?.close();await server.close();}
