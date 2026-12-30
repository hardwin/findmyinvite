import {rm} from 'node:fs/promises';
import {resolve} from 'node:path';
import {VIDEO_CATALOG} from '../shared/video-catalog.mjs';

// Vite copies public/ verbatim, including locally provisioned private masters.
export function excludePrivateVideoMasters() {
  return {
    name: 'exclude-private-video-masters',
    apply: 'build',
    async writeBundle({dir}) {
      for (const design of VIDEO_CATALOG.filter(item => item.scenePlayer?.exportProfile === 'authored-webgl-v1')) {
        await rm(resolve(dir, 'assets/video-scenes', design.design, 'master'), {recursive:true, force:true});
      }
    }
  };
}
