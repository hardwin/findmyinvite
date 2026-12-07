// Anbil Avan: the owner-approved v8 layered 2D film. It stays hidden from the
// public catalogue until its release evidence is qualified (see video-visibility).
// Standalone on purpose: the catalogue, normaliser and version modules import it.
const freeze=value=>{if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;};

export const ANBIL_AVAN_ID='film-anbil-avan-v1';
export const ANBIL_AVAN_DESIGN='anbil-avan';
export const ANBIL_AVAN_VERSION=1;
export const ANBIL_AVAN_RENDER_PROFILE='layered-2d-v1';
export const ANBIL_AVAN_SCENE_FRAME='/assets/video-scenes/anbil-avan-v1/frame.html';
export const ANBIL_AVAN_MUSIC_ID='anbil-avan-original';
// The excerpt is already cropped, gain-matched and faded from the approved film.
// Preview and export must play it once at unity gain: no second fade or loop.
export const ANBIL_AVAN_MUSIC=freeze({mode:'library',id:ANBIL_AVAN_MUSIC_ID});
export const ANBIL_AVAN_OUTPUT=freeze({width:720,height:1280,fps:25,frames:876,duration:35.04});
export const ANBIL_AVAN_CUTS=freeze([0,68,152,236,303,387,454,606,758,876]);
export const ANBIL_AVAN_SCENES=freeze(['opening','celebration','meetBride','bride','meetGroom','groom','wedding','reception','invitation']);
export const ANBIL_AVAN_FIELDS=freeze(['bride','groom','weddingDate','weddingTime','weddingVenue','receptionDate','receptionTime','receptionVenue']);
// A released artwork update uses the renderer's existing prepared layer slot.
export const ANBIL_AVAN_DEFAULT_ART=freeze({receptionCouple:{
 path:'/assets/video-scenes/anbil-avan-v1/assets/reception-shoulder_cutout-211864fad1da.webp',
 sha256:'211864fad1dab6c5e625f27539cf54d2c80d73c16e6f8639d167595ceaafaf16',width:1122,height:1402
}});
export const ANBIL_AVAN_PREVIEW='/assets/catalog-previews/anbil-avan-v1/preview-reception-shoulder-v1.mp4';
// Dates are event-local ISO dates and times are HH:MM, never browser timestamps.
export const ANBIL_AVAN_EXAMPLE=freeze({bride:'Priya',groom:'Arun',weddingDate:'2026-12-10',weddingTime:'08:00',weddingVenue:'Manipal',receptionDate:'2026-12-09',receptionTime:'18:00',receptionVenue:'Manipal'});

