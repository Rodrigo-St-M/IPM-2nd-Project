/* Optional development check: npm install --no-save playwright
 * CHROMIUM_PATH=/usr/bin/chromium node tests/browser.test.cjs
 * No npm/browser automation dependency is needed to run the app itself.
 */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs');
const output = process.env.QA_OUTPUT || '/tmp/keyboard-lab-qa';
fs.mkdirSync(output, { recursive: true });
const url = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    args: ['--no-sandbox'],
  });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    acceptDownloads: true,
  });
  const page = await context.newPage(),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.goto(url);
  await page.locator('#participant-code').fill('P001');
  await page.locator('#consent-procedure').fill('Consentimento — teste');
  await page.locator('#consent').check();
  await page.locator('#setup-form button[type=submit]').click();
  await page.locator('#between-screen').waitFor({ state: 'visible' });
  for (let i = 0; i < 8; i++) {
    await page.locator('#begin-trial').click();
    await page.locator('#trial-screen').waitFor({ state: 'visible' });
    const phrase = await page.locator('#target').textContent();
    if (i === 0) {
      await page.screenshot({ path: path.join(output, 'desktop.png'), fullPage: true });
      await page.keyboard.type('keyboard');
      assert.equal(await page.locator('#transcription').textContent(), '');
      assert.equal(
        await page
          .locator('#keyboard-frame')
          .evaluate((el) => Math.round(el.getBoundingClientRect().height)),
        300,
      );
    }
    for (const c of phrase)
      await page
        .locator('#keyboard')
        .getByRole('button', { name: c === ' ' ? 'Espaço' : c, exact: true })
        .click();
    if (i === 1) {
      await page
        .locator('#keyboard')
        .getByRole('button', { name: 'x', exact: true })
        .click();
      await page
        .locator('#keyboard')
        .getByRole('button', { name: 'Apagar', exact: true })
        .click();
    }
    assert.equal(await page.locator('#transcription').textContent(), phrase);
    await page
      .locator('#keyboard')
      .getByRole('button', { name: 'Concluir', exact: true })
      .click();
  }
  await page.locator('#complete-screen').waitFor({ state: 'visible' });
  assert.match(
    await page.locator('#completion-message').textContent(),
    /6 frases de avaliação e 2 de prática/,
  );
  for (const [selector, filename] of [
    ['#export-summary', 'summary.csv'],
    ['#export-events', 'events.csv'],
  ]) {
    const downloadPromise = page.waitForEvent('download');
    if (selector === '#export-events')
      await page.locator('#complete-screen details summary').click();
    await page.locator(selector).click();
    const download = await downloadPromise;
    await download.saveAs(path.join(output, filename));
  }
  const summary = fs.readFileSync(path.join(output, 'summary.csv'), 'utf8');
  assert.equal(summary.trim().split('\r\n').length, 9);
  assert.equal((summary.match(/"measured"/g) || []).length, 6);
  assert.equal((summary.match(/"practice"/g) || []).length, 2);
  assert.equal(
    (fs.readFileSync(path.join(output, 'events.csv'), 'utf8').match(/"finish"/g) || [])
      .length,
    8,
  );
  // Recovery must preserve interrupted attempts and restart only the incomplete phrase.
  await page.locator('#new-participant').click();
  await page.locator('#participant-code').fill('P002');
  await page.locator('#consent').check();
  await page.locator('#setup-form button[type=submit]').click();
  await page.locator('#begin-trial').click();
  await page.locator('#keyboard').getByRole('button', { name: 'a', exact: true }).click();
  const oldTarget = await page.locator('#target').textContent();
  await page.reload();
  await page.locator('#recovery').waitFor({ state: 'visible' });
  await page.locator('#resume').click();
  await page.locator('#begin-trial').click();
  assert.equal(await page.locator('#target').textContent(), oldTarget);
  assert.equal(await page.locator('#transcription').textContent(), '');
  await page.keyboard.press('Alt+Shift+X');
  await page.locator('#recovery').waitFor({ state: 'visible' });
  const db = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('keyboard-lab-client-v2')),
  );
  assert.equal(db.sessions[1].trials.length, 2);
  assert.equal(db.sessions[1].trials[0].status, 'interrupted');
  assert.equal(db.sessions[1].trials[1].attempt, 2);
  // Separate touch context: wrong input ignored, touch accepted; small viewport has no horizontal overflow.
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const touch = await mobile.newPage();
  touch.on('pageerror', (e) => errors.push(e.message));
  await touch.goto(url);
  await touch.locator('#participant-code').fill('T001');
  await touch.locator('#consent-procedure').fill('teste');
  await touch.locator('#input-device').selectOption('touch');
  await touch.locator('#consent').check();
  await touch.locator('#setup-form button[type=submit]').click();
  await touch.locator('#begin-trial').click();
  await touch
    .locator('#keyboard')
    .getByRole('button', { name: 'a', exact: true })
    .click();
  assert.equal(await touch.locator('#transcription').textContent(), '');
  await touch.locator('#keyboard').getByRole('button', { name: 'a', exact: true }).tap();
  assert.equal(await touch.locator('#transcription').textContent(), 'a');
  assert.ok(
    await touch.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await touch.screenshot({ path: path.join(output, 'mobile.png'), fullPage: true });
  assert.deepEqual(errors, []);
  console.log(
    'PASS: complete local-file session, physical typing blocked, corrections, both CSVs, reload recovery, mouse/touch gating and responsive viewport.',
  );
  console.log('QA artifacts:', output);
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
