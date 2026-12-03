/* Optional: npm install --no-save jsdom; node --test tests/dom.test.cjs */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require(process.env.JSDOM_PATH || 'jsdom');
const root = path.join(__dirname, '..');
const wait = async (fn) => {
  for (let i = 0; i < 200; i++) {
    if (fn()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw Error('Timed out');
};
async function open(saved) {
  const errors = [],
    downloads = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errors.push(e.message));
  const html = fs
    .readFileSync(path.join(root, 'index.html'), 'utf8')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/g, '')
    .replace(/<link[^>]*>/g, '');
  const dom = new JSDOM(html, {
    url: 'https://keyboard.test/',
    runScripts: 'dangerously',
    virtualConsole: vc,
    beforeParse(w) {
      w.scrollTo = () => {};
      w.confirm = () => true;
      w.Blob = Blob;
      w.URL.createObjectURL = (blob) => {
        downloads.push(blob);
        return 'blob:download';
      };
      w.URL.revokeObjectURL = () => {};
      w.HTMLAnchorElement.prototype.click = () => {};
      if (saved) w.localStorage.setItem('keyboard-lab-client-v2', saved);
    },
  });
  for (const file of ['corpus.js', 'core.js', 'our-script.js', 'engine.js'])
    dom.window.eval(fs.readFileSync(path.join(root, file), 'utf8'));
  await wait(
    () =>
      !dom.window.document
        .querySelector('#archive-count')
        .textContent.includes('undefined') &&
      dom.window.document.querySelector('#archive-count').textContent.length > 0,
  );
  const w = dom.window,
    d = w.document;
  const click = (el) =>
    el.dispatchEvent(
      new w.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }),
    );
  const key = (name) =>
    [...d.querySelectorAll('#keyboard button')].find((el) => el.textContent === name);
  return { dom, w, d, click, key, downloads, errors };
}
function prepare(app, number = 1) {
  const { d, w } = app;
  d.querySelector('#participant-code').value = 'P' + number;
  d.querySelector('#participant-number').value = number;
  d.querySelector('#consent-procedure').value = 'Folha de consentimento — v1';
  d.querySelector('#consent').checked = true;
  d.querySelector('#setup-form').dispatchEvent(
    new w.Event('submit', { bubbles: true, cancelable: true }),
  );
}

test('complete interface: eight trials, both keyboards, corrections, no performance UI, CSVs', async () => {
  const a = await open();
  prepare(a);
  assert.equal(a.d.querySelector('#between-screen').hidden, false);
  for (let i = 0; i < 8; i++) {
    a.click(a.d.querySelector('#begin-trial'));
    assert.equal(a.d.querySelector('#trial-screen').hidden, false);
    assert.equal(a.d.querySelector('#setup-screen').hidden, true);
    assert.equal(a.d.querySelector('#keyboard [data-action=finish]').disabled, true);
    const target = a.d.querySelector('#target').textContent;
    for (const c of target) a.click(a.key(c === ' ' ? 'Espaço' : c));
    if (i === 1) {
      a.click(a.key('x'));
      a.click(a.key('Apagar'));
    }
    assert.equal(a.d.querySelector('#transcription').textContent, target);
    a.click(a.key('Concluir'));
  }
  assert.equal(a.d.querySelector('#complete-screen').hidden, false);
  assert.match(
    a.d.querySelector('#completion-message').textContent,
    /6 frases de avaliação e 2 de prática/,
  );
  a.click(a.d.querySelector('#export-summary'));
  a.click(a.d.querySelector('#export-events'));
  assert.equal(a.downloads.length, 2);
  const csv = await a.downloads[0].text();
  assert.equal(csv.trim().split('\r\n').length, 9);
  assert.equal((csv.match(/"measured"/g) || []).length, 6);
  assert.equal((csv.match(/"practice"/g) || []).length, 2);
  const db = JSON.parse(a.w.localStorage.getItem('keyboard-lab-client-v2'));
  assert.equal(db.pendingId, null);
  assert.equal(db.sessions[0].status, 'complete');
  assert.ok(db.sessions[0].trials.every((t) => t.status === 'complete'));
  assert.deepEqual(a.errors, []);
  a.w.close();
});

