export const likenessTraits='facial features, skin tone, natural build and proportions, hairline, hair texture and facial hair';

export const sceneAnatomyNegative='Negative prompt — avoid an elongated or stretched neck, a floating or undersized head, lowered shoulders, or an extra band of skin above the collar. Do not lengthen the neck to tilt the head or to make the couple’s faces meet.';

export function sceneStyleDirection(sample,roles=[]){
 return [
  `Match each person's pose and face direction in ${sample}: the same head turn, tilt, chin angle, expression and direction of gaze. Rebuild the customer's features at the angle of the drawn head. For each person, independently match the slope between the eyes, the nose direction and how much of each cheek is visible. Place each iris within its eyelids as in the drawing. A turned head can still look at the viewer. Keep screen left and screen right as drawn.`,
  `Anchor each head to its own shoulders as in ${sample}. Match the visible distance from the underside of the chin to the collar or collarbones relative to that person’s head height. Keep the jaw, neckline and shoulder tops in place while turning the face. Preserve any overlap that hides part of the neck.`,
  `Use ${sample} alone for every garment and accessory. Match the cut, fabric, colours, shoes, jewellery, earrings, glasses and flowers or ornaments in the hair, person by person. If an item is absent from the sample, leave it out even if it appears in a customer photo.`,
  roles.includes('bride')&&`If the bride’s hair in her uploaded photo is tied back, covered, or too little is visible to show the hairstyle, draw her hair exactly as it appears in ${sample}, including the part, volume, length and the shoulder it falls over. When the studio hair is worn loose, let it fall freely from the crown and temples; match its actual texture from roots to ends and leave out the tie from the upload. If the studio bride wears a braid, bun or another arranged style, reproduce that style instead. Change her hair only. Keep her own face shape, jaw, cheeks, eyebrows, eyes, nose, lips and complexion from her portrait.`,
  'Render the forehead without a bindi. Omit the bindi even when visible in a reference.'
 ].filter(Boolean).join(' ');
}

export const sceneStyleNegative=sceneAnatomyNegative+' Avoid reversed head tilts, a changed eye line or gaze target, and copying the pose, clothing, earrings, glasses or hair ornaments from a likeness photo.';

// These files are the existing replacement slots and original studio assets in the pinned masters.
const artwork={
 kondattam:{couple:'couple.png'},jannal:{bride:'bride.png',groom:'groom.png',couple:'couple.png'},
 kalyana:{couple:'couple.png'},oonjal:{bride:'c_bride.png',groom:'c_groom.png',swing:'c_swing_solo.png'},
 rajakumari:{child:'baby.jpg'},rajakumaran:{child:'blue/baby.jpg'},
 'were-next':{opening:'couple-opening.webp',reveal:'couple-reveal.webp'}
};
export function sceneReferencePath(definition,slot){
 if(definition?.id==='temple-v1'&&['groom','bride','couple'].includes(slot)||definition?.id==='kerala-christian-v1'&&['groom','bride'].includes(slot))return 'master:'+ (slot==='couple'?'closing':slot);
 const design=definition?.design,file=artwork[design]?.[slot];
 if(typeof file!=='string'||!definition.photoSlots?.some(p=>p.slot===slot))return null;
 return design==='were-next'?'/assets/video-scenes/were-next-v1/assets/'+file:'/assets/video-scenes/v1/web/'+design+'/page/assets/img/'+file;
}
