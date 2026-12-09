/* STUDENT FILE 1/2. Edit this file and our-style.css only.
 * Never use the target or evaluation/practice corpus in the live keyboard.
 * Post-trial metric functions may analyse the target after timing stops.
 * State: { text, hasStarted }.
 * API: insert(string), backspace(), replaceLastWord(word), finish(), getState(), logEvent(name, value).
 * Every insertion/replacement must follow a deliberate participant action.
 */
let commonWords = [];
// Rows of the redesigned keyboard. 'Espaço' spans two columns (see our-style.css).
const LAYOUT = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'Apagar'],
  ['z', 'x', 'c', 'v', 'Espaço', 'b', 'n', 'm', 'Concluir'],
];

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

    // QWERTY letter order on a compact 3 x 10 grid: no staggered rows, larger keys
    // and Space in the middle of the bottom row, closer to the letters.
    const grid = document.createElement('div');
    grid.className = 'key-grid';
    for (const token of LAYOUT.flat()) {
      if (token === 'Apagar')
        grid.append(this.key('Apagar', () => api.backspace(), 'backspace'));
      else if (token === 'Espaço')
        grid.append(this.key('Espaço', () => api.insert(' '), 'space'));
      else if (token === 'Concluir') {
        const done = this.key('Concluir', () => api.finish(), 'finish');
        done.dataset.action = 'finish';
        grid.append(done);
      } else grid.append(this.key(token, () => api.insert(token)));
    }
    root.append(grid);

    const unlockButton = document.createElement('button');
    unlockButton.type = 'button';
    unlockButton.className = 'pointer-unlock';
    unlockButton.textContent = '×';
    unlockButton.setAttribute('aria-label', 'Sair do modo de rato limitado');
    unlockButton.title = 'Sair do modo de rato limitado';
    unlockButton.hidden = true;
    unlockButton.addEventListener('click', () => document.exitPointerLock());
    root.append(unlockButton);

    const pointerCursor = document.createElement('span');
    pointerCursor.className = 'pointer-cursor';
    pointerCursor.setAttribute('aria-hidden', 'true');
    pointerCursor.style.visibility = 'hidden';
    root.append(pointerCursor);

    let pointerLockAttempted = false;
    let virtualX = 0;
    let virtualY = 0;
    let mouseDown = false;
    let pressedButton = null;
    let hoveredKey = null;
    let dispatchingVirtualClick = false;
    // Chromium on Windows sometimes reports bogus movementX/Y values while the
    // pointer is locked (mainly the first event after locking and when it
    // re-centres the hidden system cursor). Skipping them prevents cursor jumps.
    // A step is treated as bogus only if it is large AND much larger than the
    // recent movement: real fast moves build up gradually, browser glitches do not.
    const MAX_MOVEMENT_STEP = 200;
    let skipNextMove = false;
    let recentStep = 0; // smoothed size of recent movement steps (px)
    // Movements are accumulated and applied once per animation frame, so the
    // browser does not recalculate the layout on every mouse event.
    let pendingX = 0;
    let pendingY = 0;
    let frameRequest = 0;
    let cursorRadius = 0;

    function updateCursor() {
      // transform only moves the cursor on screen, without a layout pass.
      pointerCursor.style.transform =
        `translate(${virtualX}px, ${virtualY}px) translate(-50%, -50%)`;
    }

    function setVirtualPosition(x, y, bounds) {
      if (!cursorRadius) cursorRadius = pointerCursor.offsetWidth / 2;
      virtualX = Math.max(cursorRadius, Math.min(bounds.width - cursorRadius, x));
      virtualY = Math.max(cursorRadius, Math.min(bounds.height - cursorRadius, y));
      updateCursor();
      if (document.pointerLockElement === root) updateHoveredKey();
    }

    // Applies the movement accumulated since the last frame.
    function flushMovement() {
      if (frameRequest) {
        cancelAnimationFrame(frameRequest);
        frameRequest = 0;
      }
      if (!pendingX && !pendingY) return;
      const bounds = root.getBoundingClientRect();
      setVirtualPosition(virtualX + pendingX, virtualY + pendingY, bounds);
      pendingX = 0;
      pendingY = 0;
      if (mouseDown && pressedButton)
        pressedButton.classList.toggle('virtual-pressed', buttonAtCursor() === pressedButton);
    }

    function buttonAtCursor() {
      const bounds = root.getBoundingClientRect();
      const target = document.elementFromPoint(bounds.left + virtualX, bounds.top + virtualY);
      const button = target && target.closest('button');
      return button && root.contains(button) ? button : null;
    }

    function updateHoveredKey() {
      // Any button under the virtual cursor (keys, suggestions, unlock) gets hover
      // feedback, because the real :hover does not apply while the pointer is locked.
      const key = buttonAtCursor();
      if (hoveredKey === key) return;
      if (hoveredKey) hoveredKey.classList.remove('virtual-hover');
      hoveredKey = key;
      if (hoveredKey) hoveredKey.classList.add('virtual-hover');
    }

    function clearHoveredKey() {
      if (hoveredKey) hoveredKey.classList.remove('virtual-hover');
      hoveredKey = null;
    }

    function clearPressedButton() {
      if (pressedButton) pressedButton.classList.remove('virtual-pressed');
      pressedButton = null;
    }

    function onClick(event) {
      if (dispatchingVirtualClick || document.pointerLockElement === root) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (
        pointerLockAttempted ||
        event.pointerType === 'touch' ||
        !event.target.closest('button') ||
        typeof root.requestPointerLock !== 'function'
      )
        return;

      pointerLockAttempted = true;
      const bounds = root.getBoundingClientRect();
      setVirtualPosition(event.clientX - bounds.left, event.clientY - bounds.top, bounds);
      try {
        const result = root.requestPointerLock();
        if (result && typeof result.catch === 'function')
          result.catch((error) => {
            pointerLockAttempted = false;
            console.warn('Could not lock the pointer to the keyboard.', error);
          });
      } catch (error) {
        pointerLockAttempted = false;
        console.warn('Could not lock the pointer to the keyboard.', error);
      }
    }

    function onPointerLockChange() {
      const locked = document.pointerLockElement === root;
      pointerCursor.style.visibility = locked ? 'visible' : 'hidden';
      unlockButton.hidden = !locked;
      if (!locked) {
        clearHoveredKey();
        pointerLockAttempted = false;
        mouseDown = false;
        pendingX = 0;
        pendingY = 0;
        clearPressedButton();
      } else {
        skipNextMove = true;
        recentStep = 0;
        updateHoveredKey();
      }
    }

    function onPointerLockError() {
      pointerLockAttempted = false;
      console.warn('The browser did not allow the pointer to be locked.');
    }

    function onMouseMove(event) {
      if (document.pointerLockElement !== root) return;
      if (skipNextMove) {
        skipNextMove = false;
        return;
      }
      const step = Math.hypot(event.movementX, event.movementY);
      if (step > MAX_MOVEMENT_STEP && step > 8 * recentStep + 40) return;
      recentStep = 0.7 * recentStep + 0.3 * step;
      pendingX += event.movementX;
      pendingY += event.movementY;
      if (!frameRequest)
        frameRequest = requestAnimationFrame(() => {
          frameRequest = 0;
          flushMovement();
        });
    }

    function onMouseDown(event) {
      if (document.pointerLockElement !== root || event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      flushMovement(); // press exactly where the cursor is now
      mouseDown = true;
      pressedButton = buttonAtCursor();
      if (pressedButton) pressedButton.classList.add('virtual-pressed');
    }

    function onMouseUp(event) {
      if (document.pointerLockElement !== root || event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      flushMovement(); // release exactly where the cursor is now
      if (!mouseDown) return;
      mouseDown = false;
      const button = buttonAtCursor();
      const shouldClick = button && button === pressedButton;
      clearPressedButton();
      if (!shouldClick) return;
      const bounds = root.getBoundingClientRect();
      button.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          cancelable: true,
          pointerType: 'mouse',
          clientX: bounds.left + virtualX,
          clientY: bounds.top + virtualY,
          button: 0,
          buttons: 1,
        }),
      );
      dispatchingVirtualClick = true;
      try {
        button.dispatchEvent(
          new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }),
        );
      } finally {
        dispatchingVirtualClick = false;
      }
    }

    root.addEventListener('click', onClick);
    root.addEventListener('mousemove', onMouseMove);
    root.addEventListener('mousedown', onMouseDown);
    root.addEventListener('mouseup', onMouseUp);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('pointerlockerror', onPointerLockError);

    return () => {
      root.removeEventListener('click', onClick);
      root.removeEventListener('mousemove', onMouseMove);
      root.removeEventListener('mousedown', onMouseDown);
      root.removeEventListener('mouseup', onMouseUp);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('pointerlockerror', onPointerLockError);
      if (frameRequest) cancelAnimationFrame(frameRequest);
      if (document.pointerLockElement === root) document.exitPointerLock();
    };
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
    // Pointer travel (px) between consecutive selections: the mechanism behind
    // the redesigned layout. Uses the recorded click coordinates only.
    pointer_distance(data) {
      const points = data.events.filter(
        event => Number.isFinite(event.x) && Number.isFinite(event.y)
      );
      if (points.length < 2) return null;
      let total = 0;
      for (let i = 1; i < points.length; i++)
        total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
      return Math.round(total);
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
