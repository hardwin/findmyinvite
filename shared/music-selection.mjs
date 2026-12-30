import {trackedFilm} from './tracked-films.mjs';
import {ANBIL_AVAN_ID,ANBIL_AVAN_MUSIC_ID} from './anbil-avan-video.mjs';
import {ORANGE_TREE_ID,ORANGE_TREE_MUSIC_ID} from './under-the-orange-tree-video.mjs';
import {TEMPLE_FILM_ID,TEMPLE_FILM_MUSIC_ID} from './temple-film-video.mjs';
import {JAYA_MANGALAM_ID,JAYA_MANGALAM_MUSIC_ID} from './wedding-jaya-mangalam-video.mjs';
// Keep existing video drafts that stored `canon` playable after unifying the library.
export const canonicalMusicId=id=>id==='canon'?'canon-in-d':id;
export const oonjalRecordingId='3c57fe85-cc2a-48e8-ae42-4f6779efebf4';
export const usesOriginalOonjalAudio=(master,music)=>master?.id==='film-oonjal-v1'&&master.version===3&&music?.mode==='library'&&music.id===oonjalRecordingId;
export const usesOriginalWereNextAudio=(master,music)=>master?.id==='film-were-next-v1'&&master.version===1&&music?.mode==='library'&&music.id==='were-next-original';
export const usesOriginalLotusAudio=(master,music)=>master?.id==='film-lotus-courtyard-v1'&&master.version===1&&music?.mode==='library'&&music.id==='lotus-courtyard-original';
// Both 35.04 s mixes are pre-mastered. Older render jobs can pin the posted recording.
export const usesOriginalAnbilAvanAudio=(master,music)=>master?.id===ANBIL_AVAN_ID&&master.version===1&&music?.mode==='library'&&[ANBIL_AVAN_MUSIC_ID,'mazhavillaye-posted-v1'].includes(music.id);
export const usesOriginalWeddingBellsAudio=(master,music,templateId)=>(master?.id||templateId)==='wedding-bells-v1'&&music?.mode==='library'&&music.id==='wedding-bells-original';
export const usesOriginalOrangeTreeAudio=(master,music,templateId)=>(master?.id||templateId)===ORANGE_TREE_ID&&(!master||master.version===1)&&music?.mode==='library'&&music.id===ORANGE_TREE_MUSIC_ID;
export const usesOriginalTempleFilmAudio=(master,music,templateId)=>(master?.id||templateId)===TEMPLE_FILM_ID&&(!master||master.version===1)&&music?.mode==='library'&&music.id===TEMPLE_FILM_MUSIC_ID;
export const usesOriginalJayaMangalamAudio=(master,music,templateId)=>(master?.id||templateId)===JAYA_MANGALAM_ID&&(!master||master.version===1)&&music?.mode==='library'&&music.id===JAYA_MANGALAM_MUSIC_ID;
export function usesOriginalTrackedAudio(master,music,templateId){
 if(usesOriginalWeddingBellsAudio(master,music,templateId))return true;
 if(usesOriginalJayaMangalamAudio(master,music,templateId))return true;
 const film=trackedFilm(master?.id||templateId),locked=film?.definition.lockedMusic;
 return locked?.mode==='library'&&music?.mode==='library'&&music.id===locked.id&&
  (!master||(Number.isInteger(master.version)&&!!film.revisions[master.version]));
}
export const usesOriginalInvitationAudio=(master,music,templateId)=>usesOriginalOonjalAudio(master,music)||usesOriginalWereNextAudio(master,music)||usesOriginalAnbilAvanAudio(master,music)||usesOriginalLotusAudio(master,music)||usesOriginalTrackedAudio(master,music,templateId);
export const validMusicId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9-]{2,63}$/.test(id)&&!['constructor','prototype','__proto__'].includes(id);
export const libraryMusicUrl=id=>'/api/music?id='+encodeURIComponent(canonicalMusicId(id));
// These original previews have no background recording (Bells retains its interactive bell).
export const defaultWebsiteMusicId=id=>['christian-bells','theeram','thiruvarul'].includes(id)?'':['ivory-lace','stained-glass','royal'].includes(id)?'canon-in-d':'heartwarming';
