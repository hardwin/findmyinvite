import {readFile,writeFile,readdir,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {LOTUS_ID,LOTUS_PROFILE,LOTUS_FRAME,LOTUS_OUTPUT} from '../shared/lotus-courtyard-video.mjs';
import {CHAPTERS} from '../public/assets/video-scenes/lotus-courtyard-v1/content.js';
const digest=b=>createHash('sha256').update(b).digest('hex'),base='public/assets/video-scenes/lotus-courtyard-v1',out='public/assets/video-masters/'+LOTUS_ID;
const files={};async function scan(dir){for(const d of await readdir(dir,{withFileTypes:true})){const p=dir+'/'+d.name;if(d.isDirectory())await scan(p);else files[p.slice(6)]=digest(await readFile(p));}}await scan(base);
const schema='public/assets/video-scenes/v1/editor/details-lotus-courtyard.js';files[schema.slice(6)]=digest(await readFile(schema));await mkdir(out,{recursive:true});
const bytes=JSON.stringify({profile:LOTUS_PROFILE,files},null,2)+'\n';await writeFile(out+'/asset-index.json',bytes);
const master={id:LOTUS_ID,version:1,rendererVersion:'scene-film-v1',renderProfile:LOTUS_PROFILE,sceneDesign:'lotus-courtyard',kind:'page',sceneFrame:LOTUS_FRAME,output:LOTUS_OUTPUT,
 scenes:CHAPTERS.map(c=>({id:c.id,name:c.label,start:Math.round(c.loop[0]*30),end:Math.round(c.loop[1]*30),reviewFrame:Math.round(c.show*30),layers:[]})),
 assets:{sceneBundle:{path:'/assets/video-masters/'+LOTUS_ID+'/asset-index.json',sha256:digest(bytes)}},
 source:{approvedVideoSha256:'95db9f6ec8a2add4a8d2d69af6b117eac718d82432b9dd71206c3fdaeb1b80d3',audioSha256:digest(await readFile('public/assets/music-library/lotus-courtyard-original.m4a'))},
 release:{approved:false,rendererVersion:'scene-film-v1',cloudVerified:false,proofs:{}},
 catalog:{poster:'../../catalog-previews/lotus-courtyard-v1/poster-640.webp',posters:Object.fromEntries([320,640,960].map(w=>[w,'../../catalog-previews/lotus-courtyard-v1/poster-'+w+'.webp'])),preview:'../../catalog-previews/lotus-courtyard-v1/preview.mp4'}};
for(const name of ['manifest.json','manifest-v1.json'])await writeFile(out+'/'+name,JSON.stringify(master,null,2)+'\n');console.log('Locked',Object.keys(files).length,'files',master.assets.sceneBundle.sha256);
