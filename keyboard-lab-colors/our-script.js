/* STUDENT FILE 1/2. Edit this file and our-style.css only.
 * Never use the target or evaluation/practice corpus in the live keyboard.
 * Post-trial metric functions may analyse the target after timing stops.
 * State: { text, nextLetters, hasStarted }. Predictions use TRAINING phrases only.
 * API: insert(string), backspace(), replaceLastWord(word), finish(), getState(), logEvent(name, value).
 * Every insertion/replacement must follow a deliberate participant action.
 */
window.StudentKeyboard = {
  init(root, api) {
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
    // Uncomment to add your own column:
    // backspaces(data) {
    //   return data.events.filter(event => event.operation === 'backspace').length;
    // }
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
    // Manter o comportamento da tecla Concluir.
    root.querySelector('[data-action="finish"]').disabled = !state.hasStarted;
    },
};
