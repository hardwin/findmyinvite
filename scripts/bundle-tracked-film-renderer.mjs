// Browser compositor used by the tracked-film sandbox overlay. Published under
// /assets so the personalise API can copy it into an older Wedding Bells snapshot.
import {mkdir,writeFile} from 'node:fs/promises';
import {build} from 'esbuild';
const html='<!doctype html><html><head><meta charset="utf-8"><link rel="icon" href="data:,"><title>Video compositor</title><style>html,body{margin:0;background:transparent}canvas{display:block;width:720px;height:1280px}</style></head><body><canvas id="film" width="720" height="1280"></canvas><script src="/tracked-film-render.js"></script></body></html>';
await mkdir('dist/assets/video-workers/tracked-film',{recursive:true});
await build({
 absWorkingDir:process.cwd(),
 bundle:true,
 entryPoints:['src/video/tracked-film-render-entry.ts'],
 format:'iife',
 outfile:'dist/assets/video-workers/tracked-film/render.js',
 platform:'browser',
 target:'es2022'
});
await writeFile('dist/assets/video-workers/tracked-film/index.html',html);
console.log('tracked-film-render');
