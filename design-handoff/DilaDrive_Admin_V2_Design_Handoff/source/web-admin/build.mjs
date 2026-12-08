// Builds one self-contained HTML file. `node build.mjs`
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const js = await build({ entryPoints: ['src/main.jsx'], bundle: true, minify: true, write: false, format: 'iife', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, nodePaths: (process.env.NODE_PATH || '').split(':').filter(Boolean), legalComments: 'none' });
const css = readFileSync('src/styles.css', 'utf8');
const head = `<title>DilaDrive Admin</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap">
<style>${css}</style>`;
const body = `<div id="root"></div>\n<script>${js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script>`;
mkdirSync('dist', { recursive: true });
writeFileSync('dist/artifact.html', `${head}\n${body}\n`);
writeFileSync('dist/DilaDrive-Admin.html', `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n${head}\n</head>\n<body>\n${body}\n</body>\n</html>\n`);
console.log('Built dist/artifact.html and dist/DilaDrive-Admin.html');
