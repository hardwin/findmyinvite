export const MAAPLA_ID='film-oonjal-v1';
export const MAAPLA_ART_DIRECTION='Match the warm painted cartoon of Maapla Veetla Double okay: smooth skin, large almond eyes, clean outlines, Tamil wedding colours, and a real transparent background outside the figure.';

export const MAAPLA_PHOTO_SLOTS=Object.freeze([
 {slot:'bride',people:['bride'],label:'Bride',scene:'bride',
  wardrobe:'Bride in a red silk Kanjeevaram with a broad gold zari border and gold buttas, red short-sleeve blouse, gold temple jewellery (maang tikka with green stones, jhumkas, layered mango-leaf haram with a round pendant, stacked gold bangles). Long dark braid over her left shoulder with white jasmine. Keep these garments and jewels exactly.',
  direction:'Solo three-quarter portrait facing the viewer. Her left hand lifts to touch the jhumka at her left ear. Head tilts slightly toward screen left. Soft closed-mouth smile. Show her from the waist up. Keep the same crop, head size and pose as the Style sample.'},
 {slot:'groom',people:['groom'],label:'Groom',scene:'groom',
  wardrobe:'Groom in a cream silk shirt with rolled sleeves, cream veshti with a gold border, cream-and-gold angavastram over his left shoulder, thin gold chain, gold bracelet and wedding ring. He holds a round bouquet of red roses with white jasmine. Keep these clothes and the bouquet exactly.',
  direction:'Solo waist-up portrait facing the viewer. Both hands hold the rose bouquet at his chest. Warm open smile with a neat beard and moustache. Keep the same crop, head size and pose as the Style sample.'},
 {slot:'swing',people:['bride'],label:'Swing',scene:'swing',
  wardrobe:'Same bride as the portrait: red silk Kanjeevaram with gold zari, gold temple jewellery, jasmine braid. Barefoot, seated on the carved teak oonjal with two long gold chains hanging from the top of the canvas.',
  direction:'The bride sits on the wooden swing, body turned three-quarter toward screen left, chin resting on her right hand, looking up and screen left. Preserve the full-length swing: gold chains from the top edge, wooden seat and legs, her seated pose and the empty space above her. Keep the same tall canvas as the Style sample.'}
]);

export const MAAPLA_FIXED_WORDING=Object.freeze({
 fontSet:'classic',intro1:'MAPLA VEETLA OKAY!',intro2:'FEBRUARY LA',intro3:'KALYANAM',intro4:'PONNUKU VETKAM',
 brideKicker:'BRIDE',wonder1:'EPPADI IRUPPANO',wonder2:'ENAKKU VARAPORA',wonder3:'PURUSHAN',groomKicker:'GROOM',std:'Save the Date'
});

export function withMaaplaPhotos(definition){
 return {...definition,artDirection:MAAPLA_ART_DIRECTION,photoSlots:[...MAAPLA_PHOTO_SLOTS]};
}

export function maaplaUsesLayeredPhotos(master,photos){
 return master?.id===MAAPLA_ID&&master.version===3&&!!photos&&Object.keys(photos).length>0;
}

export function invitationSceneFrame(master,photos){
 return maaplaUsesLayeredPhotos(master,photos)?'/assets/video-scenes/v1/frame.html':(master?.sceneFrame||'/assets/video-scenes/v1/frame.html');
}

export function maaplaCompositorContent(master,content,photos){
 if(!maaplaUsesLayeredPhotos(master,photos))return content;
 return {...MAAPLA_FIXED_WORDING,...content};
}
