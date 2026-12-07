import sharp from 'sharp';
import {HttpError} from './core.mjs';

const wardrobe={
 openingCouple:'Bride in a dusty rose square-neck dress. Groom in an open dark teal overshirt over a grey crew-neck T-shirt.',
 heartCouple:'Bride in a dusty rose short-sleeve dress. Groom in an open muted blue overshirt over a grey T-shirt.',
 umbrellaBride:'Bride in a plain olive-green short-sleeve dress with a gathered waist, holding the yellow umbrella.',
 bridePortrait:'Bride in a pale yellow short-sleeve high-neck top.',
 groomPrint:'Groom in an open muted blue overshirt with rolled sleeves over a light grey crew-neck T-shirt. Keep the printed portrait and its paper border.',
 groomPortrait:'Groom in an open dark teal overshirt with rolled sleeves over a grey crew-neck T-shirt.',
 weddingCouple:'Bride in a lavender short-sleeve dress. Groom in a sage overshirt over a light neutral T-shirt.',
 receptionCouple:'Bride in a coral short-sleeve dress. Groom in a buttoned indigo shirt and dark trousers.',
 closingCouple:'Bride in a dusty rose crew-neck T-shirt. Groom in an open sage overshirt over a grey T-shirt.'
};

export function anbilOneClickPrompt(pose){
 const identities=pose.people.map((role,i)=>`Picture ${i+2} supplies the real ${role}'s identity. Both views on that character sheet show the same person. Draw the ${role} once, using that person's features at the scene angle.`);
 return [
  `Illustrate the customer's ${pose.people.join(' and ')} for the “${pose.label}” scene. Picture 1 is the studio guide to wardrobe, pose, crop, lighting and painterly 2D brushwork. Replace every studio person.`,
  ...identities,
  pose.people.length===2?'Use Picture 2 only for the bride on the left and Picture 3 only for the groom on the right. The two scene characters must retain their distinct faces.':'Draw a single character in the scene.',
  'Keep each customer recognisable through their face shape, eyes, brows, nose, mouth, hairline, hair texture and facial hair. Draw those features at the scene angle. Paint the face, ears, neck, chest, arms and hands of each person with that person’s own complexion and undertone under the same scene light. Use the same illustrated brushwork across the jaw and body. Avoid pasted photographic heads and the studio characters’ facial features or skin colour.',
  wardrobe[pose.slot]+' Keep the clothing exactly as painted in Picture 1 down to its neckline, sleeves and folds. All these garments are plain solid colours. Leave the fabric unpatterned. No embroidery, scarf, dupatta, strap or bag. Discard any customer clothing visible at the edge of a portrait.',
  pose.direction.replace('Use the enlarged drawing to compare each eye line.',''),
  'Keep head sizes, chin-to-collar distances, hands, props, crop and overlap as drawn. Return one complete illustrated layer with transparent pixels outside the artwork.'
 ].join('\n\n');
}

export async function oneClickPortraits(store,media){
 if(media.sceneGeneration.sheets)return Promise.all(media.sceneGeneration.sheets.map(async ref=>{
  const sheet=(await store.read('media/'+ref.id+'.json'))?.value;
  if(sheet?.owner!==media.owner||sheet.invitationId!==media.invitationId||sheet.characterSheet?.role!==ref.role||sheet.characterSheet.source!==ref.source||!sheet.cutoutKey)throw new HttpError(409,'The '+ref.role+' character sheet is unavailable.');
  return 'data:image/png;base64,'+(await store.bytes(sheet.cutoutKey)).toString('base64');
 }));
 return Promise.all(media.sceneGeneration.refs.map(async({role,id})=>{
  const photo=(await store.read('media/'+id+'.json'))?.value;
  if(photo?.owner!==media.owner||photo.invitationId!==media.invitationId||photo.kind!=='image'||photo.status!=='ready')throw new HttpError(409,'Choose a saved '+role+' photo for this invitation.');
  const portrait=sharp(await store.bytes(photo.key),{limitInputPixels:16000000}).rotate();
  const {autoOrient}=await portrait.metadata();
  // Tall phone portraits can give the customer's clothes more pixels than their face.
  // Keep already close or landscape photos intact. Never alter the uploaded original.
  const size=Math.min(1400,autoOrient.width);
  const fit=media.sceneUpload?.templateId!=='film-anbil-avan-v1'&&autoOrient.height>1.4*autoOrient.width
   ?{width:size,height:size,fit:'cover',position:sharp.strategy.attention}
   :{width:1400,height:1400,fit:'inside',withoutEnlargement:true};
  const bytes=await portrait.resize(fit).flatten({background:'white'}).jpeg({quality:92}).toBuffer();
  return 'data:image/jpeg;base64,'+bytes.toString('base64');
 }));
}
