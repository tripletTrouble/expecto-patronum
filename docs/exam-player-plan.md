# Exam player implementation plan

This plan covers [#111](https://github.com/tripletTrouble/expecto-patronum/issues/111), [#112](https://github.com/tripletTrouble/expecto-patronum/issues/112), and [#113](https://github.com/tripletTrouble/expecto-patronum/issues/113) on `feat/exam-player`, branched from the refreshed `origin/main` at `c801121`.

## Current contract and constraints

- `app/components/exam/question-player.ts` defines the client-safe question and answer types and maps all four question types to `QuestionPlayerPlaceholder.vue`.
- `server/utils/exam-snapshot.ts` removes `isCorrect` and `matchKey` before a snapshot reaches the browser. Player components must continue to receive only `ClientExamQuestion` data.
- `server/utils/save-answer.ts` already validates the answer payloads expected by the player:
  - `SINGLE` and `MULTIPLE` emit an array of option IDs.
  - `TRUE_FALSE` emits an object keyed by statement ID with boolean values for answered statements.
  - `MATCHING` emits an array of unique `{ leftId, rightId }` pairs.
- `app/pages/exam/[code]/take.vue` restores `answers[questionId]`, passes it to the active player, and autosaves every `update:answer` event. The player components should remain controlled by `answer` and emit only `update:answer`.
- Rich text must continue through the M2 sanitizer and `renderRichText`. Components must never inject unsanitized content or receive answer-key fields.
- Existing CSS in `app/assets/css/main.css` provides safe rich-text wrapping and image sizing. New player styles should be scoped to the player components and preserve the 360 px layout requirement.

## Shared implementation

1. Replace the placeholder entries in `app/components/exam/question-player.ts` with concrete components for `SINGLE`, `MULTIPLE`, `TRUE_FALSE`, and `MATCHING`.
2. Keep the shared component props as `{ question: ClientExamQuestion, answer: QuestionAnswer }` and the shared event as `update:answer`.
3. Add narrow answer types and reusable helpers where they clarify the contract. Empty answers must be representable so clearing a response deletes the saved answer through the existing API.
4. Reuse one safe rich-text rendering path for the question body and option or statement content. Render images with lazy loading and dimensions that reserve space where the source markup provides them. Do not add a dependency or change the server snapshot.
5. Use native semantic controls where possible. Every group needs a visible or programmatic label, keyboard operation, `focus-visible` styling, and touch targets large enough for phone use.
6. Keep all user-facing text in Indonesian and keep component-specific strings next to the component.

## Issue #111: single and multiple choice players

### Files

- Add `app/components/exam/SingleChoicePlayer.vue`.
- Add `app/components/exam/MultipleChoicePlayer.vue`.
- Update `app/components/exam/question-player.ts` to register both components.
- Add focused component tests under `test/unit/` for both players.

### Behaviour

- Render the sanitized question body and each sanitized option through the shared renderer.
- Use a labelled radio group for `SINGLE`. Selecting an option emits `[optionId]`; selecting the already-selected option is not required to clear it, while `Hapus jawaban` emits `[]`.
- Use a labelled checkbox group for `MULTIPLE`. Any combination is allowed, and the component shows a short Indonesian hint that more than one answer can be correct. Toggling updates an array of selected IDs, including returning to `[]` when all checked options are turned off.
- Normalise the incoming saved answer to the relevant control state. Ignore IDs that are absent from the current client snapshot rather than rendering invalid selections.
- Make option content wrap long text, wide images, and formulas within the option surface at 360 px. Use lazy image loading without changing the safe HTML renderer.

### Tests

- Select, change, clear, and restore selections for both types.
- Verify the emitted value is an option-ID array, with one ID maximum for `SINGLE` and unique IDs for `MULTIPLE`.
- Verify the multiple-choice hint and labelled groups are rendered.
- Verify rendered content uses the safe renderer and no answer-key field is consumed.

## Issue #112: true/false player

### Files

- Add `app/components/exam/TrueFalsePlayer.vue`.
- Update `app/components/exam/question-player.ts` to register it.
- Add focused component tests under `test/unit/`.

### Behaviour

- Treat each `TRUE_FALSE` option as a statement. Render its sanitized content with a two-choice control labelled `Benar` and `Salah`.
- Keep unanswered statements out of the emitted object. Choosing a value sets `{ [statementId]: boolean }`; clearing a statement removes that key. Clearing all statements emits `{}`.
- Restore only boolean values from `answer`, ignoring malformed or unknown keys.
- Show the answered count in Indonesian, such as `3 dari 5 pernyataan dijawab`.
- Use a labelled group per statement with keyboard-operable controls, clear focus styling, and no horizontal overflow at 360 px.

### Tests

- Cover answering, changing, clearing one statement, clearing all statements, partial answers, and saved-answer restoration.
- Verify the emitted object contains only statement IDs and boolean values and the count updates correctly.
- Verify body and statement content use the safe renderer and no correctness information is displayed.

## Issue #113: matching player

### Files

- Add a small pure pairing helper, preferably `app/components/exam/matching-pairs.ts`, with a unit test file under `test/unit/`.
- Add `app/components/exam/MatchingPlayer.vue`.
- Update `app/components/exam/question-player.ts` to register it.
- Add component tests under `test/unit/`.

### Pairing model

- Split snapshot options by `side` into left and right lists while preserving their supplied order. The server already shuffles only the right side.
- Represent the current state as unique `{ leftId, rightId }` pairs. Connecting a left item to a right item replaces that left item's previous pair and removes the right item from any previous left item, enforcing one use per right item.
- Tapping or activating a connected item again removes its pair. `Hapus semua` emits `[]`.
- Restore saved pairs through the helper, dropping malformed, duplicate, or unknown IDs.

### Interaction and layout

- Provide a two-column touch layout. Selecting a left item then a right item creates a pair, with a clear selected/focus state.
- Use SVG connectors only when the available width supports them. On narrow screens show an equivalent textual or numbered/colour pairing indicator so the relationship remains understandable without lines.
- Recompute connector geometry after resize, scroll, orientation changes, and image or formula load completion. Clean up listeners and observers on unmount.
- Give every item a keyboard path and an accessible text description of each active connection. Keep the entire layout free of sideways scrolling at 360 px.
- Render item content through the safe renderer and keep the SVG decorative or properly labelled without exposing answer keys.

### Tests and manual check

- Unit-test the pure helper for connect, replace, remove, one-use-per-right, restoration filtering, and emitted ordering.
- Component-test saved-pair restoration, tap/keyboard pairing, clearing, replacement, and emitted `{ leftId, rightId }[]` values.
- Verify resize and load-triggered redraw logic with DOM mocks where practical.
- Before the PR is opened, check the component by hand on one real phone and one desktop browser and record the devices or browsers and findings in the PR description, as required by #113.

## Delivery sequence

1. Add shared answer types/rendering helpers and the single/multiple components, then register them and run their tests.
2. Add the true/false component and tests, then verify saved answers through the existing take page and autosave flow.
3. Add the pure matching helper and tests before wiring the matching component. Add responsive connector behaviour, register it, and complete the manual device check.
4. Exercise the full player through `app/pages/exam/[code]/take.vue` with each question type, checking that reload restoration and autosave still use the existing endpoint shapes.

## Verification checklist

- `bun run typecheck`
- `bun run lint`
- `bun run test`
- Confirm the client payloads contain no `isCorrect` or `matchKey` and match the existing save-answer validator.
- Confirm all four map entries resolve to concrete players and the placeholder is no longer used for supported types.
- Confirm 360 px layouts, keyboard focus, accessible labels, Indonesian strings, and safe rich-text rendering.
- Confirm no server, schema, dependency, authentication, or scoring changes are introduced by this work.
