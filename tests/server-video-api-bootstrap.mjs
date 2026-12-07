import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';

test('cold public catalog and form requests do not load image generation or render workers',()=>{
 const script=`
  import assert from 'node:assert/strict';
  import {registerHooks} from 'node:module';
  registerHooks({resolve(specifier,context,next){
   assert.ok(!['sharp','@vercel/sandbox'].includes(specifier),'Public route loaded '+specifier);
   assert.ok(!/video-(personalise-handler|photo-cutout|one-click|personalise-cloud)\\.mjs$/.test(specifier),'Public route loaded '+specifier);
   return next(specifier,context);
  }});
  Object.assign(process.env,{SUPABASE_URL:'https://bootstrap.test',SUPABASE_SERVICE_ROLE_KEY:'test-only',RATE_LIMIT_SECRET:'test-only'.repeat(8),VIDEO_LOCAL_STORE:'1',VIDEO_PERSONALISE_ENABLED:'1'});
  delete process.env.VERCEL; delete process.env.FMI_OWNER_LOCAL;
  globalThis.fetch=async input=>{
   const url=new URL(input);assert.equal(url.origin,'https://bootstrap.test');
   return new Response('[]',{status:200,headers:{'Content-Type':'application/json'}});
  };
  const {default:handler}=await import('./api/video-personalise.mjs');
  for(const path of ['/?action=templates','/?template=film-lotus-courtyard-v1']){
   let status,payload;const headers={};
   await handler({url:path,method:'GET',headers:{}},{setHeader:(k,v)=>headers[k]=v,status(code){status=code;return this;},json(body){payload=body;}});
   assert.equal(status,200);
   if(path.includes('action'))assert.ok(payload.templates.some(t=>t.id==='film-lotus-courtyard-v1'));
   else {assert.equal(payload.id,'film-lotus-courtyard-v1');assert.equal(payload.master.version,1);assert.equal(headers['Cache-Control'],'no-store');}
  }
 `;
 execFileSync(process.execPath,['--preserve-symlinks','--input-type=module','-e',script],{cwd:new URL('../',import.meta.url),stdio:'pipe'});
});
