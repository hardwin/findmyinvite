import {hash} from './video-personalise-store.mjs';
import {HttpError} from './core.mjs';
import {uploadScenes,sceneRoles,uploadReference} from '../shared/scene-uploads.mjs';
import {photoCutout} from './video-photo-cutout.mjs';

export function characterSheetRef(owner,invitation,ref,definition,master){
 const parts=['clean-role-character-sheet-v2',owner,invitation,ref.role,ref.id];
 let hairSample;
 if(ref.role==='bride'){
  const slots=uploadScenes(definition).filter(s=>sceneRoles(definition,s).includes('bride'));
  const guide=slots.find(s=>s.slot===definition.characterProfile?.identityStyle?.bride)
   ||slots.find(s=>sceneRoles(definition,s).length===1)||slots[0];
  if(!guide)throw new HttpError(409,'The bride’s styling reference is missing.');
  hairSample=uploadReference(definition,guide.slot,master);
  if(!hairSample)throw new HttpError(409,'The bride’s styling artwork is missing.');
  parts.push(hairSample);
 }
 const hex=hash(parts);
 const id=[hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20,32)].join('-');
 return {id,role:ref.role,source:ref.id,...(hairSample?{hairSample}:{})};
}

export async function prepareCharacterSheet(store,owner,invitation,ref,provider,retry){
 const key='media/'+ref.id+'.json';
 let sheet=(await store.read(key))?.value;
 if(!sheet){
  const source=(await store.read('media/'+ref.source+'.json'))?.value;
  if(source?.owner!==owner||source.invitationId!==invitation||source.kind!=='image'||source.status!=='ready')throw new HttpError(409,'Choose a saved '+ref.role+' reference.');
  const portraitGuide=ref.hairSample?" Picture 1 alone supplies her face and complexion. Picture 2 is the template drawing. Give the woman from Picture 1 the bride’s entire hairstyle from Picture 2 in both studies, including the lifted roots, part, texture, volume, length and drape exactly as pictured. Show enough shoulders and hair length to see the full hairstyle. Omit any styling from Picture 1 and any of the face from Picture 2.":'';
  const prompt=`Create a character sheet of the real ${ref.role} in this complete photograph. Locate the main person's face yourself, including in a full-body photo or a busy background. Show only this same person in two clear head-and-shoulders studies, front view and a gentle three-quarter view, side by side at equal size. Keep their distinctive facial geometry, complexion, eyebrows, eyes, nose, smile, facial proportions and any facial hair faithfully.${ref.hairSample?portraitGuide:' Preserve the original hairline, haircut and texture.'} Create a neutral, true-to-life identity study with natural light, the person's actual age and proportions, and a plain neutral top. Show clean bare skin across the forehead and part. Remove every bindi, tilak, forehead decoration, earring, flower, clip, hair ornament, necklace and accessory from both views. Keep natural facial features. Omit the original outfit, props and surroundings. Return a single transparent PNG, with no labels or text.`;
  sheet={id:ref.id,owner,invitationId:invitation,kind:'image',status:'ready',durable:true,expiresAt:null,key:source.key,contentType:source.contentType,characterSheet:{source:ref.source,role:ref.role,...(ref.hairSample?{hairSample:ref.hairSample}:{})},sceneGeneration:{prompt}};
  try{await store.save(key,sheet,{create:true});}catch(error){sheet=(await store.read(key))?.value;if(!sheet)throw error;}
 }
 if(sheet.owner!==owner||sheet.invitationId!==invitation||sheet.characterSheet?.source!==ref.source||sheet.characterSheet.role!==ref.role||sheet.characterSheet.hairSample!==ref.hairSample)throw new HttpError(409,'The character sheet does not match this portrait.');
 return photoCutout(store,sheet,{start:true,retryFailed:retry,provider});
}
