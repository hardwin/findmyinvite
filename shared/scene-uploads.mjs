import inventory from '../public/assets/video-scenes/anbil-avan-v1/character-poses.json' with {type:'json'};
import {ANBIL_AVAN_ID,ANBIL_AVAN_DEFAULT_ART} from './anbil-avan-video.mjs';
import {likenessTraits,sceneAnatomyNegative,sceneReferencePath,sceneStyleDirection,sceneStyleNegative} from './scene-photo-art.mjs';
import {PHOTO_SLOTS} from './video-personalization.mjs';

export const SCENE_UPLOAD_WORKFLOW='scene-uploads';

export function uploadScenes(definition){
 return definition?.photoSlots??PHOTO_SLOTS.map(slot=>({slot,label:slot==='couple'?'The two of you':'The '+slot}));
}

export const keralaCoupleSample={path:'/assets/video-masters/kerala-christian-v1/couple-sample.png',sha256:'ce163be5f3678940f539ccaa91a73a3abeb4bdc6141e39fddb55e28390fa6a2d'};
export function studioCoupleLayer(templateId,master){
 if(templateId==='kerala-christian-v1')return keralaCoupleSample;
 if(templateId==='temple-v1')return master?.assets?.closing;
}
export function uploadReference(definition,slot,master){
 const explicit=definition.photoSlots?.find(p=>p.slot===slot)?.reference;if(explicit)return explicit;
 if(slot==='couple'&&definition.id==='kerala-christian-v1')return keralaCoupleSample.path;
 if(definition.id===ANBIL_AVAN_ID&&Object.hasOwn(inventory,slot))return (ANBIL_AVAN_DEFAULT_ART[slot]||inventory[slot]).path;
 const path=sceneReferencePath(definition,slot);
 return path?.startsWith('master:')?master?.assets[path.slice(7)]?.path:path;
}

// The same creative brief feeds DIY and paid prompts. Older designs keep pose data in a character profile.
export function sceneCreativeBrief(definition,scene){
 const authored=definition.photoSlots?.find(s=>s.slot===scene.slot);
 const pose=definition.characterProfile?.poses?.find(p=>p.slot===scene.slot);
 return {...authored,...scene,...pose};
}

export function sceneRoles(definition,scene){
 const people=sceneCreativeBrief(definition,scene).people;
 if(people)return people;
 if(['bride','groom','child'].includes(scene.slot))return [scene.slot];
 if(scene.slot==='couple')return ['bride','groom'];
 return [];
}
export function sceneSubject(definition,scene,names={}){
 return sceneRoles(definition,scene).map(role=>names[role]?role+' ('+names[role]+')':role).join(' and ')||scene.label;
}
export function sceneUploadPrompt(definition,scene,hasReference,names={}){
 const roles=sceneRoles(definition,scene),subject=sceneSubject(definition,scene,names);
 const brief=sceneCreativeBrief(definition,scene);
 return [
  'Create one illustration for the “'+scene.label+'” scene of '+definition.name+'. Show only the '+subject+'.',
  hasReference?'Edit the original illustration in place. It is the first attachment when supplied separately, and the large drawing labeled Style sample on the prepared sheet. Preserve that drawing’s framing and aspect ratio. '+sceneStyleDirection('the Style sample',roles):'Match the invitation illustration style and scene framing. Omit clothing and accessories from the customer photos.',
  definition.artDirection,
  hasReference&&brief.wardrobe,
  hasReference&&brief.direction,
  'Use the labeled '+(roles.length?roles.join(' and ')+' reference photos':'personal photo')+' only for '+likenessTraits+'.'+(roles.length===2?' Keep each face with its person.':'')+(hasReference&&roles.length?' If using individual photos, attach the style sample first, then '+roles.map(role=>'the '+role+' photo').join(', then ')+'.':''),
  hasReference?sceneStyleNegative:sceneAnatomyNegative,
  'Draw the complete visible figures and held props. Return only the finished illustration as a single transparent PNG, without the reference panels, labels, instructions or scenery.'
 ].filter(Boolean).join('\n\n');
}

export function sceneChoiceReady(photo,choice){
 return photo?photo.confirmed===true&&!!photo.id&&choice===photo.id:choice==='studio';
}

export function uploadedEveryScene(definition,photos,checks){
 const scenes=uploadScenes(definition);
 return scenes.length>0&&scenes.every(({slot})=>sceneChoiceReady(photos?.[slot],checks?.[slot]));
}
