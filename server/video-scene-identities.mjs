import sharp from 'sharp';
import {HttpError} from './core.mjs';
import {sceneCreativeBrief} from '../shared/scene-uploads.mjs';
import {sceneStyleDirection} from '../shared/scene-photo-art.mjs';

export const ONE_CLICK_REVISION='scene-gaze-and-styling-v3';

export function oneClickScenePrompt(definition,slot,refs){
 const scene=sceneCreativeBrief(definition,{slot});
 if(!refs.length)throw new HttpError(409,'This scene needs a configured character role.');
 return [
  `Create the “${scene.label||slot}” scene for ${definition.name}. Picture 1 is the studio guide. Replace every studio person. Match its visual medium, lighting, pose, clothing, composition and crop.`,
  ...refs.map(({role},i)=>`Picture ${i+2} supplies the real ${role}'s identity. Both views on that sheet show the same person. Draw this person once, in the ${role}'s position in Picture 1.`),
  refs.length>1?'Keep their faces distinct. Match the placement of each person in Picture 1.':'Show only the one subject at their actual age and proportions.',
  'Keep each customer recognisable through their face shape, eyes, brows, nose and mouth. Render the face, ears, neck, chest, arms and hands of each person with that person’s own complexion and undertone under the same scene light. Blend the jaw and body in the scene medium. Avoid pasted photographic heads and the studio characters’ facial features or skin colour.',
  'Keep the clothing exactly as painted in Picture 1, including colours, patterns and accessories. Discard clothes and surroundings from the customer references.',
  sceneStyleDirection('Picture 1',refs.map(r=>r.role)),
  'Replace the entire facial likeness for each role, including the brow, eye shape, nose, lips, cheeks and jaw from that role’s own sheet. Preserve only the gaze direction and expression from the studio face. Pay equal attention to the bride and groom whenever both appear.',
  scene.faceDetail&&`Picture ${refs.length+2} is an enlarged detail of Picture 1. Use it to place pupils, hair and accessories. Recreate the single composition in Picture 1.`,
  definition.artDirection,
  scene.wardrobe,
  scene.direction?.replace('Use the enlarged drawing to compare each eye line.',''),
  'Keep the head sizes, hands, props, framing and overlap of the studio guide. Return one finished scene layer with transparent pixels outside the artwork.'
 ].filter(Boolean).join('\n\n');
}

export async function oneClickPortraits(store,media){
 if(media.sceneGeneration.sheets)return Promise.all(media.sceneGeneration.sheets.map(async ref=>{
  const sheet=(await store.read('media/'+ref.id+'.json'))?.value;
  if(sheet?.owner!==media.owner||sheet.invitationId!==media.invitationId||sheet.characterSheet?.role!==ref.role||sheet.characterSheet.source!==ref.source||sheet.characterSheet.hairSample!==ref.hairSample||!sheet.cutoutKey)throw new HttpError(409,'The '+ref.role+' character sheet is unavailable.');
  return 'data:image/png;base64,'+(await store.bytes(sheet.cutoutKey)).toString('base64');
 }));
 return Promise.all(media.sceneGeneration.refs.map(async({role,id})=>{
  const photo=(await store.read('media/'+id+'.json'))?.value;
  if(photo?.owner!==media.owner||photo.invitationId!==media.invitationId||photo.kind!=='image'||photo.status!=='ready')throw new HttpError(409,'Choose a saved '+role+' photo for this invitation.');
  const portrait=sharp(await store.bytes(photo.key),{limitInputPixels:16000000}).rotate();
  const bytes=await portrait.resize({width:1400,height:1400,fit:'inside',withoutEnlargement:true}).flatten({background:'white'}).jpeg({quality:92}).toBuffer();
  return 'data:image/jpeg;base64,'+bytes.toString('base64');
 }));
}
