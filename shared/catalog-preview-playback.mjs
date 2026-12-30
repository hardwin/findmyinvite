import {trackedFilm} from './tracked-films.mjs';
import {JAYA_MANGALAM_ID} from './wedding-jaya-mangalam-video.mjs';

// Each mobile encode belongs to one approved cut, including its soundtrack.
const mobilePreviews = new Map([
 ['/assets/video-masters/wedding-bells-v1/catalog-preview-tracked-v1.mp4', 'wedding-bells'],
 ['/assets/catalog-previews/oonjal-v3-r2/film-oonjal-v1.mp4', 'maapla'],
 ['/assets/catalog-previews/were-next-v1/preview.mp4', 'were-next'],
 ['/assets/catalog-previews/anbil-avan-v1/preview-reception-shoulder-v1.mp4', 'anbil-avan'],
 ['/assets/catalog-previews/lotus-courtyard-v1/preview.mp4','lotus-courtyard'],
]);
export function catalogPreviewPlayback(id,preview,music){
 if(id==='wedding-bells-v1'&&music?.id!=='wedding-bells-original')
  return {preview:'/assets/video-masters/wedding-bells-v1/catalog-preview-tracked-silent-v1.mp4',embeddedMusic:false};
 // Preview MP4 keeps the approved SFX. Mute it and overlay the CMS soundtrack.
 if(id===JAYA_MANGALAM_ID)return {preview,embeddedMusic:false,mutePreviewAudio:true};
 const embeddedMusic=trackedFilm(id)?.definition.lockedMusic?.mode==='library'||
  ['wedding-bells-v1','film-oonjal-v1','film-were-next-v1','film-anbil-avan-v1','film-lotus-courtyard-v1'].includes(id);
 const mobile=embeddedMusic&&mobilePreviews.get(preview);
 return {preview,embeddedMusic,...(mobile?{mobilePreview:'/assets/catalog-previews/mobile-v1/'+mobile+'.mp4'}:{})};
}
