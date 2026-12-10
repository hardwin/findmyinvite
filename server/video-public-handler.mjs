import {method,respond,fail} from './core.mjs';
import {trackedFilm} from '../shared/tracked-films.mjs';
import {videoPublicCatalog} from './video-public-catalog.mjs';
import {withCatalogIdentity} from './catalog-identity.mjs';
import {operator} from './template-cms.mjs';
import {requireVideoVisibility} from './video-visibility.mjs';
import {videoConfig} from './video-personalise.mjs';
import {videoPrice} from './video-payments.mjs';
import {DEFAULT_PUBLIC_VIDEO_ID} from '../shared/video-visibility.mjs';
import {isVersionedVideo,videoMasterVersion} from '../shared/video-master-version.mjs';

export default async function handler(req,res){try{
 method(req,['GET']);
 const q=new URL(req.url,'https://findmyinvite.com').searchParams,action=q.get('action')||'template';
 if(action==='templates'){
  const includeHidden=q.get('includeHidden')==='1';if(includeHidden)await operator(req);
  const {templates,musicUnavailable}=await videoPublicCatalog({includeHidden});
  res.setHeader('Cache-Control',includeHidden?'private, no-store':musicUnavailable?'no-store':'public, max-age=0, must-revalidate, s-maxage=60');
  if(includeHidden)res.setHeader('Vary','Cookie, Authorization');
  res.setHeader('X-Content-Type-Options','nosniff');return res.status(200).json({templates});
 }
 const templateId=q.get('template')||DEFAULT_PUBLIC_VIDEO_ID;
 let assistance={};
 if(req.headers['x-fmi-assist']){
  const [{videoActor},{videoStore}]=await Promise.all([import('./video-assistance.mjs'),import('./video-personalise-store.mjs')]);
  assistance={user:await videoActor(req,'video',action,{store:videoStore()})};
 }
 await requireVideoVisibility(req,templateId,q.get('invitationId'),assistance);
 const requested=q.get('masterVersion');
 const version=isVersionedVideo(templateId)&&(requested||templateId!=='film-oonjal-v1')
  ?videoMasterVersion(templateId,Number(requested||(trackedFilm(templateId)||['film-were-next-v1','film-anbil-avan-v1','film-lotus-courtyard-v1'].includes(templateId)?1:3))):undefined;
 const config=await videoConfig(process.env,templateId,undefined,version);
 return respond(res,200,{...(await withCatalogIdentity([config],'video'))[0],price:videoPrice(process.env,templateId)});
}catch(error){fail(res,error);}}
