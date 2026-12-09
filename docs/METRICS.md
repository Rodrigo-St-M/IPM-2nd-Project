# Adding metrics in student code

Edit the `metrics` object in **our-script.js**. Each function adds a CSV column prefixed with `extra_`. It runs after the trial has ended, for both the reference and redesigned keyboard. No engine changes are needed.

For example:

```js
metrics: {
  backspaces(data) {
    return data.events.filter(event => event.operation === 'backspace').length;
  },

  characters_per_second(data) {
    if (!data.durationMs) return null;
    return data.transcription.length / (data.durationMs / 1000);
  },

  suggestion_selections(data) {
    return data.events.filter(
      event => event.operation === 'custom_suggestion_selected'
    ).length;
  }
},
```

This adds `extra_backspaces`, `extra_characters_per_second` and `extra_suggestion_selections` to the normal summary CSV. The starter's metrics object is empty, so it adds no columns until you choose a metric.

## Available data

The function receives a detached, read-only object:

```js
{
  condition: 'baseline', // or 'design'
  phase: 'measured',    // or 'practice'
  target: 'frase apresentada',
  transcription: 'texto escrito',
  durationMs: 8500,
  events: [
    {
      operation: 'insert',
      value: 'a',
      t: 0,               // milliseconds since the first edit
      textAfter: 'a',
      inserted: 1,
      removed: 0,
      pointerType: 'mouse',
      x: 250,             // viewport coordinates, when available
      y: 400
    }
  ]
}
```

The target is available **only for this post-trial analysis**. It must never be read or used by `init`, `update`, key handlers, prediction or any other keyboard adaptation. The live `api.getState()` still contains only the entered text and independent predictions.

Operations include `insert`, `backspace`, `replaceLastWord`, `finish`, interruption events, and optional `custom_…` events. Filter to the operations that are relevant to your metric; do not assume every event is a keystroke. The first edit starts timing, and Concluir ends it. Coordinates describe selections, not a continuous pointer trajectory.

Return a finite number, a string, a boolean or `null` for a missing value. Use names containing lowercase letters, digits and underscores, beginning with a letter. Names may have up to 40 characters. Built-in columns cannot be overwritten because custom columns use the `extra_` prefix.

If a metric throws an error, its cell is left empty and a warning appears at session end; the completed trial is retained. A failed metric must not invalidate the participant's data. Values are calculated and saved at trial completion. Editing a metric later does not silently recalculate historical sessions. Use the optional raw-event CSV for further offline calculations on existing data.

## Recording events for your own metrics

Inside a participant action handler, you can log an event without editing text:

```js
suggestionButton.addEventListener('click', () => {
  api.logEvent('suggestion_selected', word);
  api.replaceLastWord(word);
});
```

`logEvent(name, value)` records an event called `custom_<name>`. The value may be text, a number or a boolean. It does not count as an edit action, start timing, change the transcription or update the keyboard. Events before the first edit have time zero. Keep logging lightweight; it is synchronous and, like the regular event recorder, adds some execution overhead.

Do not insert text automatically from metric functions or call the editing API from them. Keep these functions pure: calculate and return a result.
