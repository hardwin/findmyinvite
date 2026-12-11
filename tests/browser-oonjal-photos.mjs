import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import {build} from 'esbuild';
import {randomUUID} from 'node:crypto';
import {videoConfig} from '../server/video-personalise.mjs';
import {videoDefinition} from '../shared/video-personalization.mjs';
import {videoQuote} from '../shared/video-pricing.mjs';
const id='film-oonjal-v1';
const config=await videoConfig({VIDEO_PERSONALISE_ENABLED:'1'},id,{tracks:[],assignments:[]},3);
config.ready=true;config.localUploads=true;
const def=videoDefinition(id,3);
const bundle=await build({stdin:{loader:'tsx',resolveDir:process.cwd(),contents:`import './src/style.css';import './src/iteration2.css';import './src/discovery.css';import './src/glass-theme.css';import './src/storefront-density.css';import React from 'react';import{createRoot}from'react-dom/client';import Editor from './src/video/VideoPersonalise';createRoot(document.getElementById('app')).render(<Editor/>);`},bundle:true,write:false,platform:'browser',format:'iife',jsx:'automatic',loader:{'.css':'css'},define:{'process.env.NODE_ENV':'"production"'},external:['/assets/*'],outfile:'fixture.js',logLevel:'silent'});
const filmFixture=`<!doctype html><script>
 window.fmiFilmReady=Promise.resolve({init(){},setContent(){},render(){},validate(){},destroy(){}});
</script>`;
const artifacts='/opt/cursor/artifacts';
await mkdir(artifacts,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.VIDEO_CHROMIUM_PATH||'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage']});
const context=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:artifacts,size:{width:1280,height:800}}});
const page=await context.newPage();
const owner=randomUUID(),invitation=randomUUID();
let record={id:invitation,owner,kind:'video',templateId:id,payload:{masterVersion:3,content:structuredClone(def.defaults),formStepId:'bride',photoPlan:'original'},revision:1,updatedAt:new Date().toISOString()};
page.setDefaultTimeout(20000);
await page.addInitScript(({owner})=>{
 sessionStorage.setItem('findmyinvite-auth-session-v1',JSON.stringify({access_token:'fixture',expires_at:Date.now()+3600000,user:{id:owner}}));
 HTMLMediaElement.prototype.play=async function(){this.dispatchEvent(new Event('playing'));};
},{owner});
await page.route('https://**/*',async route=>{
 const req=route.request(),u=new URL(req.url()),action=u.searchParams.get('action'),body=req.method()==='POST'&&req.headers()['content-type']?.includes('json')?req.postDataJSON():{};
 const reply=json=>route.fulfill({json});
 if(u.pathname===config.master.sceneFrame)return route.fulfill({contentType:'text/html',body:filmFixture});
 if(req.resourceType()==='document')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en" class="di-site"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"><body class="di-site"><div id="app"></div><script src="/fixture.js"></script></body></html>'});
 if(u.pathname==='/fixture.js'||u.pathname==='/fixture.css')return route.fulfill({contentType:u.pathname.endsWith('js')?'application/javascript':'text/css',body:bundle.outputFiles.find(f=>f.path.endsWith(u.pathname.slice(1))).text});
 if(u.pathname==='/api/drafts'){if(action==='save'){record={...record,...body,owner,revision:record.revision+1,updatedAt:new Date().toISOString()};}return reply({draft:record});}
 if(u.pathname==='/api/video-personalise'){
  if(action?.startsWith('payment-')){
   const plan=body.photoPlan||'original',quote=videoQuote(id,Date.now(),plan);
   return reply({invitationId:invitation,photoPlan:null,amount:quote.totalPaise,currency:'INR',quote,status:'pending',discount:0,unlocked:false,keyId:'fixture',orderId:'order_fixture'});
  }
  return reply(config);
 }
 return route.fulfill({status:204,body:''});
});
await page.goto('https://shop.test/video-personalise?template='+id+'&draft='+invitation);
await page.getByRole('heading',{name:'Bride'}).waitFor();
assert.equal(await page.locator('.vp-unavailable').count(),0);
assert.ok(await page.getByRole('button',{name:'Photos'}).isVisible());
await page.screenshot({path:artifacts+'/maapla-details-desktop.png',fullPage:true});
await page.getByLabel("Bride's name").fill('Mozhi');
await page.getByRole('button',{name:'Next'}).click();
await page.getByRole('heading',{name:'Groom'}).waitFor();
await page.getByLabel("Groom's name").fill('Arjun');
await page.getByRole('button',{name:'Next'}).click();
await page.getByRole('heading',{name:'Save the Date'}).waitFor();
await page.getByLabel('Wedding date').fill('2027-09-22');
await page.getByRole('button',{name:'Next'}).click();
await page.getByRole('heading',{name:'Review & download'}).waitFor();
assert.equal(await page.locator('#personal-photos').count(),0);
assert.ok(await page.getByRole('button',{name:'Pay ₹352.82'}).isVisible());
await page.screenshot({path:artifacts+'/maapla-review-original-desktop.png',fullPage:true});
await page.getByRole('button',{name:'Photos'}).click();
await page.getByRole('group',{name:'Personalise with your photos'}).waitFor();
assert.ok(await page.getByRole('radio',{name:/Keep original photos/}).isChecked());
assert.ok(await page.getByText('+₹69',{exact:true}).isVisible());
assert.ok(await page.getByText('+₹129',{exact:true}).isVisible());
assert.ok(await page.getByRole('radio',{name:/Personalise with ChatGPT/}).isVisible());
assert.ok(await page.getByRole('radio',{name:/Let AI personalise for you/}).isVisible());
await page.screenshot({path:artifacts+'/maapla-photos-prices-desktop.png',fullPage:true});
const videoPath=await page.video().path();
await context.close();await browser.close();
const {copyFile}=await import('node:fs/promises');
await copyFile(videoPath,artifacts+'/maapla-photos-desktop.webm');
console.log(JSON.stringify({ok:true,video:artifacts+'/maapla-photos-desktop.webm',screenshots:['maapla-details-desktop.png','maapla-review-original-desktop.png','maapla-photos-prices-desktop.png']}));
