import {LOTUS_ID} from './lotus-courtyard-video.mjs';
import {trackedFilm} from './tracked-films.mjs';
import {ANBIL_AVAN_ID} from './anbil-avan-video.mjs';

export const isVersionedVideo=id=>!!trackedFilm(id)||id==='temple-v1'||id==='film-oonjal-v1'||id==='film-were-next-v1'||id===ANBIL_AVAN_ID||id===LOTUS_ID;
export function videoMasterVersion(id,value){
 if(id==='film-were-next-v1'){
  if(value!==1)throw Error('This We’re Next! version is unavailable.');
  return value;
 }
 if(id===LOTUS_ID){if(value!==1)throw Error('This Lotus Courtyard version is unavailable.');return value;}
 if(id===ANBIL_AVAN_ID){
  if(value!==1)throw Error('This Anbil Avan version is unavailable.');
  return value;
 }
 const film=trackedFilm(id);
 if(film){if(!Number.isInteger(value)||!film.revisions[value])throw Error('This '+film.definition.name+' version is unavailable.');return value;}
 if(id==='film-oonjal-v1'){
  if(![1,3].includes(value))throw Error('This Maapla Veetla Double okay :P version is unavailable.');
  return value;
 }
 if(id!=='temple-v1'||![1,2,3].includes(value))throw Error('This Temple Wedding version is unavailable.');
 return value;
}
// Unversioned saved invitations belong to their original public release.
export const videoDraftVersion=(id,payload)=>videoMasterVersion(id,payload?.masterVersion??1);
export function videoNewOrSavedVersion(id,payload){
 if(id==='film-were-next-v1'||id===ANBIL_AVAN_ID||id===LOTUS_ID)return videoDraftVersion(id,payload);
 if(trackedFilm(id))return payload?videoDraftVersion(id,payload):trackedFilm(id).current;
 if((id==='film-oonjal-v1'||id==='temple-v1')&&!payload)return 3;
 return payload?videoDraftVersion(id,payload):videoMasterVersion(id,2);
}
export function pinVideoMasterVersion(id,incoming,existing){
 const requested=id==='temple-v1'&&!existing&&incoming?.masterVersion===undefined
  ?videoNewOrSavedVersion(id,null):videoDraftVersion(id,incoming);
 if(existing&&requested!==videoDraftVersion(id,existing.payload)){
  const title=trackedFilm(id)?.definition.name||(id===LOTUS_ID?'Lotus Courtyard':id===ANBIL_AVAN_ID?'Anbil Avan':id==='film-were-next-v1'?'We’re Next!':id==='film-oonjal-v1'?'Maapla Veetla Double okay :P':'Temple Wedding');
  throw Error('This draft belongs to a different '+title+' version. Reload it before continuing.');
 }
 return requested;
}
