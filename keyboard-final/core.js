/* FIXED: pure experiment functions, usable in browsers and Node tests. */
(function (global) {
  'use strict';
  const PROTOCOL = 'keyboard-pt-v3-configurable';
  const ALPHABET = 'abcdefghijklmnopqrstuvwxyz ';
  const sum = (xs) => xs.reduce((a, b) => a + b, 0);
  function rng(seed) {
    let x = seed >>> 0 || 1;
    return () => {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      return (x >>> 0) / 4294967296;
    };
  }
  function shuffle(xs, random) {
    const a = [...xs];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function counts(text, n = 1) {
    const out = {};
    for (let i = 0; i <= text.length - n; i++) {
      const key = text.slice(i, i + n);
      out[key] = (out[key] || 0) + 1;
    }
    return out;
  }
  function distributionDistance(a, b) {
    const na = sum(Object.values(a)),
      nb = sum(Object.values(b));
    return (
      0.5 *
      sum(
        [...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) =>
          Math.abs((a[k] || 0) / (na || 1) - (b[k] || 0) / (nb || 1)),
        ),
      )
    );
  }
  // Build both blocks from matched pairs. The same length strata appear in
  // the same positions in both conditions, even with a non-default trial count.
  function schedule(corpus, participantNumber, seed, settings = {}) {
    const practiceCount = settings.practiceCount ?? 1;
    const trialCount = settings.trialCount ?? 3;
    if (
      !Number.isInteger(practiceCount) ||
      practiceCount < 0 ||
      practiceCount > 5 ||
      !Number.isInteger(trialCount) ||
      trialCount < 1 ||
      trialCount > 12
    ) {
      throw Error('Escolha 0–5 práticas e 1–12 ensaios de avaliação por teclado.');
    }
    const random = rng(seed);
    const allocation = (participantNumber - 1) % 4;
    const order = allocation % 2 ? ['design', 'baseline'] : ['baseline', 'design'];
    const swap = allocation >= 2;
    const byStratum = [0, 1, 2].map((stratum) =>
      corpus.pairs.filter((pair) => pair.stratum === stratum),
    );
    const strata = [];
    while (strata.length < trialCount) strata.push(...shuffle([0, 1, 2], random));
    strata.length = trialCount;
    const fullText = corpus.pairs.flatMap((pair) => [pair.a.text, pair.b.text]).join(' ');
    const refChars = counts(fullText);
    const refBigrams = counts(fullText, 2);
    const maxLengthGap = Math.max(4, Math.ceil(trialCount * 0.8));
    const maxWordGap = Math.max(2, Math.ceil(trialCount / 2));
    const candidates = [];

    for (let attempt = 0; attempt < 200 && candidates.length < 8; attempt++) {
      const used = new Set();
      const pairs = strata.map((stratum) => {
        const pool = byStratum[stratum].filter((pair) => !used.has(pair.id));
        const pair = pool[Math.floor(random() * pool.length)];
        used.add(pair.id);
        return pair;
      });
      const a = pairs.map((pair) => pair.a);
      const b = pairs.map((pair) => pair.b);
      const lengthGap = Math.abs(
        sum(a.map((p) => p.features.length)) - sum(b.map((p) => p.features.length)),
      );
      const wordGap = Math.abs(
        sum(a.map((p) => p.features.words)) - sum(b.map((p) => p.features.words)),
      );
      if (lengthGap > maxLengthGap || wordGap > maxWordGap) continue;
      const both = [...a, ...b].map((phrase) => phrase.text).join(' ');
      const score =
        distributionDistance(counts(both), refChars) +
        0.25 * distributionDistance(counts(both, 2), refBigrams) +
        0.25 *
          distributionDistance(
            counts(a.map((p) => p.text).join(' ')),
            counts(b.map((p) => p.text).join(' ')),
          ) +
        lengthGap / 100;
      candidates.push({ pairs, score });
    }
    if (!candidates.length)
      throw Error('Não foi possível criar uma sequência equilibrada. Tente novamente.');
    candidates.sort((a, b) => a.score - b.score);
    const pairs = candidates[0].pairs;
    const practices = shuffle(corpus.practice, random).slice(0, 2 * practiceCount);
    const trials = [];
    order.forEach((condition, block) => {
      for (let i = 0; i < practiceCount; i++) {
        trials.push({
          condition,
          phase: 'practice',
          block: block + 1,
          trialInCondition: i + 1,
          pairId: '',
          stratum: '',
          ...practices[block * practiceCount + i],
        });
      }
      pairs.forEach((pair, i) => {
        const side = (condition === 'baseline') !== swap ? 'a' : 'b';
        trials.push({
          condition,
          phase: 'measured',
          block: block + 1,
          trialInCondition: i + 1,
          pairId: pair.id,
          stratum: pair.stratum,
          ...pair[side],
        });
      });
    });
    return {
      trials,
      practiceCount,
      trialCount,
      order: order.join('-'),
      allocation: allocation + 1,
      phraseAllocation: swap ? 'baseline-B_design-A' : 'baseline-A_design-B',
      stratumOrder: strata.join('-'),
      balanceScore: candidates[0].score,
    };
  }
  // Train a small smoothed character model on the independent training pool.
  // Predict from the longest available suffix (up to two entered characters).
  function predictor(training) {
    const tables = new Map();
    for (const phrase of training) {
      for (let i = 0; i < phrase.length; i++)
        for (let n = 0; n <= Math.min(i, 2); n++) {
          const context = phrase.slice(i - n, i);
          if (!tables.has(context))
            tables.set(context, Object.fromEntries([...ALPHABET].map((c) => [c, 1])));
          tables.get(context)[phrase[i]]++;
        }
    }
    return (text) => {
      let table;
      for (let n = Math.min(2, text.length); n >= 0; n--) {
        table = tables.get(text.slice(text.length - n));
        if (table) break;
      }
      const total = sum(Object.values(table));
      return Object.fromEntries(
        Object.entries(table).map(([c, count]) => [c, count / total]),
      );
    };
  }
  // All accepted edits pass through here, so logging and timing stay consistent.
  function edit(text, operation, value) {
    if (operation === 'insert') {
      if (typeof value !== 'string' || !/^[a-z ]{1,80}$/.test(value))
        throw Error('insert aceita apenas 1–80 letras minúsculas ou espaços.');
      return { text: text + value, removed: 0, inserted: value.length };
    }
    if (operation === 'backspace')
      return { text: text.slice(0, -1), removed: text ? 1 : 0, inserted: 0 };
    if (operation === 'replaceLastWord') {
      if (typeof value !== 'string' || !/^[a-z]{1,40}$/.test(value))
        throw Error('replaceLastWord aceita apenas 1–40 letras minúsculas.');
      const cut = text.lastIndexOf(' ') + 1;
      return {
        text: text.slice(0, cut) + value,
        removed: text.length - cut,
        inserted: value.length,
      };
    }
    throw Error('Operação desconhecida.');
  }
  function distance(a, b) {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++)
        next[j] = Math.min(
          next[j - 1] + 1,
          row[j] + 1,
          row[j - 1] + (a[i - 1] !== b[j - 1]),
        );
      row = next;
    }
    return row[b.length];
  }
  function metrics(trial) {
    const elapsed = trial.durationMs,
      text = trial.text,
      edits = trial.events.filter((e) =>
        ['insert', 'backspace', 'replaceLastWord'].includes(e.operation),
      );
    return {
      duration_ms: elapsed == null ? '' : elapsed,
      preentry_ms: trial.firstActionDelayMs == null ? '' : trial.firstActionDelayMs,
      // First edit starts the clock; Done ends it, including confirmation time.
      wpm: elapsed > 0 ? (Math.max(0, text.length - 1) * 12000) / elapsed : '',
      edit_distance: distance(trial.target.text, text),
      final_error_pct:
        (100 * distance(trial.target.text, text)) /
        Math.max(trial.target.text.length, text.length, 1),
      edit_actions: edits.length,
      actions_per_character: text.length ? edits.length / text.length : '',
      inserted_characters: sum(edits.map((e) => e.inserted || 0)),
      deleted_characters: sum(edits.map((e) => e.removed || 0)),
      backspace_actions: edits.filter((e) => e.operation === 'backspace').length,
      replacement_actions: edits.filter((e) => e.operation === 'replaceLastWord').length,
    };
  }
  // Keep the main CSV small. Richer internal metadata remains in local storage;
  // raw events are a separate, optional export, not another 60-column spreadsheet.
  const SUMMARY_COLUMNS = [
    'participant',
    'group',
    'version',
    'setup',
    'input',
    'student',
    'condition',
    'phase',
    'trial',
    'attempt',
    'status',
    'interrupted',
    'seconds',
    'wpm',
    'error_pct',
    'actions',
    'target',
    'typed',
  ];
  const EVENT_COLUMNS = [
    'participant',
    'group',
    'version',
    'condition',
    'phase',
    'trial',
    'attempt',
    'event',
    'time_ms',
    'operation',
    'value',
    'text_after',
    'x',
    'y',
  ];

  // Extra metrics see a detached, read-only snapshot AFTER the trial.
  // Their code can analyse the target here, but must never use it for adaptation.
  function customMetrics(trial, definitions = {}) {
    const snapshot = Object.freeze({
      condition: trial.target.condition,
      phase: trial.target.phase,
      target: trial.target.text,
      transcription: trial.text,
      durationMs: trial.durationMs,
      events: Object.freeze(trial.events.map((event) => Object.freeze({ ...event }))),
    });
    const values = {};
    const errors = [];
    for (const [name, compute] of Object.entries(definitions)) {
      if (!/^[a-z][a-z0-9_]{0,39}$/.test(name) || typeof compute !== 'function') {
        errors.push(`Métrica inválida: ${name}`);
        continue;
      }
      try {
        const value = compute(snapshot);
        if (
          value !== null &&
          typeof value !== 'string' &&
          typeof value !== 'boolean' &&
          !(typeof value === 'number' && Number.isFinite(value))
        ) {
          throw Error('Devolva um número finito, texto, booleano ou null.');
        }
        values[`extra_${name}`] = value;
      } catch (error) {
        values[`extra_${name}`] = null;
        errors.push(`${name}: ${error.message}`);
      }
    }
    return { values, errors };
  }

  function trialRow(session, trial) {
    const measured = metrics(trial);
    const settings = session.settings || { practiceCount: 1, trialCount: 3 };
    return {
      participant: session.meta.participant_code,
      group: session.meta.group,
      version: session.meta.design_version,
      setup: `${settings.practiceCount}p-${settings.trialCount}t`,
      input: session.meta.input_device,
      student: session.meta.class_member,
      condition: trial.target.condition,
      phase: trial.target.phase,
      trial: trial.target.trialInCondition,
      attempt: trial.attempt,
      status: trial.status,
      interrupted: trial.interruptions > 0,
      seconds:
        trial.durationMs == null ? '' : Number((trial.durationMs / 1000).toFixed(3)),
      wpm: measured.wpm === '' ? '' : Number(measured.wpm.toFixed(3)),
      error_pct: Number(measured.final_error_pct.toFixed(3)),
      actions: measured.edit_actions,
      target: trial.target.text,
      typed: trial.text,
      ...(trial.extraMetrics || {}),
    };
  }
  function csvCell(value) {
    let text = value == null ? '' : String(value);
    // Avoid spreadsheet formula interpretation of researcher-entered identifiers.
    if (/^[=+@\-\t\r]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  }
  function csv(sessions, eventLog = false) {
    const extraColumns = [
      ...new Set(
        sessions.flatMap((session) =>
          session.trials.flatMap((trial) => Object.keys(trial.extraMetrics || {})),
        ),
      ),
    ].sort();
    const columns = eventLog ? EVENT_COLUMNS : [...SUMMARY_COLUMNS, ...extraColumns];
    const lines = [columns.map(csvCell).join(',')];
    for (const session of sessions) {
      for (const trial of session.trials) {
        const row = trialRow(session, trial);
        if (!eventLog) {
          lines.push(columns.map((key) => csvCell(row[key])).join(','));
          continue;
        }
        trial.events.forEach((event, index) => {
          const eventRow = {
            ...row,
            event: index + 1,
            time_ms: Math.round(event.t),
            operation: event.operation,
            value: event.value,
            text_after: event.textAfter,
            x: event.x == null ? '' : Math.round(event.x),
            y: event.y == null ? '' : Math.round(event.y),
          };
          lines.push(columns.map((key) => csvCell(eventRow[key])).join(','));
        });
      }
    }
    return '\ufeff' + lines.join('\r\n') + '\r\n';
  }
  const api = {
    PROTOCOL,
    ALPHABET,
    schedule,
    predictor,
    edit,
    distance,
    metrics,
    customMetrics,
    csv,
    distributionDistance,
    rng,
    shuffle,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.KeyboardCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
