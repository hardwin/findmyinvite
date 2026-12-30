import {excludePrivateVideoMasters} from './scripts/private-video-build.mjs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import {fileURLToPath,URL} from 'node:url';

export default defineConfig({
 plugins: [excludePrivateVideoMasters(), react(), tailwindcss()],
 resolve: {
  alias: {
   '@': fileURLToPath(new URL('./src', import.meta.url))
  }
 }
});
