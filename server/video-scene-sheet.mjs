import sharp from 'sharp';
import {readFile} from 'node:fs/promises';
import {HttpError} from './core.mjs';
import {sceneRoles,sceneUploadPrompt,uploadReference} from '../shared/scene-uploads.mjs';

export function sheetSpec(definition,scene,master,payload){
 const sample=uploadReference(definition,scene.slot,master);
 const refs=sceneRoles(definition,scene).map(role=>{
  const id=payload.references?.[role]?.id;
  if(!/^[a-f0-9-]{36}$/i.test(id||''))throw new HttpError(409,'Add the '+role+' reference photo first.');
  return {role,id};
 });
 if(!sample)throw new HttpError(409,'This scene has no style sample.');
 return {slot:scene.slot,refs,sample,prompt:sceneUploadPrompt(definition,scene,true,payload.content)};
}
const escaped=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const fontfile='public/assets/video-masters/wedding-bells-v1/Tinos-Regular.ttf';
function caption(value,width,size){
 return sharp({text:{text:escaped(value),font:'Tinos '+size,fontfile,width,wrap:'word-char',rgba:true}}).png().toBuffer({resolveWithObject:true});
}
// Both ChatGPT sharing and Replicate consume this exact labeled PNG.
export async function sceneSheet(store,owner,invitationId,spec){
 const panels=await Promise.all(spec.refs.map(async({role,id})=>{
  const media=(await store.read('media/'+id+'.json'))?.value;
  if(media?.owner!==owner||media.invitationId!==invitationId||media.kind!=='image'||media.status!=='ready')throw new HttpError(409,'Choose a saved '+role+' reference for this invitation.');
  return {label:role[0].toUpperCase()+role.slice(1)+' reference (likeness only)',bytes:await store.bytes(media.key)};
 }));
 panels.push({label:'Style sample (pose and wardrobe)',bytes:await readFile('public'+spec.sample)});
 const width=768*panels.length,layers=[];
 for(const [i,panel] of panels.entries()){
  const art=await sharp(panel.bytes,{limitInputPixels:16000000}).rotate().resize(720,1024,{fit:'contain',background:'white'}).png().toBuffer();
  layers.push({input:art,left:i*768+24,top:76},{input:(await caption(panel.label,720,36)).data,left:i*768+24,top:24});
 }
 const prompt=await caption(spec.prompt,width-48,30);
 layers.push({input:prompt.data,left:24,top:1124});
 return sharp({create:{width,height:1148+prompt.info.height,channels:3,background:'white'}}).composite(layers).png({palette:true,quality:95,effort:2}).toBuffer();
}
