// Build the deck: one HTML file from the files in src/. Run: node build.mjs
import fs from 'node:fs';

const root = new URL('.', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), 'utf8');

const css = read('src/styles.css');
const slides = read('src/slides.html');
const sims = read('src/sims.js');
const engine = read('src/engine.js');
const demos = read('src/demos.js');
const sync = read('src/sync.js');
const en = JSON.parse(read('src/i18n.en.json'));
const ar = JSON.parse(read('src/i18n.ar.json'));

// Put the English text into the markup, so the page can be read before any script runs.
const filled = slides.replace(/(<[^>]*\sdata-t="([^"]+)"[^>]*>)(<\/)/g, (m, open, key, close) => {
  if (!(key in en)) throw new Error('missing English text for key: ' + key);
  return open + en[key] + close;
})
  // A picture in src/ goes into the page itself, so the one HTML file still works offline.
  .replace(/\ssrc="([\w-]+\.(png|jpg))"/g, (m, name, ext) => ' src="data:image/' + (ext === 'jpg' ? 'jpeg' : 'png') + ';base64,' + fs.readFileSync(new URL('src/' + name, root)).toString('base64') + '"');

const dict = JSON.stringify({ en, ar }).replace(/</g, '\\u003c');

const html = `<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Agents with Swarm Intelligence</title>
<style>
${css}
</style>
</head>
<body>
${filled}
<script>
${sims}
</script>
<script>
window.I18N = ${dict};
${engine}
${demos}
${sync}
</script>
<script>
// Web fonts load without blocking: on a network that hangs, the slides still show with fallback fonts.
(function () {
  var l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Inter:wght@400;500;600;700&family=League+Gothic&display=swap';
  document.head.appendChild(l);
})();
</script>
</body>
</html>
`;

fs.mkdirSync(new URL('dist/', root), { recursive: true });
fs.writeFileSync(new URL('dist/index.html', root), html);
console.log('built dist/index.html, ' + Math.round(Buffer.byteLength(html) / 1024) + ' KB');