// One shared character profile: two reusable identity references (bride, groom)
// and nine approved poses. Pose artwork paths/hashes are the runtime inventory in
// /assets/video-scenes/anbil-avan-v1/character-poses.json (Codex-owned, hash-locked
// through the master asset index). Every pose is a {mode:'prepared'} photo slot.
export const ANBIL_AVAN_CHARACTER_PROFILE=freeze({
 id:'anbil-avan-2d-v1',
 style:'strict-2d-modern',
 identities:['bride','groom'],
 // Approved solo art used as the style anchor for each identity reference.
 identityStyle:{bride:'bridePortrait',groom:'groomPortrait'},
 inventory:'/assets/video-scenes/anbil-avan-v1/character-poses.json',
 // minSilhouette: alpha-mask agreement (IoU) with the approved pose after placement.
 // Provisional quality gates; tune only from real provider proofs.
 poses:[
  {slot:'openingCouple',scene:'opening',people:['bride','groom'],label:'Opening couple',
   faceDetail:[.21,.14,.53,.35],
   wardrobe:'Bride in a dusty rose square-neck dress. Groom in an open dark teal overshirt over a grey crew-neck T-shirt. Keep these solid colours plain and omit embroidery, scarves, straps and bags.',
   direction:'Bride in rose on screen left: her chin lifts and points screen right. The pupil on screen right sits higher than the pupil on screen left by about one quarter of the distance between them. Both eyes look out toward the viewer. Show her small plain gold hoop. Groom in teal, higher on screen right: his crown leans screen left toward her, his chin is raised and his pupils look out toward the viewer. His eye line also rises toward screen right. His eyes and brows are uncovered; he wears no glasses. Give both their drawn, tooth-showing smiles. Keep the original neck lengths and shoulder overlap. On the original canvas, measured from the top left, the pupil centres are approximately (35%,36%) and (44%,34%) for the bride, and (53%,22%) and (62%,20%) for the groom. Use the enlarged drawing to compare each eye line.',minSilhouette:.6},
  {slot:'heartCouple',scene:'celebration',people:['bride','groom'],label:'Shared heart',
   faceDetail:[.21,.11,.53,.35],
   wardrobe:'Bride in a dusty rose short-sleeve dress. Groom in an open muted blue overshirt over a grey T-shirt. Keep these solid colours plain and omit embroidery, scarves, straps and bags.',
   direction:'Keep the bride on the left and groom on the right, turned toward each other in three-quarter view. The bride lifts her chin and looks up and screen right into his eyes. The groom lowers his chin and looks down and screen left into her eyes. Their eyes meet above the complete heart made by their fingers.',minSilhouette:.6},
  {slot:'umbrellaBride',scene:'meetBride',people:['bride'],label:'Bride with umbrella',
   wardrobe:'Bride in a plain olive-green short-sleeve dress with a gathered waist, holding the yellow umbrella. Keep these solid colours plain and omit embroidery, scarves, straps and bags.',
   direction:'Keep the solo bride facing the viewer beneath the open yellow umbrella. Retain the tilt of the canopy and the position of her hand wrapped around the shaft.',minSilhouette:.6},
  {slot:'bridePortrait',scene:'bride',people:['bride'],label:'Bride portrait',
   wardrobe:'Bride in a pale yellow short-sleeve high-neck top. Keep these solid colours plain and omit embroidery, scarves, straps and bags.',
   direction:'Keep the solo bride in pale yellow facing the viewer, with her relaxed shoulders and long hair falling over the shoulder on screen left.',minSilhouette:.6},
  {slot:'groomPrint',scene:'meetGroom',people:['groom'],label:'Groom photo print',
   wardrobe:'Groom in an open muted blue overshirt with rolled sleeves over a light grey crew-neck T-shirt. Keep the printed portrait and its paper border. Keep these solid colours plain and omit embroidery, scarves, straps and bags.',
   direction:'Inside the photographic print the groom faces the viewer, one hand at his hip, the other arm down. Preserve the white paper border and the full original crop.',minSilhouette:.8,print:true},
  {slot:'groomPortrait',scene:'groom',people:['groom'],label:'Groom portrait',
   wardrobe:'Groom in an open dark teal overshirt with rolled sleeves over a grey crew-neck T-shirt. Keep these solid colours plain and omit embroidery, scarves, straps and bags.',
   direction:'The solo groom in the open teal shirt faces the viewer. Keep his slight head tilt, smile, shoulder line and the jacket silhouette.',minSilhouette:.6},
  {slot:'weddingCouple',scene:'wedding',people:['bride','groom'],label:'Wedding couple',
   faceDetail:[.17,.10,.65,.34],
   wardrobe:'Bride in a lavender short-sleeve dress. Groom in a sage overshirt over a light neutral T-shirt. Keep these solid colours plain and omit embroidery, scarves, straps and bags.',
   direction:'The bride in lavender stands on the left, her hand on the groom’s arm. Her nose turns screen right and her eyes lift toward his face. He turns screen left and drops his gaze toward her eyes. Preserve the difference between their eye heights and both three-quarter profiles.',minSilhouette:.6},
  {slot:'receptionCouple',scene:'reception',people:['bride','groom'],label:'Reception couple',
   faceDetail:[.15,.06,.64,.34],
   wardrobe:'Bride in a coral short-sleeve dress. Groom in a buttoned indigo shirt and dark trousers. Keep these solid colours plain and omit embroidery, scarves, straps and bags.',
   direction:'The bride on the left stands upright in her coral dress. Her inside arm reaches naturally up and her relaxed hand rests on the near shoulder of the groom in indigo. Her outside arm hangs down. Keep the visible wrist and fingers where they meet his shoulder. She raises her chin and looks up and screen right at him. He bows his head and looks down and screen left at her. Preserve the open space between their smiling faces.',minSilhouette:.6},
  {slot:'closingCouple',scene:'invitation',people:['bride','groom'],label:'Closing couple',
   faceDetail:[.18,.09,.56,.39],
   wardrobe:'Bride in a dusty rose crew-neck T-shirt. Groom in an open sage overshirt over a grey T-shirt. Keep these solid colours plain and omit embroidery, scarves, straps and bags.',
   direction:'The bride in rose is in front on the left, with the taller groom in sage behind her right shoulder. Both smile at the viewer. Her eye line rises slightly toward screen right. His face is more upright and almost straight on. Keep this scene’s head angles and overlapping shoulders.',minSilhouette:.6}
 ]
});
export const ANBIL_AVAN_POSE_SLOTS=freeze(ANBIL_AVAN_CHARACTER_PROFILE.poses.map(p=>p.slot));
/** Poses that must be regenerated when one identity changes (solo and joint scenes). */
export const posesForIdentity=identity=>ANBIL_AVAN_CHARACTER_PROFILE.poses.filter(p=>p.people.includes(identity)).map(p=>p.slot);

