import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const read = file => readFileSync(new URL(file, root), 'utf8').trimEnd();
const binary = (file, mime) => 'data:' + mime + ';base64,' + readFileSync(new URL(file, root)).toString('base64');
const images = ['meadow', 'portrait', 'square', 'logo', 'arena'];
const media = Object.fromEntries(images.map(name => [name, binary('art/' + name + '.webp', 'image/webp')]));
media.music = binary('art/meadow.mp3', 'audio/mpeg');
media.cues = binary('art/cues.mp3', 'audio/mpeg');

// Keep the source legible. All embedded data sits after the last line of game code.
const files = ['rules', 'skills', 'combos', 'encounters', 'festival', 'engine', 'sprites', 'painter', 'battle-art', 'sound', 'app'];
const js = files.map(name => '// ── ' + name + '.js ──\n' + read('src/' + name + '.js')).join('\n\n');
const html = read('src/page.html')
  .replace('/* STYLE */', () => ['style','challenge','arcade'].map(name=>read('src/'+name+'.css')).join('\n\n'))
  .replace('/* GAME */', () => js)
  .replace('/* MEDIA */', () => JSON.stringify(media)) + '\n';
if (/\/\* (STYLE|GAME|MEDIA) \*\//.test(html)) throw Error('Unresolved template slot');
if (process.argv.includes('--preview')) mkdirSync(new URL('.work/',root),{recursive:true});
const filesToWrite = process.argv.includes('--preview') ? ['.work/preview.html'] : ['preview.html','index.html','糯米大作战.html'];
for (const name of filesToWrite) {
  const location = fileURLToPath(new URL(name, root));
  if (process.argv.includes('--check')) {
    if (readFileSync(location, 'utf8').replaceAll('\r\n', '\n') !== html.replaceAll('\r\n', '\n')) {
      throw Error(name+' is out of date. Run node tools/build.mjs');
    }
  } else writeFileSync(location, html);
  console.log(location, (Buffer.byteLength(html) / 1024 / 1024).toFixed(2), 'MiB');
}
