# Keyboard Lab

Client-side HCI experiment for comparing an unchanged QWERTY keyboard with a student redesign. No server, installation or dashboard. Open `index.html` after extracting the whole ZIP. All source files are formatted, commented plain text.

## Student changes

Edit **our-script.js** and **our-style.css**. The teacher can edit any source file; students should leave the experiment engine, reference keyboard, phrase selection and built-in measures unchanged.

- `StudentKeyboard.init(root, api)` builds the design and may return a cleanup function for timers/global listeners.
- `StudentKeyboard.update(root, state)` runs initially and after each edit. Do not insert text from this function.
- `StudentKeyboard.metrics` optionally defines extra per-trial CSV columns. See **METRICS.md**.
- Scope CSS selectors to `#keyboard.design`. The reference keyboard is built independently.

During entry, the page shows only the target, current transcription and keyboard. The keyboard area is 300 px high and up to 900 px wide, shrinking on narrower viewports. Keep the collection device/window consistent.

**Rule:** do not use the target, engine state or evaluation/practice phrases for keyboard adaptation. Only the entered text and general language resources may guide it. Post-trial metric functions may compare the target and transcription after timing stops. These are code-review rules, not a security sandbox.

## Configure and run a participant

1. Explain the task and follow the study's information/consent procedure. The checkbox records researcher confirmation, not a signature or replacement consent form.
2. Enter group, design version, anonymous participant code, sequential participant number, class membership, input type and consent-procedure reference.
3. Set practice and measured trials **per keyboard**. The screen recommends **1 practice + 3 measured trials**, or eight phrases in total. Supported: 0–5 practice, 1–12 measured. Keep the same settings for the whole study.
4. The participant completes both keyboard blocks. Each begins with the configured practice, followed by measured trials. Correcting is optional; Concluir accepts errors.
5. Download the **summary CSV** after the session. Raw events are an optional download under a disclosure panel.

Consecutive participant numbers cross keyboard order and A/B phrase allocation in four-person blocks. Numbers 1 and 3 test baseline first; 2 and 4 test the design first. Numbers 1–2 allocate baseline=A/design=B; 3–4 reverse that mapping. Coordinate numbers and anonymous codes across devices.

Timing starts at the first edit and ends with Concluir. Physical typing, pasting and keyboard activation of on-screen keys are disabled for this pointing task. Mouse/trackpad and touch are separate settings. These are experimental constraints, not general accessibility recommendations.

## Compact summary CSV

One row per trial attempt, including practice. The default CSV has **18 columns**:

| Column | Meaning |
|---|---|
| `participant`, `group`, `version` | Anonymous participant code, group and design version |
| `setup` | Counts per keyboard, e.g. `1p-3t` |
| `input`, `student` | Input type and membership of the course |
| `condition`, `phase` | `baseline` / `design`; `practice` / `measured` |
| `trial`, `attempt` | Trial number within its phase/keyboard, and restart attempt |
| `status`, `interrupted` | Completion status and whether an interruption was recorded |
| `seconds` | First edit to Concluir, in seconds |
| `wpm` | `max(0, typed characters − 1) × 12 / seconds`; five characters per word |
| `error_pct` | 100 × Levenshtein distance / longer of target and typed lengths |
| `actions` | Accepted insert, delete and replace actions; excludes Concluir/custom logs |
| `target`, `typed` | Presented phrase and final transcription |

Times, WPM and error percentages are rounded to three decimal places in the CSV; raw values stay in memory. Additional metrics append only their own `extra_…` columns. No consent timestamps, user agents, screen dimensions, phrase statistics, random seeds or similar administrative fields clutter the main CSV. Those internal session details remain locally stored.

For the main analysis, use `phase = measured`, `status = complete`, inspect interruptions and check that each participant completed the expected number of trials. Define consistent criteria for interrupted attempts and incomplete sessions. The participant is the comparison unit: repeated trials are not independent participants. Interpret speed and errors together. A slower redesign can still support a good report if the decisions and findings are well analysed.

