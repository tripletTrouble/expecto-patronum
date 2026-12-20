# Table editor TDD evidence

## Source plan

No plan file was provided. The journey was derived from the request to add table support to the current text editor.

## User journey

As a teacher, I want to insert and edit a table in a question body, so that I can present tabular question content clearly.

## TDD evidence

### RED

- `bun run test -- test/unit/rich-text-editor-utils.test.ts` failed the new `keeps safe table markup in the full editor` test because table markup was sanitized to an empty string.
- The cursor regression test failed because the editor sync helper was not implemented; browser reproduction showed the second character typed in the first header moved to the last cell.

### GREEN

- `bun run test -- test/unit/rich-text-editor-utils.test.ts test/unit/rich-text-editor-schema.test.ts` passed with 9 tests.
- `bun run test` passed with 53 test files passing, 2 skipped, and 388 tests passing.
- `bun run typecheck` passed.
- `bun run build` passed.
- Focused ESLint over the changed TypeScript, Vue, and test files passed.

## Test specification

| # | Guarantee | Test | Type | Result |
|---|---|---|---|---|
| 1 | Full-editor content keeps safe table, header, cell, and span attributes. | `test/unit/rich-text-editor-utils.test.ts` | Unit | PASS |
| 2 | Pasted table markup remains while scripts, styles, and unsafe markup are removed. | `test/unit/rich-text-editor-utils.test.ts` | Unit | PASS |
| 3 | The Tiptap table schema can insert a table with a header row and cells. | `test/unit/rich-text-editor-schema.test.ts` | Unit | PASS |
| 4 | Table rows and columns can be added and deleted, and the table can be removed. | `test/unit/rich-text-editor-schema.test.ts` | Unit | PASS |
| 5 | Question-body sanitization retains table markup while removing event handlers and unsafe elements. | `test/unit/question-validation.test.ts` | Unit | PASS |
| 6 | Sanitized model updates do not reset the Tiptap selection when table attributes differ only by sanitization. | `test/unit/rich-text-editor-utils.test.ts` and browser `/teacher/questions/new` | Unit + manual browser | PASS |

## Coverage and known gaps

Coverage could not be generated because `@vitest/coverage-v8` is not installed; `bun run test -- --coverage` stopped with that missing-dependency error. Adding a coverage dependency was outside this requested feature.

The table toolbar inserts a 3×3 table with a header row. Tiptap's built-in table keyboard behavior allows tab navigation and adds a row at the end. Compact answer-option editing remains inline-only.

The repository's full `bun run lint` command still reports pre-existing formatting errors in unrelated working-tree files. Focused ESLint for the changed files passed.

## Merge evidence

Checkpoint commits could not be created because this workspace exposes `.git` as read-only. The RED and GREEN results above were run directly in the working tree without rewriting existing branch history.
