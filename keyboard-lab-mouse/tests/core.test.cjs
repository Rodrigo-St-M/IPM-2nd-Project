const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const Core = require('../core.js');
const sandbox = { window: {} };
vm.runInNewContext(
  fs.readFileSync(path.join(__dirname, '../corpus.js'), 'utf8'),
  sandbox,
);
const corpus = JSON.parse(JSON.stringify(sandbox.window.KeyboardCorpus));

test('corpus pools are disjoint, alphabet matches, paired tasks match length and words', () => {
  const evaluation = corpus.pairs.flatMap((p) => [p.a, p.b]);
  const practice = corpus.practice.map((p) => p.text),
    training = corpus.training;
  const all = [...evaluation.map((p) => p.text), ...practice, ...training];
  assert.equal(new Set(all).size, all.length);
  assert.ok(evaluation.length >= 300);
  for (const text of all) assert.match(text, /^[a-z ]+$/);
  for (const pair of corpus.pairs) {
    assert.ok(Math.abs(pair.a.features.length - pair.b.features.length) <= 2);
    assert.ok(Math.abs(pair.a.features.words - pair.b.features.words) <= 1);
  }
});

test('1000 schedules: 8 unique phrases, fixed practice count, three paired strata, balanced block lengths', () => {
  const signatures = new Set();
  for (let i = 1; i <= 1000; i++) {
    const sequence = Core.schedule(corpus, i, i * 123457);
    const ts = sequence.trials;
    signatures.add(ts.map((t) => t.id).join(','));
    assert.equal(ts.length, 8);
    assert.equal(new Set(ts.map((t) => t.id)).size, 8);
    for (const condition of ['baseline', 'design']) {
      const block = ts.filter((t) => t.condition === condition);
      assert.equal(block[0].phase, 'practice');
      assert.equal(block.length, 4);
      assert.deepEqual(
        block.slice(1).map((t) => t.phase),
        ['measured', 'measured', 'measured'],
      );
      assert.deepEqual(
        block
          .slice(1)
          .map((t) => t.stratum)
          .sort(),
        [0, 1, 2],
      );
    }
    const baseline = ts.filter(
      (t) => t.condition === 'baseline' && t.phase === 'measured',
    );
    const design = ts.filter((t) => t.condition === 'design' && t.phase === 'measured');
    assert.ok(
      Math.abs(
        baseline.reduce((n, p) => n + p.text.length, 0) -
          design.reduce((n, p) => n + p.text.length, 0),
      ) <= 4,
    );
    assert.deepEqual(
      baseline.map((t) => t.pairId),
      design.map((t) => t.pairId),
    );
  }
  assert.ok(signatures.size > 950);
});

test('four-person blocks cross condition order and A/B allocation; seeded schedules reproduce', () => {
  const sequences = [1, 2, 3, 4].map((n) => Core.schedule(corpus, n, 456));
  assert.equal(new Set(sequences.map((s) => s.order + '/' + s.phraseAllocation)).size, 4);
  assert.deepEqual(Core.schedule(corpus, 1, 456), sequences[0]);
  const a = sequences[0].trials.filter(
    (t) => t.condition === 'baseline' && t.phase === 'measured',
  );
  const b = sequences[2].trials.filter(
    (t) => t.condition === 'design' && t.phase === 'measured',
  );
  assert.deepEqual(
    a.map((t) => t.text),
    b.map((t) => t.text),
  );
});

test('prediction uses entered context only and yields finite normalized probabilities', () => {
  const predict = Core.predictor(corpus.training);
  for (const context of ['', 'qu', 'xyz', 'ola mundo', ' ']) {
    const p = predict(context);
    assert.equal(Object.keys(p).length, 27);
    assert.ok(Object.values(p).every((v) => Number.isFinite(v) && v > 0));
    assert.ok(Math.abs(Object.values(p).reduce((a, b) => a + b, 0) - 1) < 1e-10);
  }
});

test('edits, corrections and last-word replacement replay without target access', () => {
  let text = Core.edit('', 'insert', 'o meu caoo').text;
  text = Core.edit(text, 'backspace').text;
  assert.equal(text, 'o meu cao');
  const replacement = Core.edit(text, 'replaceLastWord', 'gato');
  assert.equal(replacement.text, 'o meu gato');
  assert.equal(replacement.removed, 3);
  assert.throws(() => Core.edit('', 'insert', 'ação'));
});

