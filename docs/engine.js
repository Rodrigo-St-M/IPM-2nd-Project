/* FIXED ENGINE. Only our-script.js and our-style.css belong to students. */
(() => {
  'use strict';
  const Core = window.KeyboardCore,
    corpus = window.KeyboardCorpus;
  const $ = (id) => document.getElementById(id);
  const STORAGE = 'keyboard-lab-client-v2';
  const SCREENS = ['setup', 'between', 'trial', 'complete', 'error'];
  const predict = Core.predictor(corpus.training);
  let database = { schema: 2, sessions: [], pendingId: null };
  let session = null,
    trial = null,
    active = false,
    notifying = false;
  let cleanup = () => {},
    clockStart = null,
    shownClock = null,
    pointer = null;
  let exportSummary = false;

  // Screen changes happen between trials; the writing screen stays minimal.
  function show(name) {
    SCREENS.forEach((screen) => {
      $(`${screen}-screen`).hidden = screen !== name;
    });
    document.body.classList.toggle('trial-mode', name === 'trial');
    window.scrollTo(0, 0);
  }
  function save() {
    localStorage.setItem(STORAGE, JSON.stringify(database));
  }
  function safeSave() {
    try {
      save();
      return true;
    } catch (error) {
      fail(
        'Não foi possível guardar os dados neste navegador. Pode faltar espaço ou o armazenamento estar bloqueado. Exporte os dados disponíveis.',
      );
      return false;
    }
  }
  function fail(message) {
    active = false;
    if (trial && trial.status === 'active') {
      trial.status = 'interrupted';
      trial.interruptions++;
      trial.durationMs = clockStart == null ? null : performance.now() - clockStart;
      trial.finishedAt = new Date().toISOString();
    }
    try {
      cleanup();
    } catch (_) {
      /* Preserve export access even if student cleanup fails. */
    }
    cleanup = () => {};
    try {
      save();
    } catch (_) {
      /* Keep the in-memory data exportable. */
    }
    $('fatal-message').textContent = message;
    show('error');
  }
  // This is the only live text state provided to student code.
  function state() {
    return Object.freeze({
      text: trial ? trial.text : '',
      nextLetters: Object.freeze(predict(trial ? trial.text : '')),
      hasStarted: clockStart !== null,
    });
  }
  function notify() {
    if (!trial) return;
    $('transcription').textContent = trial.text;
    if (trial.target.condition === 'design') {
      notifying = true;
      try {
        window.StudentKeyboard.update($('keyboard'), state());
      } finally {
        notifying = false;
      }
    } else {
      $('keyboard').querySelector('[data-action="finish"]').disabled =
        clockStart === null;
    }
  }
  function pointerData() {
    return pointer && performance.now() - pointer.time < 2000
      ? { pointerType: pointer.type, x: pointer.x, y: pointer.y }
      : {};
  }
  function event(operation, value, extra = {}) {
    return {
      operation,
      value: value ?? '',
      t: clockStart == null ? 0 : performance.now() - clockStart,
      wallTime: new Date().toISOString(),
      textAfter: trial.text,
      ...pointerData(),
      ...extra,
    };
  }
  function apply(operation, value) {
    if (!active) return;
    if (notifying) {
      fail(
        'O desenho tentou inserir texto durante update(). As alterações devem resultar de ações deliberadas do participante.',
      );
      return;
    }
    try {
      const result = Core.edit(trial.text, operation, value);
      if (result.text.length > 500) return;
      const now = performance.now();
      if (clockStart === null) {
        clockStart = now;
        trial.startedAt = new Date().toISOString();
        trial.firstActionDelayMs = now - shownClock;
      }
      trial.text = result.text;
      trial.events.push(
        event(operation, value, { inserted: result.inserted, removed: result.removed }),
      );
      trial.durationMs = performance.now() - clockStart;
      if (safeSave()) notify();
    } catch (error) {
      fail(`Erro no teclado: ${error.message}`);
    }
  }
  // Freeze the measured outcome before evaluating optional student metrics.
  function finish() {
    if (!active || clockStart === null) return;
    trial.durationMs = performance.now() - clockStart;
    trial.events.push(event('finish', '', { t: trial.durationMs }));
    trial.finishedAt = new Date().toISOString();
    trial.status = 'complete';
    active = false;
    // Apply the same metric definitions to baseline and design trials.
    // A failed optional metric must never destroy a completed trial.
    const extra = Core.customMetrics(trial, window.StudentKeyboard.metrics || {});
    trial.extraMetrics = extra.values;
    trial.metricErrors = extra.errors;
    session.nextIndex++;
    try {
      cleanup();
      cleanup = () => {};
    } catch (error) {
      fail(`Erro ao terminar o teclado: ${error.message}`);
      return;
    }
    if (session.nextIndex === session.schedule.length) {
      session.finishedAt = new Date().toISOString();
      session.status = 'complete';
      database.pendingId = null;
      if (safeSave()) completed();
    } else if (safeSave()) between();
  }
  const api = Object.freeze({
    getState: state,
    insert: (value) => apply('insert', value),
    backspace: () => apply('backspace'),
    replaceLastWord: (value) => apply('replaceLastWord', value),
    // Optional instrumentation for metrics, e.g. logEvent('suggestion', 'ola').
    // Logging does not insert text, count as an edit or start the timer.
    logEvent(name, value = '') {
      if (!active) return;
      if (
        !/^[a-z][a-z0-9_]{0,39}$/.test(name) ||
        !['string', 'number', 'boolean'].includes(typeof value)
      ) {
        throw Error(
          'logEvent: use um nome simples e um valor de texto, número ou booleano.',
        );
      }
      trial.events.push(event(`custom_${name}`, value));
      safeSave();
    },
    finish,
  });

  function fixedKey(label, action, extra = '') {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `key ${extra}`;
    button.textContent = label;
    button.addEventListener('click', action);
    return button;
  }
  function baseline(root) {
    // Deliberately independent of all StudentKeyboard methods.
    for (const letters of ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']) {
      const row = document.createElement('div');
      row.className = 'key-row';
      for (const letter of letters)
        row.append(fixedKey(letter, () => api.insert(letter)));
      root.append(row);
    }
    const row = document.createElement('div');
    row.className = 'key-row';
    row.append(
      fixedKey('Apagar', api.backspace, 'backspace'),
      fixedKey('Espaço', () => api.insert(' '), 'space'),
    );
    const done = fixedKey('Concluir', api.finish, 'finish');
    done.dataset.action = 'finish';
    row.append(done);
    root.append(row);
  }
  function between() {
    const next = session.schedule[session.nextIndex];
    const blockStart =
      next.trialInCondition === 1 &&
      (next.phase === 'practice' || session.settings?.practiceCount === 0);
    $('between-progress').textContent =
      `Bloco ${next.block} de 2 · ${next.phase === 'practice' ? `prática ${next.trialInCondition} de ${session.settings?.practiceCount ?? 1}` : `avaliação ${next.trialInCondition} de ${session.settings?.trialCount ?? 3}`}`;
    $('between-title').textContent =
      next.phase === 'practice'
        ? 'Experimente o teclado.'
        : 'Prepare-se para a próxima frase.';
    $('between-message').textContent =
      `${next.condition === 'baseline' ? 'Teclado QWERTY de referência.' : 'Teclado redesenhado pelo grupo.'} ${next.phase === 'practice' ? 'Esta frase é de prática e não entra na análise principal.' : 'Esta frase faz parte da avaliação.'}`;
    $('block-message').textContent = blockStart
      ? 'Antes de começar, o investigador deve confirmar que compreendeu a tarefa. Pode fazer uma pausa entre frases.'
      : 'Pode descansar antes de continuar. Não haverá resultados de desempenho durante a sessão.';
    show('between');
    $('begin-trial').focus();
  }
  function begin() {
    const target = session.schedule[session.nextIndex];
    const attempts = session.trials.filter((t) => t.index === session.nextIndex).length;
    const root = $('keyboard');
    root.replaceChildren();
    root.className = target.condition;
    clockStart = null;
    pointer = null;
    trial = {
      index: session.nextIndex,
      attempt: attempts + 1,
      target,
      text: '',
      events: [],
      status: 'active',
      shownAt: new Date().toISOString(),
      startedAt: '',
      finishedAt: '',
      firstActionDelayMs: null,
      durationMs: null,
      interruptions: 0,
      viewport: { width: innerWidth, height: innerHeight },
      keyboard: { width: 0, height: 0 },
    };
    session.trials.push(trial);
    $('target').textContent = target.text;
    $('transcription').textContent = '';
    show('trial');
    shownClock = performance.now();
    try {
      if (target.condition === 'baseline') {
        baseline(root);
        cleanup = () => {};
      } else {
        if (
          !window.StudentKeyboard ||
          typeof StudentKeyboard.init !== 'function' ||
          typeof StudentKeyboard.update !== 'function'
        )
          throw Error('StudentKeyboard.init e update são obrigatórios.');
        cleanup = StudentKeyboard.init(root, api) || (() => {});
        if (typeof cleanup !== 'function')
          throw Error('init deve devolver uma função de limpeza ou nada.');
      }
      if (!root.querySelector('[data-action="finish"]'))
        throw Error(
          'O teclado deve incluir uma tecla Concluir com data-action="finish".',
        );
      const box = $('keyboard-frame').getBoundingClientRect();
      trial.keyboard = { width: box.width, height: box.height };
      active = true;
      notify();
      safeSave();
    } catch (error) {
      fail(`Não foi possível iniciar o teclado: ${error.message}`);
    }
  }
  function completed() {
    exportSummary = false;
    const complete = session.trials.filter((t) => t.status === 'complete');
    $('completion-message').textContent =
      `Participante ${session.meta.participant_code}: ${complete.filter((t) => t.target.phase === 'measured').length} frases de avaliação e ${complete.filter((t) => t.target.phase === 'practice').length} de prática concluídas.`;
    const metricErrors = session.trials.flatMap((item) => item.metricErrors || []);
    $('export-note').textContent = metricErrors.length
      ? `O resumo está disponível. Algumas métricas adicionais falharam e ficam vazias no CSV: ${[...new Set(metricErrors)].join('; ')}`
      : 'O resumo contém uma linha por tentativa. O registo de eventos é opcional.';
    show('complete');
  }
  function refreshSetup() {
    const pending = database.sessions.find((s) => s.id === database.pendingId);
    $('recovery').hidden = !pending;
    $('setup-form').querySelector('button[type="submit"]').disabled = !!pending;
    if (pending)
      $('recovery-text').textContent =
        `Participante ${pending.meta.participant_code}, grupo ${pending.meta.group}, versão ${pending.meta.design_version}. ${pending.nextIndex} de ${pending.schedule.length} frases concluídas.`;
    $('archive-count').textContent =
      `${database.sessions.length} sessões guardadas neste navegador (${database.sessions.filter((s) => s.status === 'complete').length} completas).`;
    $('export-all-summary').disabled = !database.sessions.some((s) => s.trials.length);
    $('export-all-events').disabled = !database.sessions.some((s) =>
      s.trials.some((t) => t.events.length),
    );
    show('setup');
  }
  function archiveActiveAttempt(reason) {
    const old = session.trials.findLast((t) => t.status === 'active');
    if (old) {
      old.status = 'interrupted';
      old.interruptions++;
      old.finishedAt = new Date().toISOString();
      old.events.push({
        operation: reason,
        value: '',
        t: old.durationMs || 0,
        wallTime: old.finishedAt,
        textAfter: old.text,
      });
    }
    active = false;
    trial = null;
  }
  function download(sessions, events) {
    const content = Core.csv(sessions, events);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    a.href = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    a.download = `keyboard-${events ? 'events' : 'summary'}-${sessions.length === 1 ? sessions[0].id : 'all'}-${stamp}.csv`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return true;
  }
  function interrupt(reason) {
    if (!active || !trial) return;
    trial.interruptions++;
    trial.events.push(event(reason));
    trial.durationMs = clockStart === null ? null : performance.now() - clockStart;
    safeSave();
  }

  // Session setup: consent, counterbalancing and counts are captured once.
  $('setup-form').addEventListener('submit', (e) => {
    e.preventDefault();
    $('setup-error').textContent = '';
    try {
      if (database.pendingId)
        throw Error('Retome ou termine a sessão pendente primeiro.');
      if (!$('consent').checked)
        throw Error('Confirme primeiro o procedimento de consentimento.');
      const code = $('participant-code').value.trim(),
        group = $('group').value.trim(),
        version = $('design-version').value.trim();
      const participantNumber = Number($('participant-number').value);
      if (
        !code ||
        !group ||
        !version ||
        !$('consent-procedure').value.trim() ||
        !Number.isInteger(participantNumber) ||
        participantNumber < 1 ||
        participantNumber > 99999
      )
        throw Error('Preencha todos os campos.');
      if (
        database.sessions.some(
          (s) =>
            s.meta.group === group &&
            s.meta.design_version === version &&
            (s.meta.participant_code === code ||
              s.meta.participant_number === participantNumber),
        )
      )
        throw Error(
          'Esse código ou número já foi usado neste grupo e versão. Use o próximo número sequencial.',
        );
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      const settings = {
        practiceCount: Number($('practice-count').value),
        trialCount: Number($('trial-count').value),
      };
      const sequence = Core.schedule(corpus, participantNumber, seed, settings);
      const id = crypto.randomUUID ? crypto.randomUUID() : `s-${Date.now()}-${seed}`;
      const now = new Date().toISOString();
      session = {
        id,
        settings,
        status: 'in_progress',
        nextIndex: 0,
        schedule: sequence.trials,
        trials: [],
        finishedAt: '',
        meta: {
          protocol: Core.PROTOCOL,
          corpus_version: corpus.version,
          session_id: id,
          group,
          design_version: version,
          participant_code: code,
          participant_number: participantNumber,
          class_member: $('class-member').value,
          input_device: $('input-device').value,
          consent_confirmed: true,
          consent_procedure: $('consent-procedure').value.trim(),
          consent_time: now,
          session_started: now,
          seed,
          condition_order: sequence.order,
          allocation: sequence.allocation,
          phrase_allocation: sequence.phraseAllocation,
          stratum_order: sequence.stratumOrder,
          user_agent: navigator.userAgent,
          screen_width: screen.width,
          screen_height: screen.height,
          device_pixel_ratio: devicePixelRatio,
        },
      };
      database.sessions.push(session);
      database.pendingId = id;
      if (safeSave()) between();
    } catch (error) {
      $('setup-error').textContent = error.message;
    }
  });
  $('begin-trial').addEventListener('click', begin);
  $('resume').addEventListener('click', () => {
    session = database.sessions.find((s) => s.id === database.pendingId);
    if (!session) return;
    archiveActiveAttempt('reload_restart');
    if (safeSave()) between();
  });
  $('abandon').addEventListener('click', () => {
    if (
      !confirm(
        'Terminar esta sessão como incompleta? Os dados recolhidos serão mantidos e podem ser exportados.',
      )
    )
      return;
    session = database.sessions.find((s) => s.id === database.pendingId);
    archiveActiveAttempt('session_abandoned');
    session.status = 'incomplete';
    session.finishedAt = new Date().toISOString();
    database.pendingId = null;
    if (safeSave()) refreshSetup();
  });
  $('export-summary').addEventListener('click', () => {
    exportSummary = download([session], false);
    $('export-note').textContent =
      'Download pedido. Confirme que guardou o ficheiro. Os eventos são opcionais.';
  });
  $('export-events').addEventListener('click', () => download([session], true));
  $('new-participant').addEventListener('click', () => {
    if (
      !exportSummary &&
      !confirm(
        'Ainda não pediu o resumo CSV. Continuar sem o descarregar agora? Os dados continuam neste navegador.',
      )
    )
      return;
    $('participant-number').value = Number(session.meta.participant_number) + 1;
    $('participant-code').value = '';
    $('consent').checked = false;
    refreshSetup();
  });
  $('export-all-summary').addEventListener('click', () =>
    download(database.sessions, false),
  );
  $('export-all-events').addEventListener('click', () =>
    download(database.sessions, true),
  );
  $('emergency-summary').addEventListener('click', () =>
    download(database.sessions, false),
  );
  $('emergency-events').addEventListener('click', () =>
    download(database.sessions, true),
  );
  $('return-setup').addEventListener('click', refreshSetup);

  // Enforce the selected input type; record interruptions without pausing time.
  const root = $('keyboard');
  root.addEventListener(
    'pointerdown',
    (e) => {
      pointer = {
        type: e.pointerType || 'mouse',
        x: e.clientX,
        y: e.clientY,
        time: performance.now(),
      };
      if (
        active &&
        (pointer.type === 'touch' ? 'touch' : 'mouse') !== session.meta.input_device
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  root.addEventListener(
    'click',
    (e) => {
      const type = e.pointerType || (pointer && pointer.type) || 'mouse';
      if (
        active &&
        (e.detail === 0 ||
          (type === 'touch' ? 'touch' : 'mouse') !== session.meta.input_device)
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (!active) return;
      if (e.altKey && e.shiftKey && e.code === 'KeyX') {
        e.preventDefault();
        interrupt('researcher_stop');
        active = false;
        trial.status = 'interrupted';
        trial.finishedAt = new Date().toISOString();
        cleanup();
        cleanup = () => {};
        if (safeSave()) refreshSetup();
        return;
      }
      if (e.key.length === 1 || ['Backspace', 'Delete', 'Enter'].includes(e.key))
        e.preventDefault();
    },
    true,
  );
  document.addEventListener(
    'paste',
    (e) => {
      if (active) e.preventDefault();
    },
    true,
  );
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) interrupt('visibility_hidden');
  });
  window.addEventListener('blur', () => interrupt('window_blur'));
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => interrupt('viewport_resize'), 150);
  });
  window.addEventListener('beforeunload', (e) => {
    if (database.pendingId) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  try {
    const saved = localStorage.getItem(STORAGE);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed.schema !== 2 || !Array.isArray(parsed.sessions))
        throw Error('Formato dos dados guardados incompatível.');
      database = parsed;
    }
    save();
    refreshSetup();
  } catch (error) {
    fail(`Não foi possível abrir o armazenamento local: ${error.message}`);
  }
})();
