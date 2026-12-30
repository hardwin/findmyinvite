import {copyFile, mkdir, mkdtemp, readFile, rm, symlink, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {command, verifyVideo} from './render-personalized-video.mjs';

export async function prepareAuthoredArt({definition, content, photos, source, destination}) {
  const selected = Object.keys(content.photos || {});
  if (Object.keys(photos).length !== selected.length) throw Error('The selected scene artwork is incomplete.');
  if (!selected.length) return symlink(source, destination);

  const layers = selected.map(slot => {
    const layer = definition.photoSlots.find(item => item.slot === slot)?.authoredLayer;
    const photo = photos[slot];
    if (!layer || !photo?.file || photo.mode !== 'cutout' || content.photos[slot].mode !== 'cutout') {
      throw Error('Choose a prepared cutout for the selected scene.');
    }
    return {file:layer.file, rect:layer.rect, cutout:photo.file};
  });
  const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
  await command(python, [
    join(import.meta.dirname, 'prepare-authored-layers.py'), source, destination, JSON.stringify(layers),
  ]);
}

export async function renderAuthoredScene({definition, master, content, photos = {}, audioFile, output, reviewFrames, onProgress}) {
  const project = resolve(import.meta.dirname, '..');
  const source = join(project, 'private/video-workers', definition.design, 'source');
  const assets = join(project, 'public', dirname(definition.scenePlayer.frame), 'master');
  const job = await mkdtemp(join(tmpdir(), 'fmi-authored-'));
  try {
    await prepareAuthoredArt({definition, content, photos, source:join(assets, 'art'), destination:join(job, 'art')});
    for (const file of ['config', 'index.html', 'three.min.js', 'atmosphere.js', 'jewels.js', 'scene.js', 'type.js', 'motion.js', 'shrine.js', 'film.js', 'timeline.json', 'times.json']) {
      await symlink(join(assets, file), join(job, file));
    }
    await copyFile(join(assets, 'details.js'), join(job, 'details.js'));
    await copyFile(join(source, 'master.py'), join(job, 'master.py'));
    await symlink(join(project, 'node_modules'), join(job, 'node_modules'));
    const script = await readFile(join(source, 'render.cjs'), 'utf8');
    await writeFile(join(job, 'render.cjs'), script.replace("require('playwright')", "require('playwright-core')"));
    const fields = definition.form.steps.flatMap(step => step.questions.map(q => q.path));
    const payload = Object.fromEntries(fields.map(key => [key, content[key]]));
    await writeFile(join(job, 'event.json'), JSON.stringify(payload));
    await mkdir(reviewFrames ? output : dirname(output), {recursive:true});
    const withMusic = content.music.mode !== 'none';
    if (withMusic && !audioFile) throw Error('Selected audio asset missing.');
    const movie = reviewFrames ? join(job, 'proof.mp4') : resolve(output);
    const picture = withMusic ? join(job, 'picture.mp4') : movie;
    await onProgress(5);
    await command(process.execPath, [join(job,'render.cjs'), '--data', join(job,'event.json'), '--out', picture]);
    if (withMusic) {
      const {duration} = master.output;
      const loop = content.music.mode === 'library' ? ['-stream_loop', '-1'] : [];
      await command(process.env.FFMPEG_PATH || 'ffmpeg', [
        '-v','error','-i',picture,...loop,'-i',audioFile,'-map','0:v:0','-map','1:a:0',
        '-c:v','copy','-af',`apad,atrim=0:${duration},afade=t=in:d=1,afade=t=out:st=${Math.max(0,duration-3)}:d=3`,
        '-c:a','aac','-b:a','160k','-movflags','+faststart',movie,
      ]);
    }
    const result = await verifyVideo(movie, {audio:withMusic,output:master.output});
    if (reviewFrames) {
      for (const frame of reviewFrames) {
        if (!Number.isInteger(frame) || frame < 0 || frame >= master.output.frames) throw Error('Invalid proof frame.');
        await command(process.env.FFMPEG_PATH || 'ffmpeg', ['-v','error','-i',movie,'-vf',`select=eq(n\\,${frame})`,'-frames:v','1',join(output,String(frame).padStart(5,'0')+'.png')]);
      }
      return {directory:output};
    }
    return {...result, backgroundSha256:master.assets.sceneBundle.sha256};
  } finally {
    await rm(job,{recursive:true,force:true});
  }
}
