// Immutable Lotus Courtyard v1 renderer: the approved Three.js timeline is sampled
// at 30 fps with its original 8/4 temporal samples. No AI or network fallbacks.
import {readFile,writeFile,mkdtemp,mkdir,rm} from 'node:fs/promises';
import {resolve,join,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import puppeteer from 'puppeteer-core';
import ffmpegStatic from 'ffmpeg-static';
import {assertMaster,normalizeVideoContent,MUSIC} from '../shared/video-personalization.mjs';
import {LOTUS_ID,LOTUS_PROFILE} from '../shared/lotus-courtyard-video.mjs';
import {browserPath,serve,digest,command,verifyVideo} from './render-personalized-video.mjs';
const publicRoot=resolve(import.meta.dirname,'../public');
function asset(path){const p=resolve(publicRoot,'.'+path);if(!p.startsWith(publicRoot+sep))throw Error('Invalid courtyard asset path');return p;}
export async function renderCourtyardVideo({master,content,photos={},audioFile,output,reviewFrames,onProgress=()=>{},requireRelease=true}){
 assertMaster(master,{released:requireRelease});if(master.id!==LOTUS_ID||master.renderProfile!==LOTUS_PROFILE)throw Error('Unsupported courtyard film');
 content=normalizeVideoContent(content,{complete:true,templateId:master.id,masterVersion:master.version});
 const indexBytes=await readFile(asset(master.assets.sceneBundle.path));if(digest(indexBytes)!==master.assets.sceneBundle.sha256)throw Error('Courtyard bundle checksum mismatch');
 for(const [path,sha]of Object.entries(JSON.parse(indexBytes).files))if(digest(await readFile(asset(path)))!==sha)throw Error('Courtyard asset checksum mismatch: '+path);
 if(Object.keys(photos).some(slot=>slot!=='couple')||photos.couple&&!['cutout','prepared'].includes(photos.couple.mode))throw Error('Choose a prepared couple illustration.');
 const temp=await mkdtemp(join(tmpdir(),'fmi-courtyard-')),ff=process.env.FFMPEG_PATH||ffmpegStatic;let browser,server,encoder;
 try{
  const hosted=await serve(temp,photos);server=hosted.server;const origin=hosted.origin,failures=[];
  browser=await puppeteer.launch({executablePath:await browserPath(),headless:true,protocolTimeout:180000,args:['--no-sandbox','--disable-dev-shm-usage','--font-render-hinting=none','--hide-scrollbars','--mute-audio','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page=await browser.newPage();await page.setViewport({width:1080,height:1920,deviceScaleFactor:1});page.setDefaultTimeout(90000);
  await page.setRequestInterception(true);page.on('request',r=>{if(r.url().startsWith(origin+'/')||/^(data:|blob:)/.test(r.url()))void r.continue();else{failures.push('External render request blocked');void r.abort();}});
  page.on('pageerror',e=>failures.push(e.message));page.on('response',r=>{if(r.status()>=400)failures.push('Missing courtyard asset '+new URL(r.url()).pathname);});
  await page.goto(origin+master.sceneFrame,{waitUntil:'networkidle0'});
  const urls=Object.fromEntries(Object.entries(photos).map(([slot,p])=>[slot,{mode:p.mode,url:origin+'/_media/'+slot}]));
  await page.evaluate(async({content,urls})=>{window.film=await window.fmiFilmReady;await film.init(content,urls,true);film.validate();},{content,urls});
  // Read the composited canvas directly. Window screenshots can return black on
  // Windows GPU compositors even when the WebGL/2D surface is complete.
  const capture=async(frame,type='jpeg')=>{const data=await page.evaluate(async({frame,type})=>{await film.render(frame);return document.querySelector('canvas').toDataURL('image/'+type,.96);},{frame,type});if(failures.length)throw Error(failures[0]);return Buffer.from(data.split(',')[1],'base64');};
  if(reviewFrames){await mkdir(output,{recursive:true});for(const f of reviewFrames){if(!Number.isInteger(f)||f<0||f>=469)throw Error('Invalid review frame');await writeFile(join(output,String(f).padStart(5,'0')+'.png'),await capture(f,'png'));}return {directory:output};}
  await mkdir(resolve(output,'..'),{recursive:true});const picture=join(temp,'picture.mp4');
  encoder=spawn(ff,['-y','-v','error','-f','image2pipe','-vcodec','mjpeg','-r','30','-i','pipe:0','-an','-c:v','libx264','-crf','17','-preset','fast','-pix_fmt','yuv420p','-threads','4',picture],{windowsHide:true,stdio:['pipe','ignore','pipe']});
  let errors='';encoder.stderr.on('data',b=>errors=(errors+b).slice(-4000));const done=new Promise((yes,no)=>{encoder.once('error',no);encoder.stdin.once('error',no);encoder.once('close',code=>code?no(Error('Courtyard encoding failed: '+errors)):yes());});done.catch(()=>{});
  for(let f=0;f<469;f++){const bytes=await capture(f);if(!encoder.stdin.write(bytes))await Promise.race([once(encoder.stdin,'drain'),done.then(()=>{throw Error('Encoder stopped early');})]);if(f%30===0)await onProgress(Math.round(5+90*(f+1)/469));}
  encoder.stdin.end();await done;encoder=null;
  const audio=audioFile||asset(MUSIC[content.music.id].path);if(digest(await readFile(audio))!==master.source.audioSha256)throw Error('The approved Lotus Courtyard soundtrack does not match.');
  await command(ff,['-y','-v','error','-i',picture,'-i',audio,'-map','0:v:0','-map','1:a:0','-c','copy','-t',String(469/30),'-movflags','+faststart',output]);
  return {...await verifyVideo(output,{audio:true,output:master.output}),backgroundSha256:master.assets.sceneBundle.sha256,renderProfile:master.renderProfile};
 }finally{encoder?.stdin.destroy();encoder?.kill();await browser?.close().catch(()=>{});if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}await rm(temp,{recursive:true,force:true});}
}
