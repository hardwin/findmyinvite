import sharp from 'sharp';
import {HttpError} from './core.mjs';
import {videoDefinition} from '../shared/video-personalization.mjs';
import {sceneRoles,uploadScenes} from '../shared/scene-uploads.mjs';
import {hash} from './video-personalise-store.mjs';

export async function validateSceneUpload(media,draft,readMedia){
 const upload=media.sceneUpload;
 if(media.invitationId!==draft.id||upload.templateId!==draft.template_id)throw new HttpError(409,'Choose the image saved to this invitation.');
 const definition=videoDefinition(upload.templateId,upload.masterVersion);
 const scenes=uploadScenes(definition),scene=scenes.find(s=>s.slot===upload.slot);
 if(!scene)throw new HttpError(409,'Choose an editable scene.');
 const roles=sceneRoles(definition,scene).join(',');
 await Promise.all(scenes.map(async other=>{
  const pending=draft.payload?.pending?.[other.slot];
  const selected=pending?.id?pending:draft.payload?.content?.photos?.[other.slot];
  if(!roles||!selected?.id||other.slot===scene.slot||sceneRoles(definition,other).join(',')===roles)return;
  const existing=await readMedia(selected.id);
  if(media.id===existing.id||media.sha256&&media.sha256===existing.sha256)throw new HttpError(409,'This image is already used for '+other.label+'. Upload the correct person for '+scene.label+'.');
 }));
}

// Scope reuse to the owner, invitation, master, scene and exact uploaded bytes.
// A lost response or an identical replacement can reuse the same paid operation.
export async function saveSceneSource(store,draft,owner,masterVersion,slot,type,bytes,readMedia){
 const sha256=hash(bytes);
 const digest=hash([owner,draft.id,draft.template_id,masterVersion,slot,sha256]);
 const id=[digest.slice(0,8),digest.slice(8,12),digest.slice(12,16),digest.slice(16,20),digest.slice(20,32)].join('-');
 const key='persistent/'+owner+'/'+draft.id+'/'+id+'/original',record='media/'+id+'.json';
 const media={id,owner,key,kind:'image',status:'ready',contentType:type,bytes:bytes.length,sha256,invitationId:draft.id,durable:true,expiresAt:null,sceneUpload:{templateId:draft.template_id,masterVersion,slot}};
 const [,existing]=await Promise.all([validateSceneUpload(media,draft,readMedia),store.read(record)]);

 if(existing?.value)return existing.value;
 try{
  const meta=await sharp(bytes,{limitInputPixels:16000000}).metadata();
  if(!meta.width||!meta.height||meta.width*meta.height>16000000||type!=='image/'+meta.format)throw Error('Invalid scene');
 }catch{throw new HttpError(400,'This image could not be opened. Choose a JPEG, PNG or WebP picture.');}
 try{await store.putBytes(key,bytes,type);}catch(error){if(hash(await store.bytes(key))!==sha256)throw error;}
 try{await store.save(record,media,{create:true});}catch(error){const saved=await store.read(record);if(saved?.value.sha256!==sha256)throw error;return saved.value;}
 return media;
}
