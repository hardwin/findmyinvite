import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {VIDEO_SAMPLES} from '../shared/video-visibility.mjs';
import {templateDetailsPath} from '../shared/template-sharing.mjs';

const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH||undefined});
try{
 const page=await browser.newPage({baseURL:process.env.BASE_URL||'http://localhost:5173',viewport:{width:390,height:844}});
 await page.addLocatorHandler(page.getByRole("button",{name:"Close invitation preferences"}),button=>button.click());
 for(const id of Object.keys(VIDEO_SAMPLES)){
  await page.goto('/templates?kind=video',{waitUntil:'domcontentloaded'});
  const href=templateDetailsPath(id,'video');
  const link=page.locator('h3 a[href="'+href+'"]');
  const card=page.locator('.di-video-card').filter({has:link});
  await card.getByText('Preview only',{exact:true}).waitFor();
  assert.equal(await card.locator('a[href*="video-personalise"]').count(),0);
  await card.locator('.di-video-play').click();
  await page.waitForFunction(()=>document.querySelector('.di-video-card video')?.currentTime>0.3);
  await link.click();
  await page.locator('.di-detail-copy').getByText(/Preview only/).waitFor();
  assert.equal(await page.locator('.di-detail a[href*="video-personalise"]').count(),0);
  console.log(id,'catalog playback and details passed');
 }
}finally{await browser.close();}
