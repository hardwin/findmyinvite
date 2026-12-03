import test from 'node:test';
import assert from 'node:assert/strict';
import {validateTemplate1Input} from '../server/assembly-template1.mjs';
import {buildAssemblyChatTools,ASSEMBLY_CHAT_SYSTEM,ASSEMBLY_CHAT_MODEL} from '../server/assembly-chat-agent.mjs';
import {assertHttpUrl,buildMixPrompt} from '../server/assembly-image-mix.mjs';
import {HttpError} from '../server/core.mjs';

test('assembly chat system prompt covers Photographer Sell Path',()=>{
 assert.match(ASSEMBLY_CHAT_SYSTEM,/FindMyInvite/i);
 assert.match(ASSEMBLY_CHAT_SYSTEM,/digital (wedding )?invitation/i);
 assert.match(ASSEMBLY_CHAT_SYSTEM,/sales person|Sell Path/i);
 assert.match(ASSEMBLY_CHAT_SYSTEM,/lock_theme_pin/);
 assert.match(ASSEMBLY_CHAT_SYSTEM,/storyboard/i);
 assert.match(ASSEMBLY_CHAT_SYSTEM,/VIBE|display name/i);
 assert.match(ASSEMBLY_CHAT_SYSTEM,/Template 1|start_template1/i);
 assert.match(ASSEMBLY_CHAT_SYSTEM,/Hi/i);
 assert.match(ASSEMBLY_CHAT_SYSTEM,/flare_edit|lock_final_image|craft_storyboard_stills|craft_chapter_solos/i);
 assert.match(ASSEMBLY_CHAT_SYSTEM,/set_sell_stage|update_theme_search/i);
 assert.match(ASSEMBLY_CHAT_SYSTEM,/reveal hook|door|envelope/i);
 assert.match(ASSEMBLY_CHAT_SYSTEM,/CREATIVE LAW|Never ask again for a Pinterest/i);
 assert.match(ASSEMBLY_CHAT_MODEL,/grok/i);
 assert.doesNotMatch(ASSEMBLY_CHAT_SYSTEM,/Grok Assembly Coach/i);
});

test('formatAssemblyChatError maps xAI 403 credits to a clear top-up message',async()=>{
 const {formatAssemblyChatError}=await import('../server/assembly-chat-agent.mjs');
 assert.match(
  formatAssemblyChatError({
   statusCode:403,
   message:'Forbidden',
   data:{error:'Your team has either used all available credits or reached its monthly spending limit.'}
  }),
  /out of credits|console\.x\.ai/i
 );
 assert.match(
  formatAssemblyChatError({status:403,message:'Forbidden',statusText:'Forbidden'}),
  /out of credits|console\.x\.ai|403/i
 );
});

test('assemblyChatModel is xAI Grok only',async()=>{
 const {assemblyChatModel,resolveAssemblyChatProvider,ASSEMBLY_CHAT_PROVIDER}=await import('../server/assembly-chat-agent.mjs');
 assert.equal(ASSEMBLY_CHAT_PROVIDER,'xai');
 assert.equal(await resolveAssemblyChatProvider({XAI_API_KEY:'x'}),'xai');
 await assert.rejects(()=>resolveAssemblyChatProvider({}), (e)=>e.status===503);
 assert.ok(assemblyChatModel({XAI_API_KEY:'x',ASSEMBLY_CHAT_MODEL:'grok-test'}));
});

test('validateTemplate1Input accepts heroImageUrl without a pin',()=>{
 const input=validateTemplate1Input({
  heroImageUrl:'https://cdn.example.com/hero.jpg',
  displayName:'Golden Dusk',
  musicId:'vazhithunaiye'
 });
 assert.equal(input.heroImageUrl,'https://cdn.example.com/hero.jpg');
 assert.equal(input.pinUrl,'https://cdn.example.com/hero.jpg');
 assert.equal(input.displayName,'Golden Dusk');
});

test('validateTemplate1Input keeps pin provenance when hero is locked',()=>{
 const input=validateTemplate1Input({
  pinUrl:'https://pin.it/demo123',
  heroImageUrl:'https://cdn.example.com/locked.jpg',
  displayName:'Locked Vibe',
  musicId:'vazhithunaiye'
 });
 assert.equal(input.pinUrl,'https://pin.it/demo123');
 assert.equal(input.heroImageUrl,'https://cdn.example.com/locked.jpg');
});

test('validateTemplate1Input still requires an image source',()=>{
 assert.throws(
  ()=>validateTemplate1Input({displayName:'No Image',musicId:'vazhithunaiye'}),
  (error)=>error instanceof HttpError&&error.status===400
 );
});

test('buildAssemblyChatTools exposes the operator desk tools',()=>{
 const tools=buildAssemblyChatTools({});
 for(const name of [
  'resolve_pin',
  'upload_ref',
  'list_music',
  'list_parents',
  'mix_image',
  'flare_edit',
  'craft_storyboard_stills',
  'craft_chapter_solos',
  'propose_storyboard',
  'lock_storyboard',
  'save_invite_details',
  'lock_final_image',
  'start_template1',
  'get_job_status',
  'cancel_job',
  'retry_phase',
  'regen_opening_still',
  'approve_stills'
 ])assert.ok(tools[name],name);
});

test('mix helpers reject non-http URLs and build prompts',()=>{
 assert.throws(()=>assertHttpUrl('ftp://x','Pin'),HttpError);
 assert.match(buildMixPrompt({styleTwist:'more gold',refCount:2}),/gold/i);
 assert.match(buildMixPrompt({styleTwist:'more gold',refCount:2}),/2/);
});
