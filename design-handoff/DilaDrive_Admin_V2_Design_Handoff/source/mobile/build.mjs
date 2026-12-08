import { build } from '../web-admin/node_modules/esbuild/lib/main.js';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const js = await build({ entryPoints: ['src/main.jsx'], bundle: true, minify: true, write: false, format: 'iife', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, nodePaths: [new URL('../web-admin/node_modules', import.meta.url).pathname.replace(/^\/(?=[A-Za-z]:)/, '')], legalComments: 'none' });
const css = readFileSync('src/mobile.css', 'utf8') + '\nbody{margin:0;background:#dfe7ec;display:grid;place-items:center;min-height:100vh}.m-frame{width:min(100vw,430px);height:min(100vh,900px);box-shadow:0 10px 40px rgb(0 0 0/.2);overflow:hidden}';
mkdirSync('dist', { recursive: true });
writeFileSync('dist/DilaDrive-Mobile.html', `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>DilaDrive Mobile prototype</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap"><style>${css}</style></head><body><div id="root"></div><script>${js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script></body></html>`);
console.log('built');