const question=(path,label,maxLength,type='text',scene)=>({path,label,type,required:true,maxLength,...(scene?{scene}:{})});
export const ANBIL_AVAN_DEFINITION=freeze({
 id:ANBIL_AVAN_ID,design:ANBIL_AVAN_DESIGN,name:'Anbil Avan',collection:'INVITATION VIDEOS',
 artDirection:'Use the soft painterly 2D brushwork of the Anbil Avan studio scene throughout the figures.',
 description:'Your illustrated love story, with your names, wedding and reception.',filename:'anbil-avan-invitation.mp4',
 form:{version:1,title:'Personalise Anbil Avan',steps:[
  {id:'couple',title:'The couple',scene:'bride',questions:[question('bride','Bride’s name',32,'text','bride'),question('groom','Groom’s name',32,'text','groom')]},
  {id:'wedding',title:'Wedding',scene:'wedding',questions:[question('weddingDate','Wedding date',10,'date'),question('weddingTime','Wedding starts',5,'time'),question('weddingVenue','Wedding venue',60)]},
  {id:'reception',title:'Reception',scene:'reception',questions:[question('receptionDate','Reception date',10,'date'),question('receptionTime','Reception starts',5,'time'),question('receptionVenue','Reception venue',60)]},
  // Two photos -> one approved character set; or the original illustrations, chosen explicitly.
  {id:'characters',title:'Photos',scene:'opening',questions:[]},
  {id:'review',title:'Review & download',questions:[]}
 ]},
 defaults:{...Object.fromEntries(ANBIL_AVAN_FIELDS.map(key=>[key,''])),photos:{},music:ANBIL_AVAN_MUSIC},
 example:{...ANBIL_AVAN_EXAMPLE,photos:{},music:ANBIL_AVAN_MUSIC},
 fieldScene:{bride:'bride',groom:'groom',weddingDate:'wedding',weddingTime:'wedding',weddingVenue:'wedding',receptionDate:'reception',receptionTime:'reception',receptionVenue:'reception'},
 // Nine server-prepared character layers; never raw customer uploads.
 photoSlots:ANBIL_AVAN_CHARACTER_PROFILE.poses.map(({slot,label,scene})=>({slot,label,scene,mode:'prepared'})),
 characterProfile:ANBIL_AVAN_CHARACTER_PROFILE,
 lockedMusic:ANBIL_AVAN_MUSIC,musicLabel:'Original Anbil Avan soundtrack',
 duration:ANBIL_AVAN_OUTPUT.duration,kind:'page'
});

/** Exact approved timeline/profile binding for raw or scene-prepared masters. */
export function isAnbilAvanMaster(m){
 const o=m?.output;
 return m?.id===ANBIL_AVAN_ID&&m.version===ANBIL_AVAN_VERSION&&m.rendererVersion==='scene-film-v1'&&m.renderProfile===ANBIL_AVAN_RENDER_PROFILE
  &&m.sceneDesign===ANBIL_AVAN_DESIGN&&m.sceneFrame===ANBIL_AVAN_SCENE_FRAME&&!!o&&Object.entries(ANBIL_AVAN_OUTPUT).every(([key,value])=>o[key]===value)
  &&Array.isArray(m.scenes)&&m.scenes.length===ANBIL_AVAN_SCENES.length&&m.scenes.every((s,i)=>s?.id===ANBIL_AVAN_SCENES[i]&&s.start===ANBIL_AVAN_CUTS[i]&&s.end===ANBIL_AVAN_CUTS[i+1])
  &&/^[a-f0-9]{64}$/.test(m.source?.audioSha256||'');
}
