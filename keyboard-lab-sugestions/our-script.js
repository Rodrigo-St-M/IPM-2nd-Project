/* STUDENT FILE 1/2. Edit this file and our-style.css only.
 * Never use the target or evaluation/practice corpus in the live keyboard.
 * Post-trial metric functions may analyse the target after timing stops.
 * State: { text, nextLetters, hasStarted }. Predictions use TRAINING phrases only.
 * API: insert(string), backspace(), replaceLastWord(word), finish(), getState(), logEvent(name, value).
 * Every insertion/replacement must follow a deliberate participant action.
 */
let commonWords = [];

window.StudentKeyboard = {
  init(root, api) {
    const wordCounts = new Map();
    for (const phrase of window.KeyboardCorpus.training) {
      for (const word of phrase.split(' ')) {
        if (/^[a-z]+$/.test(word))
          wordCounts.set(word, (wordCounts.get(word) || 0) + 1);
      }
    }
    commonWords = [...wordCounts]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([word]) => word);

    const suggestions = document.createElement('div');
    suggestions.className = 'word-suggestions';
    suggestions.setAttribute('role', 'group');
    suggestions.setAttribute('aria-label', 'Sugestões de palavras');
    for (let i = 0; i < 3; i++) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'word-suggestion';
      button.hidden = true;
      button.addEventListener('click', () => {
        const word = button.dataset.word;
        if (!word) return;
        api.logEvent('suggestion_selected', word);
        api.replaceLastWord(word);
        api.insert(' '); // Completes the chosen word: saves pressing Space.
      });
      suggestions.append(button);
    }
    root.append(suggestions);

    for (const letters of ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']) {
      const row = document.createElement('div');
      row.className = 'key-row';
      for (const letter of letters)
        row.append(this.key(letter, () => api.insert(letter)));
      root.append(row);
    }
    const row = document.createElement('div');
    row.className = 'key-row';
    row.append(this.key('Apagar', () => api.backspace(), 'backspace'));
    row.append(this.key('Espaço', () => api.insert(' '), 'space'));
    const done = this.key('Concluir', () => api.finish(), 'finish');
    done.dataset.action = 'finish';
    row.append(done);
    root.append(row);

    return () => {}; // Remove any timers or document/window listeners you add.
  },
  // Optional per-trial metrics. Each named function adds an extra_<name> CSV
  // column, for BOTH keyboards. They run after timing stops, not during entry.
  // See METRICS.md for the snapshot fields and a complete example.
  metrics: {
    // Number of times the participant picked a suggestion (0 on the baseline).
    suggestion_selections(data) {
      return data.events.filter(
        event => event.operation === 'custom_suggestion_selected'
      ).length;
    },
    // Corrections made: shows whether suggestions lead to more errors.
    backspaces(data) {
      return data.events.filter(event => event.operation === 'backspace').length;
    },
  },

  key(label, action, extra = '') {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `key ${extra}`;
    button.textContent = label;
    button.dataset.letter = label === 'Espaço' ? ' ' : label;
    button.addEventListener('click', action);
    return button;
  },
  update(root, state) {
    // Keep the Concluir (finish) key behaviour.
    root.querySelector('[data-action="finish"]').disabled = !state.hasStarted;
    const prefix = state.text.slice(state.text.lastIndexOf(' ') + 1);
    const matches = commonWordSuggestions(prefix);
    const buttons = root.querySelectorAll('.word-suggestion');
    buttons.forEach((button, index) => {
      const word = matches[index];
      button.textContent = word || '';
      button.dataset.word = word || '';
      button.setAttribute('aria-label', word ? `Escrever ${word}` : '');
      button.hidden = !word;
    });

    function commonWordSuggestions(currentPrefix) {
      return commonWords
        .filter((word) => word.startsWith(currentPrefix) && word !== currentPrefix)
        .slice(0, 3);
    }
  },
};
