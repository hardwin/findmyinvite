export {weddingBellsCleanFrame as cleanFrame,weddingBellsLayerVisibility as layerVisibility} from './wedding-bells-video.mjs';
import {WEDDING_BELLS_DEFINITION,WEDDING_BELLS_OUTPUT,weddingBellsText} from './wedding-bells-video.mjs';
import {WEDDING_BELLS_CURRENT_VERSION} from './wedding-bells-version.mjs';
import {orangeTreeDefinition,orangeTreeText} from './under-the-orange-tree-video.mjs';
import {templeFilmDefinition,templeFilmText} from './temple-film-video.mjs';
import {jayaMangalamDefinition,jayaMangalamText} from './wedding-jaya-mangalam-video.mjs';

// Tracked films share the editor and export pipeline. A revision can pin a
// particular calibration or declare a fully clean plate with a visibility-only matte.
export const TRACKED_FILMS=[
 {definition:WEDDING_BELLS_DEFINITION,offer:'christmas',format:weddingBellsText,output:WEDDING_BELLS_OUTPUT,current:WEDDING_BELLS_CURRENT_VERSION,
  revisions:{1:{},2:{surfaces:'surfaces-tracked-v1.json',restoration:'tracked-visibility-v1.mp4'}}},
 {definition:orangeTreeDefinition,offer:'christmas',format:orangeTreeText,output:{width:720,height:1280,fps:30,frames:1125,duration:37.5},current:1,
  revisions:{1:{cleanPlate:true,surfaces:'surfaces-v1.json',background:'plate-v1.mp4'}}},
 {definition:templeFilmDefinition,offer:'christmas',format:templeFilmText,output:{width:720,height:1280,fps:24,frames:1307,duration:54.458},current:1,
  revisions:{1:{cleanPlate:true,surfaces:'surfaces-v1.json',background:'plate-v1.mp4'}}},
 {definition:jayaMangalamDefinition,offer:'standard',format:jayaMangalamText,output:{width:720,height:1280,fps:30,frames:936,duration:31.2},current:1,
  revisions:{1:{cleanPlate:true,surfaces:'surfaces-v1.json',background:'plate-v1.mp4'}}}
];
const registry=new Map(TRACKED_FILMS.map(film=>[film.definition.id,film]));
export const trackedFilm=id=>registry.get(id);
export const trackedFilmIds=Array.from(registry.keys());
export function assertTrackedMaster(m, released=false){
 const film=trackedFilm(m.id),revision=Number.isInteger(m.version)&&film?.revisions[m.version];
 if(!revision||Object.entries(film.output).some(([k,v])=>m.output?.[k]!==v))throw Error('Unsupported tracked film master.');
 const scenes=film.definition.form.steps.filter(s=>s.questions.length).map(s=>s.scene);
 if(!Array.isArray(m.scenes)||m.scenes.length!==scenes.length||m.scenes[0].start!==0||m.scenes.at(-1).end!==m.output.frames||
    m.scenes.some((s,i)=>s.id!==scenes[i]||!Number.isInteger(s.start)||!Number.isInteger(s.end)||s.start>=s.end||
     (i&&s.start!==m.scenes[i-1].end)||s.reviewFrame!==undefined&&(!Number.isInteger(s.reviewFrame)||s.reviewFrame<s.start||s.reviewFrame>=s.end)))
  throw Error('Invalid tracked film timeline.');
 if(m.cleanTextRanges!==undefined&&(!Array.isArray(m.cleanTextRanges)||m.cleanTextRanges.some((r,i)=>!Number.isInteger(r.start)||!Number.isInteger(r.end)||r.start<0||r.end>m.output.frames||r.start>=r.end||(i&&r.start<m.cleanTextRanges[i-1].end))))throw Error('Invalid text-free frame range.');
 if(revision.cleanPlate&&(m.cleanTextRanges?.length!==1||m.cleanTextRanges[0].start!==0||m.cleanTextRanges[0].end!==m.output.frames))throw Error('A complete text-free frame range is required.');
 const root='/assets/video-masters/'+m.id+'/';
 for(const id of ['background','surfaces','restoration']){
  if(!m.assets?.[id])throw Error('Missing tracked film asset.');
  if(revision[id]&&m.assets[id].path!==root+revision[id])throw Error('Unsupported tracked film revision.');
 }
 for(const a of Object.values(m.assets))if(!a.path?.startsWith(root)||!/^[-\w.]+$/.test(a.path.slice(root.length))||a.path.includes('..')||!/^[a-f0-9]{64}$/.test(a.sha256||''))throw Error('Invalid tracked film asset.');
 if(released&&(!m.release?.approved||m.release.rendererVersion!==m.rendererVersion||!['default','personalized'].every(k=>/^[a-f0-9]{64}$/.test(m.release?.proofs?.[k]||''))||!m.release.cloudVerified))throw Error(film.definition.name+' is still being prepared.');
 return m;
}
