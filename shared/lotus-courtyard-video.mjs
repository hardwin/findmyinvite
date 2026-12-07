// Approved revision 5. A new design has its own immutable renderer and asset index.
export const LOTUS_ID='film-lotus-courtyard-v1';
export const LOTUS_PROFILE='courtyard-3d-v1';
export const LOTUS_FRAME='/assets/video-scenes/lotus-courtyard-v1/frame.html';
export const LOTUS_MUSIC_ID='lotus-courtyard-original';
export const LOTUS_OUTPUT=Object.freeze({width:1080,height:1920,fps:30,frames:469,duration:469/30});
export const LOTUS_EXAMPLE=Object.freeze({bride:'Nandini',groom:'Karthik',weddingDate:'2027-02-22',weddingTime:'09:30',weddingVenue:'ITC Grand Chola',city:'Chennai, Tamil Nadu'});
export const LOTUS_MUSIC=Object.freeze({mode:'library',id:LOTUS_MUSIC_ID});
const q=(path,label,maxLength,type='text',scene)=>({path,label,maxLength,type,required:true,...(scene?{scene}:{})});
export const LOTUS_DEFINITION={
 id:LOTUS_ID,design:'lotus-courtyard',name:'Lotus Courtyard',collection:'INVITATION VIDEOS',
 artDirection:'Match the dimensional character rendering, soft light and silk fabric of the Lotus Courtyard studio scene.',
 description:'A garden reveal, a joyful lift, and your forever. Illustrated wedding invitation.',filename:'lotus-courtyard-invitation.mp4',kind:'page',duration:LOTUS_OUTPUT.duration,
 form:{version:1,title:'Personalise Lotus Courtyard',steps:[
  {id:'couple',title:'The couple',scene:'bride',questions:[q('bride','Bride’s name',26,'text','bride'),q('groom','Groom’s name',26,'text','groom')]},
  {id:'wedding',title:'Wedding details',scene:'wedding',questions:[q('weddingDate','Wedding date',10,'date'),q('weddingTime','Wedding starts',5,'time'),q('weddingVenue','Wedding venue',48),q('city','City / location',48)]},
  {id:'characters',title:'Photos',scene:'couple',questions:[]},
  {id:'review',title:'Review & download',questions:[]}
 ]},
 defaults:{...Object.fromEntries(Object.keys(LOTUS_EXAMPLE).map(k=>[k,''])),photos:{},music:LOTUS_MUSIC},
 example:{...LOTUS_EXAMPLE,photos:{},music:LOTUS_MUSIC},
 fieldScene:{bride:'bride',groom:'groom',weddingDate:'wedding',weddingTime:'wedding',weddingVenue:'wedding',city:'wedding'},
 photoSlots:[{slot:'couple',label:'The two of you',scene:'couple',mode:'prepared',alignment:'reference',minSilhouette:.6,reference:'/assets/video-scenes/lotus-courtyard-v1/assets/couple-style.png',faceDetail:[.12,.02,.49,.24],
 direction:'Keep the groom on the left lifting the bride on the right at exactly the same height. Their faces look into each other’s eyes. Preserve the green kurta, pink silk sari, long loose hair with a cheek-side curl, long flying pallu, lifted legs, hands, proportions and full canvas placement. No kumkum or forehead mark. Keep all non-face pixels aligned to the style sample: the pallu and hair are animated at their existing positions.'}],
 lockedMusic:LOTUS_MUSIC,musicLabel:'Lotus Courtyard · Original soundtrack'
};
export function isLotusMaster(m){return m?.id===LOTUS_ID&&m.version===1&&m.rendererVersion==='scene-film-v1'&&m.renderProfile===LOTUS_PROFILE&&m.sceneDesign==='lotus-courtyard'&&m.sceneFrame===LOTUS_FRAME&&Object.entries(LOTUS_OUTPUT).every(([k,v])=>m.output?.[k]===v)&&/^[a-f0-9]{64}$/.test(m.source?.audioSha256||'')&&JSON.stringify(m.scenes?.map(s=>[s.id,s.start,s.end]))===JSON.stringify([['opening',0,127],['bride',127,161],['groom',161,195],['couple',195,240],['wedding',240,469]]);}
