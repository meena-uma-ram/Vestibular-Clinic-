const { chromium } = require('playwright');
const F = process.argv[2]; // path to Vestibular_Clinic_Protocol_v85.html
if (!F) { console.error('usage: node tools/extract-learning.cjs <v85.html> <out-dir>'); process.exit(1); }
const OUTDIR = process.argv[3] ?? '.';
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1400, height: 1000 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + F);
  await p.waitForTimeout(1500);
  const out = {};
  for (const v of ['criteria', 'concepts', 'map']) {
    await p.evaluate((v) => { const btn = document.querySelector(`[data-view="${v}"]`); btn && btn.click(); }, v);
    await p.waitForTimeout(500);
  }
  out.criteria = await p.evaluate(() => document.querySelector('#criteriaBody')?.innerHTML ?? '');
  out.concepts = await p.evaluate(() => document.querySelector('#conceptsBody')?.innerHTML ?? '');
  out.map = await p.evaluate(() => document.querySelector('#tree')?.innerHTML ?? '');
  out.maneuvers = await p.evaluate(() => {
    const r = {};
    for (const [k, m] of Object.entries(MAN)) {
      const sides = m.sided ? ['R', 'L'] : [null];
      r[k] = { name: m.name, kind: m.kind, canal: m.canal || null, mod: !!m.mod, sided: !!m.sided, for: m.for || '', notes: m.notes || [], steps: {} };
      for (const s of sides) {
        try { r[k].steps[s || 'x'] = m.steps(s).map((st) => ({ t: st.t, hold: st.hold, secs: st.secs || 0, x: st.x, svg: st.p ? poseSVG(st.p) : '' })); }
        catch (e) { r[k].err = String(e); }
      }
    }
    return r;
  });
  require('fs').writeFileSync(require('path').join(OUTDIR, 'raw.json'), JSON.stringify(out));
  console.log('sizes', Object.fromEntries(Object.entries(out).map(([k, v]) => [k, JSON.stringify(v).length])));
  console.log('maneuvers', Object.keys(out.maneuvers).length, Object.entries(out.maneuvers).filter(([, m]) => m.err).map(([k, m]) => k + ':' + m.err));
  console.log('errors', errs.slice(0, 5));
  await b.close();
})();
