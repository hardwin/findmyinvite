import sharp from 'sharp';
import {readFile} from 'node:fs/promises';
import {HttpError} from './core.mjs';
import {sceneCreativeBrief,sceneRoles,sceneUploadPrompt,uploadReference} from '../shared/scene-uploads.mjs';

export const SCENE_SHEET_REVISION=3;

export function sheetSpec(definition,scene,master,payload){
 const sample=uploadReference(definition,scene.slot,master);
 const refs=sceneRoles(definition,scene).map(role=>{
  const id=payload.references?.[role]?.id;
  if(!/^[a-f0-9-]{36}$/i.test(id||''))throw new HttpError(409,'Add the '+role+' reference photo first.');
  return {role,id};
 });
 if(!sample)throw new HttpError(409,'This scene has no style sample.');
 const faceDetail=sceneCreativeBrief(definition,scene).faceDetail;
 return {slot:scene.slot,refs,sample,prompt:sceneUploadPrompt(definition,scene,true,payload.content),revision:SCENE_SHEET_REVISION,...(faceDetail?{faceDetail}:{})};
}
export async function studioFaceDetail(sample,region){
  const {width:w,height:h}=await sharp(sample).metadata();
  const [x,y,cw,ch]=region;
  return sharp(sample).extract({left:Math.round(w*x),top:Math.round(h*y),width:Math.round(w*cw),height:Math.round(h*ch)});
}
const escaped=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const fontfile='public/assets/video-masters/wedding-bells-v1/Tinos-Regular.ttf';
function caption(value,width,size){
 return sharp({text:{text:escaped(value),font:'Tinos '+size,fontfile,width,wrap:'word-char',rgba:true}}).png().toBuffer({resolveWithObject:true});
}
// The downloadable DIY sheet also records the original inputs of a paid scene.
export async function sceneSheet(store,owner,invitationId,spec){
 const portraits=await Promise.all(spec.refs.map(async({role,id})=>{
  const media=(await store.read('media/'+id+'.json'))?.value;
  if(media?.owner!==owner||media.invitationId!==invitationId||media.kind!=='image'||media.status!=='ready')throw new HttpError(409,'Choose a saved '+role+' reference for this invitation.');
  return {label:role[0].toUpperCase()+role.slice(1)+' likeness',bytes:await store.bytes(media.key)};
 }));
 const sample=await readFile('public'+spec.sample),width=1664,layers=[];
 async function panel(image,label,left,top,w,h){
  const title=await caption(label,w,32);
  const art=await image.resize(w,h-title.info.height-12,{fit:'contain',background:'white'}).flatten({background:'white'}).png().toBuffer();
  layers.push({input:title.data,left,top},{input:art,left,top:top+title.info.height+12});
 }
 await panel(sharp(sample),'Style sample • Match this drawing',24,24,920,1100);
 let top=24;
 if(spec.faceDetail){
  // Normalised crop from this exact released illustration, including both sets of eyes.
  const headView=await studioFaceDetail(sample,spec.faceDetail);
  await panel(headView,'Same drawing • Head angles and eyes',968,top,672,630);
  top+=656;
 }
 const across=!!spec.faceDetail;
 const portraitWidth=across?Math.floor(672/Math.max(1,portraits.length)):672;
 const portraitHeight=Math.floor((1124-top)/(across?1:Math.max(1,portraits.length)));
 for(const [i,portrait] of portraits.entries()){
  await panel(sharp(portrait.bytes,{limitInputPixels:16000000}).rotate(),portrait.label,968+(across?i*portraitWidth:0),top+(across?0:i*portraitHeight),portraitWidth,portraitHeight);
 }
 const prompt=await caption(spec.prompt,width-48,28);
 layers.push({input:prompt.data,left:24,top:1148});
 return sharp({create:{width,height:1172+prompt.info.height,channels:3,background:'white'}}).composite(layers).png({palette:true,quality:95,effort:2}).toBuffer();
}
