// Run against the local Vite editor with the real video decoder, fonts and WebGL.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {trackedFilmEdits} from './fixtures/tracked-film-edits.mjs';
import {TRACKED_FILMS} from '../shared/tracked-films.mjs';
import {loadVideoMaster} from '../server/video-personalise.mjs';
import {videoQuote} from '../shared/video-pricing.mjs';

if(process.env.FMI_TEST_TEMPLATE)assert.ok(TRACKED_FILMS.some(({definition})=>definition.id===process.env.FMI_TEST_TEMPLATE),'Unknown test template');
const browser=await chromium.launch({executablePath:process.env.VIDEO_CHROMIUM_PATH||undefined,
 args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 for(const {definition,staged} of TRACKED_FILMS){
  if(process.env.FMI_TEST_TEMPLATE ? definition.id!==process.env.FMI_TEST_TEMPLATE : !staged&&!trackedFilmEdits[definition.id])continue;
  const master=await loadVideoMaster(definition.id);
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const url=new URL('/video-personalise',process.env.FMI_TEST_ORIGIN||'http://127.0.0.1:5173');
  url.searchParams.set('template',definition.id);
  await page.goto(url.href);
  const preview=page.locator('canvas[data-rendered-frame]');
  const answers=trackedFilmEdits[definition.id]||definition.example;
  const checkReview=async()=>{
   await page.locator('.vp-review-details').waitFor();
   const expected=definition.form.steps.flatMap(s=>s.questions.map(q=>answers[q.path]||'—'));
   assert.deepEqual(await page.locator('.vp-review-sections dd').allTextContents(),expected);
  };
  for(const step of definition.form.steps.filter(s=>s.questions.length)){
   const hold=master.scenes.find(s=>s.id===step.scene).reviewFrame;
   await page.locator(`canvas[data-rendered-frame="${hold}"]`).waitFor({timeout:25000});
   if(step.note)assert.equal(await page.locator('.vp-scene-note').innerText(),step.note);
   for(const q of step.questions){
    const field=page.locator('#video-'+q.path);
    await field.focus();
    const value=answers[q.path]??'';
    if(await field.inputValue()===value)continue;
    // Compare pixels at the same held frame. A seek alone must not count as an edit.
    const before=await preview.evaluate(canvas=>canvas.toDataURL());
    await field.fill(value);
    assert.equal(await field.inputValue(),value,q.path);
    await page.waitForFunction(({before,hold})=>{
     const canvas=document.querySelector('.vp-film canvas');
     return Number(canvas?.dataset.renderedFrame)===hold&&canvas.toDataURL()!==before;
    },{before,hold},{timeout:15000}).catch(error=>{throw Error(q.path+' did not update its preview',{cause:error});});
   }
   assert.deepEqual(errors,[]);
   console.log(definition.name,step.id,hold);
   await page.getByRole('button',{name:'Next',exact:true}).last().click();
  }
  if(definition.form.steps.some(s=>s.id==='characters'&&s.offerOnNext)){
   const options=page.getByRole('group',{name:'Personalise with your photos'});
   await options.waitFor();
   const plans=['original','diy','oneclick'];
   assert.deepEqual(await options.locator('.vp-plan-price strong').allTextContents(),
    plans.map(plan=>'₹'+(videoQuote(definition.id,Date.now(),plan).totalPaise/100).toLocaleString('en-IN')));
   for(const plan of ['diy','oneclick','original']){
    const radio=options.locator('input[value="'+plan+'"]');
    await radio.check();
    assert(await radio.isChecked());
    if(plan!=='original'){
     const name=plan==='diy'?'Continue with ChatGPT':'Continue with AI personalisation';
     await page.getByRole('button',{name,exact:true}).waitFor();
    }
   }
   console.log(definition.name,'photo plans',await options.locator('.vp-plan-fee').allTextContents());
   await page.getByRole('button',{name:'Continue with original photos',exact:true}).click();
  }
  await checkReview();
  await page.reload();
  await checkReview();
  await preview.waitFor();
  const controls=name=>page.getByRole('button',{name,exact:true}).first();
  await controls('Play full video').click();
  await controls('Pause preview').waitFor();
  const start=Number(await preview.getAttribute('data-rendered-frame'));
  await page.waitForFunction(f=>Number(document.querySelector('.vp-film canvas').dataset.renderedFrame)>f+10,start,{timeout:10000});
  await controls('Pause preview').click();
  await controls('Play full video').waitFor();
  assert.equal(await page.locator('.vp-film-message:has(button)').count(),0);
  assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{await browser.close();}