test('edit distance handles omissions, additions and empty text; metrics include correction effort', () => {
  assert.equal(Core.distance('kitten', 'sitting'), 3);
  assert.equal(Core.distance('abc', ''), 3);
  const trial = {
    target: { text: 'ola' },
    text: 'ola',
    firstActionDelayMs: 1000,
    durationMs: 6000,
    events: [
      { operation: 'insert', inserted: 4 },
      { operation: 'backspace', removed: 1 },
      { operation: 'finish' },
    ],
  };
  const metrics = Core.metrics(trial);
  assert.equal(metrics.wpm, 4);
  assert.equal(metrics.final_error_pct, 0);
  assert.equal(metrics.edit_actions, 2);
  assert.equal(metrics.deleted_characters, 1);
  assert.equal(metrics.preentry_ms, 1000);
});

test('CSV preserves quotation, practice, interrupted attempts, unicode and formula-safe IDs', () => {
  const target = Core.schedule(corpus, 1, 10).trials[0];
  const session = {
    meta: { participant_code: '=1+1', group: 'versão "1", teste' },
    trials: [
      {
        index: 0,
        attempt: 1,
        target,
        text: '',
        status: 'interrupted',
        events: [{ operation: 'reload_restart', t: 0 }],
        interruptions: 1,
        durationMs: null,
        viewport: { width: 1000, height: 700 },
        keyboard: { width: 900, height: 300 },
      },
    ],
  };
  const csv = Core.csv([session]);
  assert.ok(csv.startsWith('\ufeff'));
  assert.ok(csv.includes('"\'=1+1"'));
  assert.ok(csv.includes('versão ""1"", teste'));
  assert.ok(csv.includes('"practice"'));
  assert.ok(csv.includes('"interrupted"'));
  assert.ok(Core.csv([session], true).includes('reload_restart'));
});

test('configurable counts preserve matching, uniqueness and near-equal stratum counts', () => {
  for (const practiceCount of [0, 1, 2, 5]) {
    for (const trialCount of [1, 2, 3, 4, 6, 12]) {
      for (let seed = 1; seed <= 30; seed++) {
        const sequence = Core.schedule(corpus, seed, seed * 971, {
          practiceCount,
          trialCount,
        });
        assert.equal(sequence.trials.length, 2 * (practiceCount + trialCount));
        assert.equal(
          new Set(sequence.trials.map((t) => t.id)).size,
          sequence.trials.length,
        );
        const sums = [];
        for (const condition of ['baseline', 'design']) {
          const ts = sequence.trials.filter((t) => t.condition === condition);
          assert.equal(ts.filter((t) => t.phase === 'practice').length, practiceCount);
          const measured = ts.filter((t) => t.phase === 'measured');
          assert.equal(measured.length, trialCount);
          const ns = [0, 1, 2].map(
            (stratum) => measured.filter((t) => t.stratum === stratum).length,
          );
          assert.ok(Math.max(...ns) - Math.min(...ns) <= 1);
          sums.push(measured.reduce((n, t) => n + t.text.length, 0));
        }
        assert.ok(
          Math.abs(sums[0] - sums[1]) <= Math.max(4, Math.ceil(trialCount * 0.8)),
        );
      }
    }
  }
  assert.throws(() => Core.schedule(corpus, 1, 1, { practiceCount: -1, trialCount: 3 }));
  assert.throws(() => Core.schedule(corpus, 1, 1, { practiceCount: 1, trialCount: 0 }));
});

test('custom metrics are isolated, failure-tolerant and added as CSV columns', () => {
  const target = Core.schedule(corpus, 1, 5).trials[1];
  const trial = {
    target,
    text: 'ola',
    durationMs: 1000,
    events: [{ operation: 'backspace', t: 50 }],
    interruptions: 0,
  };
  const result = Core.customMetrics(trial, {
    backspaces(data) {
      assert.ok(Object.isFrozen(data));
      assert.ok(Object.isFrozen(data.events[0]));
      return data.events.filter((e) => e.operation === 'backspace').length;
    },
    target_size(data) {
      return data.target.length;
    },
    broken() {
      throw Error('example failure');
    },
    invalid_number() {
      return NaN;
    },
  });
  assert.equal(result.values.extra_backspaces, 1);
  assert.equal(result.values.extra_target_size, target.text.length);
  assert.equal(result.values.extra_broken, null);
  assert.equal(result.errors.length, 2);
  trial.extraMetrics = result.values;
  const csv = Core.csv([{ meta: {}, trials: [trial] }]);
  assert.ok(csv.split('\r\n')[0].includes('"extra_backspaces"'));
  assert.ok(!csv.split('\r\n')[0].includes('"consent_time"'));
});
