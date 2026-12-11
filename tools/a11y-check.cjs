// Accessibility scan (axe-core, WCAG 2.1 A/AA) of every main screen, clinician and patient side.
// Needs the dev servers (API on 8787 with ALLOW_SIGNUP=true, web on 5173) and Playwright.
//   node tools/a11y-check.cjs [base url]
// Exits non-zero if any violation is found; writes nothing.
const { chromium, devices } = require('playwright');
const axePath = require.resolve('axe-core/axe.min.js', { paths: [require('node:path').join(__dirname, '../apps/web')] });
const axeSource = require('node:fs').readFileSync(axePath, 'utf8');

const base = process.argv[2] || 'http://localhost:5173';
const results = [];

async function scan(page, name) {
  await page.waitForTimeout(400);
  await page.addScriptTag({ content: axeSource });
  const r = await page.evaluate(async () => {
    // eslint-disable-next-line no-undef
    const out = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
    return out.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 4).map((n) => n.target.join(' ') + ' :: ' + n.failureSummary.split('\n').slice(1, 2).join('')) , count: v.nodes.length }));
  });
  results.push({ name, violations: r });
  console.log(`${r.length ? '✗' : '✓'} ${name}${r.length ? `: ${r.map((v) => `${v.id} (${v.count})`).join(', ')}` : ''}`);
}

(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, permissions: ['camera'] });
  const p = await ctx.newPage();
  await p.goto(base + '/');
  await p.waitForSelector('button:has-text("Sign in")');
  await scan(p, 'Sign in');
  await p.click('text=New here? Create a clinic');
  await scan(p, 'Create clinic');
  await p.fill('input[name=clinicName]', 'A11y Lab');
  await p.selectOption('select[name=kind]', 'teaching');
  await p.fill('input[name=name]', 'Dr Access');
  await p.fill('input[name=email]', `a11y${Date.now()}@example.test`);
  await p.fill('input[name=password]', 'a long teaching password');
  await p.click('button:has-text("Create clinic")');
  await p.click('button:has-text("Load teaching cases")');
  await p.waitForSelector('text=Case 6');
  await scan(p, 'Patient list');
  await p.click('text=Case 1');
  await p.waitForSelector('text=Visits');
  await scan(p, 'Patient');
  await p.click('table.list tbody tr >> nth=0');
  // guided layout (the default): every step of the workflow
  await p.waitForSelector('.stepper');
  const steps = await p.locator('.stepper .step').allInnerTexts();
  for (let i = 0; i < steps.length; i++) {
    await p.locator('.stepper .step').nth(i).click();
    await scan(p, `Guided: ${steps[i].replace(/^[✓\d]+/, '').trim()}`);
  }
  await p.locator('.folds details').first().evaluate((d) => (d.open = true));
  await scan(p, 'Guided: summary sections open');
  // full form: every tab
  await p.click('.mode-switch button:has-text("Full form")');
  await p.waitForSelector('button[role=tab]');
  const tabs = await p.locator('button[role=tab]').allInnerTexts();
  for (let i = 0; i < tabs.length; i++) {
    await p.locator('button[role=tab]').nth(i).click();
    await scan(p, `Visit: ${tabs[i].trim()}`);
  }
  const visitUrl = p.url();
  await p.goto(visitUrl + '/report');
  await p.waitForSelector('text=Print');
  await scan(p, 'Report');
  for (const s of ['', 'criteria', 'eyes', 'maneuvers', 'concepts', 'map']) {
    await p.goto(`${base}/#/learn${s ? '/' + s : ''}`);
    await p.waitForTimeout(800);
    await scan(p, `Learn ${s || 'home'}`);
  }
  await p.goto(base + '/#/clinic');
  await p.waitForSelector('text=Audit log');
  await scan(p, 'Clinic');
  await p.goto(base + '/#/account');
  await p.waitForSelector("text=Where you're signed in");
  await scan(p, 'Account');
  await p.click('button:has-text("Set up two-step sign-in")');
  await p.waitForSelector('img[alt^="QR code"]');
  await scan(p, 'Two-step setup');

  // patient app on a phone
  await p.goto(base + '/#/patients');
  await p.click('text=Case 3');
  await p.waitForSelector('text=Visits');
  await p.click('table.list tbody tr >> nth=0');
  await p.click('button[role=tab]:has-text("Plan & rehab")');
  await p.locator('.ex:has-text("Slow breathing") input[type=checkbox]').first().check();
  await p.waitForTimeout(1500);
  await p.click('button:has-text("Create patient link")');
  const link = await p.locator('input[aria-label="Patient link"]').inputValue();
  if (link) {
    const phone = await b.newContext({ ...devices['iPhone 13'] });
    const q = await phone.newPage();
    await q.goto(link);
    await q.waitForSelector('text=My balance exercises');
    await scan(q, 'Patient app: Today');
    for (const t of ['Diary', 'Questionnaires', 'Help']) {
      await q.click(`.ptabs >> text=${t}`);
      await scan(q, `Patient app: ${t}`);
    }
  } else console.log('- patient app skipped (no exercises to share)');

  // standalone guided file, opened from disk
  const file = require('node:path').join(__dirname, '../standalone/Vestibular_Clinic.html');
  if (require('node:fs').existsSync(file)) {
    const sp = await ctx.newPage();
    await sp.goto('file://' + file);
    await sp.waitForSelector('.stepper');
    await scan(sp, 'Standalone: triage');
    for (const [hash, name] of [['#/cases', 'teaching cases'], ['#/learn/maneuvers', 'learn'], ['#/about', 'about'], ['#/report', 'report']]) {
      await sp.goto('file://' + file + hash);
      await scan(sp, `Standalone: ${name}`);
    }
    await sp.goto('file://' + file + '#/cases');
    await sp.locator('.cases .card button').first().click();
    await sp.click('.mode-switch button:has-text("Full form")');
    await sp.click('button[role=tab]:has-text("Questionnaires")');
    await scan(sp, 'Standalone: questionnaires');
    await sp.click('button:has-text("Save…")');
    await scan(sp, 'Standalone: save panel');
  }
  await b.close();
  const bad = results.filter((r) => r.violations.length);
  if (bad.length) {
    console.log('\nDetails:');
    for (const r of bad) for (const v of r.violations) console.log(`\n[${r.name}] ${v.id} (${v.impact}): ${v.help}\n  ${v.nodes.join('\n  ')}`);
    process.exit(1);
  }
  console.log(`\nNo WCAG 2.1 A/AA violations found by axe on ${results.length} screens.`);
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