The optional event CSV has 14 columns: participant/group/version, condition/phase/trial/attempt, event number/time, operation/value, resulting text and selection coordinates. It is useful for offline calculations, but is no longer required before moving to the next participant.

Files are UTF-8 CSV with BOM, comma separators and quoted cells. Import explicitly in Excel/Sheets if your locale expects a different separator. Researcher identifiers beginning with formula characters are protected with an apostrophe. Combine devices' exports by concatenating rows and retaining one header; coordinate unique participant codes for each group/version.

## Keyboard API

```js
api.getState(); // { text, nextLetters, hasStarted }
api.insert('a');
api.backspace();
api.replaceLastWord('palavra');
api.finish();
api.logEvent('suggestion_selected', 'palavra'); // optional instrumentation
```

`insert` accepts 1–80 lowercase a–z characters/spaces. `replaceLastWord` accepts 1–40 lowercase letters, replaces the text since the last space and does not append a space. Editing is at the end of the transcription. Each insertion must follow a deliberate participant action. The engine owns the text; do not edit its DOM element directly.

Keep a Concluir key with `data-action="finish"`, disabled until `state.hasStarted`. The starter is intentionally identical to baseline. **EXAMPLE.md** illustrates a possible highlighting intervention; no prediction improvement is pre-applied.

## Corpus and balancing

The supplied Portuguese corpus is preserved in `resources/proverbs.txt`: 535 original lines. Prepared pools contain 348 evaluation phrases in 174 matched pairs, 24 practice phrases and 74 independent model-training phrases. Pools are disjoint. Frases retain the original lowercase, unaccented wording.

Matched phrases differ by at most two characters and one word. Selection also considers character frequencies, repeated letters and QWERTY row transitions. Runtime sampling spreads measured trials across short/medium/long strata as evenly as possible, without repeated phrases. Both keyboards receive the same stratum sequence and opposite members of the matched pairs. With the recommended three measured trials, block totals differ by at most four characters and two words. For other counts, the limits scale as documented in **CORPUS.md**.

This represents the supplied proverbs, not Portuguese generally, and does not establish equal empirical difficulty. See CORPUS.md for exclusions and quantitative checks. The prediction model uses only the independent training pool. All 26 letter keys remain available, including letters absent from this corpus.

## Local storage and recovery

Data is saved after each edit in this browser/profile under `keyboard-lab-client-v2`. Nothing is uploaded. Moving the folder, changing browsers/profiles, private browsing or clearing storage can make data unavailable. Download the CSV after every participant and back it up. If `file://` storage is blocked by your browser, host the folder on a static institutional web area instead.

A reload allows resuming the pending session. Only the interrupted phrase restarts; the earlier attempt is retained and labelled. Extra exposure to that phrase is a limitation to consider in analysis. Window changes/hidden tabs/resizing mark an interruption but do not stop the clock. **Alt+Shift+X** is the researcher stop shortcut. An incomplete session can be ended without deleting its trials. Existing default-count sessions remain readable after this update.

The main export can be generated for one session or all locally held sessions. There is no automatic grading or central collection. Export and confirm backups before clearing local data according to your study's retention procedure.

## Files and testing

- `index.html`, `base.css`, `engine.js`: screens, reference keyboard and collection flow.
- `core.js`: sampling, prediction, edits, measures, extension metrics and CSV exports.
- `corpus.js`: formatted data; ordinary scripts work without fetch/server.
- `our-script.js`, `our-style.css`: student editing points.
- `tools/build_corpus.py`: reproducible instructor corpus preparation.
- `tests/`: logic and interface-flow checks; optional browser test.

Run logic checks with `node --test tests/core.test.cjs`. For DOM checks, install the test-only dependency `jsdom` and run `node --test tests/dom.test.cjs`. The experiment itself needs none of these dependencies. The optional Playwright test expects an installed Chromium; pilot layout and downloads on the collection device.
