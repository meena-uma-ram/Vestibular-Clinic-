// Turns the standalone build into one HTML file with its script and styles inlined,
// so it opens straight from disk (file://) with no server.
const fs = require('fs');
const path = require('path');

const dist = path.join(__dirname, '../apps/web/dist-standalone');
const out = process.argv[2] || path.join(__dirname, '../standalone/Vestibular_Clinic_Guided.html');
let html = fs.readFileSync(path.join(dist, 'standalone.html'), 'utf8');

html = html.replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (_, href) => `<style>\n${fs.readFileSync(path.join(dist, href), 'utf8')}\n</style>`);
html = html.replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g, (_, src) => {
  // a module script must not contain a literal closing script tag
  const js = fs.readFileSync(path.join(dist, src), 'utf8').replace(/<\/script/gi, '<\\/script');
  return `<script type="module">\n${js}\n</script>`;
});
if (/src="\.?\/?assets\//.test(html) || /href="\.?\/?assets\//.test(html)) throw new Error('an asset was left un-inlined');

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log(`${out} (${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