test('reload recovery retains interrupted attempt and restarts only the current phrase', async () => {
  const a = await open();
  prepare(a, 2);
  a.click(a.d.querySelector('#begin-trial'));
  a.click(a.key('a'));
  const target = a.d.querySelector('#target').textContent;
  const saved = a.w.localStorage.getItem('keyboard-lab-client-v2');
  a.w.close();
  const b = await open(saved);
  assert.equal(b.d.querySelector('#recovery').hidden, false);
  b.click(b.d.querySelector('#resume'));
  b.click(b.d.querySelector('#begin-trial'));
  assert.equal(b.d.querySelector('#target').textContent, target);
  assert.equal(b.d.querySelector('#transcription').textContent, '');
  const db = JSON.parse(b.w.localStorage.getItem('keyboard-lab-client-v2'));
  assert.equal(db.sessions[0].trials.length, 2);
  assert.equal(db.sessions[0].trials[0].status, 'interrupted');
  assert.equal(db.sessions[0].trials[1].attempt, 2);
  assert.deepEqual(b.errors, []);
  b.w.close();
});

test('no-consent sessions are refused and physical typing is blocked during a trial', async () => {
  const a = await open();
  a.d
    .querySelector('#setup-form')
    .dispatchEvent(new a.w.Event('submit', { bubbles: true, cancelable: true }));
  assert.match(a.d.querySelector('#setup-error').textContent, /consentimento/);
  prepare(a);
  a.click(a.d.querySelector('#begin-trial'));
  const event = new a.w.KeyboardEvent('keydown', {
    key: 'a',
    bubbles: true,
    cancelable: true,
  });
  a.d.dispatchEvent(event);
  assert.equal(event.defaultPrevented, true);
  assert.equal(a.d.querySelector('#transcription').textContent, '');
  assert.deepEqual(a.errors, []);
  a.w.close();
});

test('custom counts and metrics work through the real form; only summary download is required', async () => {
  const a = await open();
  a.d.querySelector('#practice-count').value = '0';
  a.d.querySelector('#trial-count').value = '2';
  a.w.StudentKeyboard.metrics = {
    target_size: (data) => data.target.length,
    signals(data) {
      return data.events.filter((event) => event.operation === 'custom_test_signal')
        .length;
    },
    intentional_failure() {
      throw Error('test failure');
    },
  };
  const originalInit = a.w.StudentKeyboard.init;
  a.w.StudentKeyboard.init = function (root, api) {
    const cleanup = originalInit.call(this, root, api);
    const logSelection = (event) => {
      if (event.target.matches('.key:not(.finish)')) api.logEvent('test_signal', true);
    };
    root.addEventListener('click', logSelection);
    return () => {
      root.removeEventListener('click', logSelection);
      cleanup();
    };
  };
  prepare(a);
  for (let i = 0; i < 4; i++) {
    a.click(a.d.querySelector('#begin-trial'));
    const target = a.d.querySelector('#target').textContent;
    for (const c of target) a.click(a.key(c === ' ' ? 'Espaço' : c));
    a.click(a.key('Concluir'));
  }
  assert.equal(a.d.querySelector('#complete-screen').hidden, false);
  assert.match(
    a.d.querySelector('#completion-message').textContent,
    /4 frases de avaliação e 0 de prática/,
  );
  assert.match(a.d.querySelector('#export-note').textContent, /intentional_failure/);
  a.click(a.d.querySelector('#export-summary'));
  const csv = await a.downloads[0].text();
  assert.ok(csv.includes('"0p-2t"'));
  assert.ok(csv.includes('"extra_target_size"'));
  assert.equal(csv.trim().split('\r\n').length, 5);
  const db = JSON.parse(a.w.localStorage.getItem('keyboard-lab-client-v2'));
  assert.ok(
    db.sessions[0].trials.every(
      (t) => t.extraMetrics.extra_target_size === t.target.text.length,
    ),
  );
  for (const trial of db.sessions[0].trials) {
    assert.equal(
      trial.extraMetrics.extra_signals,
      trial.target.condition === 'baseline' ? 0 : trial.target.text.length,
    );
  }
  a.w.confirm = () => {
    throw Error('No confirmation should be needed after the main CSV download');
  };
  a.click(a.d.querySelector('#new-participant'));
  assert.equal(a.d.querySelector('#setup-screen').hidden, false);
  assert.deepEqual(a.errors, []);
  a.w.close();
});
