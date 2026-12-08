import { build } from '../web-admin/node_modules/esbuild/lib/main.js';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const js = await build({
  entryPoints: [here('./main.jsx')], bundle: true, minify: true, write: false,
  format: 'iife', jsx: 'automatic', loader: { '.css': 'text', '.md': 'text' },
  banner: { js: 'globalThis.__DILADRIVE_HUB__ = true;' },
  define: { 'process.env.NODE_ENV': '"production"' },
  nodePaths: [here('../web-admin/node_modules')],
});
writeFileSync(here('../../prototype/DilaDrive-Design-Hub.html'), '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DilaDrive V2 Design Hub</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap"><div id="hub"></div><script>' + js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script') + '</script></html>');
