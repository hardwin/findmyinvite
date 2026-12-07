export const likenessTraits='facial features, skin tone, natural build and proportions';

export const sceneAnatomyNegative='Negative prompt — avoid an elongated or stretched neck, a floating or undersized head, lowered shoulders, or an extra band of skin above the collar. Do not lengthen the neck to tilt the head or to make the couple’s faces meet.';

export function sceneStyleDirection(sample,roles){
 return [
  `Match each person's pose and face direction in ${sample}: the same head turn, tilt, chin angle, expression and direction of gaze. Rebuild the customer's features at the angle of the drawn head. For each person, independently match the slope between the eyes, the nose direction and how much of each cheek is visible. Place each iris within its eyelids as in the drawing. A turned head can still look at the viewer. Keep screen left and screen right as drawn.`,
  `Trace the two pupils of each person to their gaze target in ${sample}. In mutual eye contact, aim both of each person's pupils at the other person's eyes, including the vertical offset. For a viewer-facing gaze, look into the camera. Follow the individual target shown in this scene.`,
  roles.includes('bride')&&`Preserve the bride's entire hairstyle from ${sample}: its part, volume, waves or straight texture, loose strands, length, silhouette and the shoulder it falls across. Keep the studio hair even when her upload has tied, covered or invisible hair. Change her facial likeness inside that hairstyle.`,
  roles.includes('child')&&"Preserve the child’s natural hair, age and facial proportions from the identity reference.",
  roles.includes('groom')&&"Use the groom's haircut, hairline, hair texture and facial hair from his own identity reference, drawn at the studio head angle.",
  'Begin with clean forehead and hair part on every person. Reproduce only marks explicitly visible on that same person in the studio artwork. Never transfer a bindi, tilak, kumkum, vibhuti or other forehead mark from a customer photo. Use only the earrings, flowers, clips, pins, jewellery and other accessories actually shown on that person in the studio.',
  `Anchor each head to its own shoulders as in ${sample}. Match the visible distance from the underside of the chin to the collar or collarbones relative to that person’s head height. Keep the jaw, neckline and shoulder tops in place while turning the face. Preserve any overlap that hides part of the neck.`,
  `Use ${sample} alone for every garment and accessory. Match the cut, fabric, colours, shoes, jewellery, earrings, glasses and flowers or ornaments in the hair, person by person. If an item is absent from the sample, leave it out even if it appears in a customer photo.`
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
