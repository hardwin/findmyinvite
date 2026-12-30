import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {TRACKED_FILMS} from '../shared/tracked-films.mjs';
import {portraitSources} from '../src/video/tracked-portraits.mjs';
import {loadVideoMaster} from '../server/video-personalise.mjs';

const overlaps=(x,y)=>x.start<y.start+y.frames.length&&y.start<x.start+x.frames.length;
const custom={mode:'cutout',url:'blob:private-portrait'};
for(const {definition,output,current} of TRACKED_FILMS.filter(f=>f.definition.photoSlots?.length)){
 test(definition.name+' registers every portrait against its own scene and restores adjacent originals',async()=>{
  const master=await loadVideoMaster(definition.id,current);
  assert.equal(master.assets.personal.kind,'video');
  const data=JSON.parse(await readFile(new URL('../public'+master.assets.portraits.path,import.meta.url)));
  assert.deepEqual(data.slots.map(s=>s.slot),definition.photoSlots.map(s=>s.slot));
  for(const track of data.slots){
   const scene=definition.photoSlots.find(s=>s.slot===track.slot);
   assert.equal(track.reference,scene.reference);
   const review=master.scenes.find(s=>s.id===scene.scene).reviewFrame;
   const pose=track.frames[review-track.start];
   assert(pose.opacity>.95&&pose.blur<1.5);
   const inputs=portraitSources(data,definition,{[scene.slot]:custom},output);
   assert.deepEqual(inputs.map(x=>x.track.slot),data.slots.filter(t=>overlaps(track,t)).map(t=>t.slot));
   assert.equal(inputs.filter(x=>x.custom).length,1);
   for(const {track:t,src} of inputs)assert.equal(src,t===track?custom.url:t.reference);
  }
  const all=Object.fromEntries(data.slots.map(t=>[t.slot,custom]));
  assert.ok(portraitSources(data,definition,all,output).every(x=>x.custom));
  assert.throws(()=>portraitSources(data,definition,{other:custom},output));
  assert.throws(()=>portraitSources(data,definition,{...all,[data.slots[0].slot]:{...custom,mode:'frame'}},output));
  data.slots[0].frames[0].xy[0]=NaN;
  assert.throws(()=>portraitSources(data,definition,all,output));
 });
}
