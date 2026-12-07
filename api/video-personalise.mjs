import {fail} from '../server/core.mjs';
export {uploadSignature} from '../server/video-upload-signature.mjs';
export const config={maxDuration:300,memory:1024};

// Enter the request before loading native image tools and the sandbox SDK.
// Public browsing/form configuration never imports those private workflows.
export default async function handler(req,res){
 try{
  const action=new URL(req.url,'https://findmyinvite.com').searchParams.get('action')||'template';
  const module=action==='templates'||action==='template'
   ?await import('../server/video-public-handler.mjs')
   :await import('../server/video-personalise-handler.mjs');
  return await module.default(req,res);
 }catch(error){fail(res,error);}
}
