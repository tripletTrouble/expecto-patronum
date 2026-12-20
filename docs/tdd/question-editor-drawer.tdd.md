# Question editor drawer TDD evidence

## Source plan

No plan file was provided. The journeys were derived from the request to replace question creation navigation with a drawer and block-based editing.

## User journeys

- As a teacher, I want to open question creation from a selected category without leaving Workspace, so that I keep the category context.
- As a teacher, I want the drawer title to include the full category path, so that I know where the question will be created.
- As a teacher, I want to edit the question body and each option in focused dialogs, so that saved content is shown as readable preview blocks.
- As a teacher, I want the question and option blocks side by side on large screens, so that I can compare them while editing.
- As a teacher, I want question types presented as radio cards, so that I can compare the available formats before choosing one.
- As a teacher, I want to insert tables in option content, so that tabular answer choices remain intact when saved.
- As a teacher, I want to edit an existing question from Workspace in the same drawer flow as creation, so that I can update its blocks without leaving the category context.
- As a teacher, I want the question list to stay hidden until I select a category, so that the workspace does not show an unscoped question list.
- As a teacher, I want each question row to show its type and render inline formulas, so that I can identify and read questions directly from Workspace.

## TDD evidence

### RED

- `bun run test -- test/unit/question-editor-blocks.test.ts` initially failed with `TypeError: questionEditTitle is not a function` after the edit-title test was added.
- The added question-type badge test initially failed with `TypeError: questionTypeLabel is not a function`.

### GREEN

- `bun run test -- test/unit/question-editor-blocks.test.ts` passed with 5 tests.
- `bun run test` passed with 394 tests and 8 skipped tests.
- `bun run typecheck` passed.
- `git diff --check` passed.
- Manual E2E in the right browser at `/teacher/questions` verified category selection, the drawer title `Buat soal di Matematika - Aljabar`, the full question editor dialog, the full option editor dialog, and rendered question/option preview blocks after saving.
- Manual E2E at the large browser viewport verified the category selector is hidden in the creation drawer, question and option blocks render side by side, and dragging inside the drawer does not move it.
- Manual E2E verified question type cards update the selected type and answer controls, the question block fills the column height, and the explanation and preview controls are hidden.
- Manual E2E verified the option editor exposes table controls and retains an inserted table after saving and reopening the option.
- Manual E2E at `/teacher/questions` opened the first question's `Ubah` action without navigation, showed `Ubah soal di Matematika - Alajabar`, loaded the existing question and options, saved edited question and option blocks, closed the drawer, and showed the updated question preview in the workspace.
- Manual E2E verified that the question section is absent before a category is selected, then shows type badges and a rendered `1/4 + 2/3` formula after selecting `Matematika > Alajabar`.

## Test specification

| # | Guarantee | Test | Type | Result |
|---|---|---|---|---|
| 1 | A nested category path produces the requested drawer title. | `test/unit/question-editor-blocks.test.ts` | Unit | PASS |
| 2 | Question type and matching side produce clear option-dialog labels. | `test/unit/question-editor-blocks.test.ts` | Unit | PASS |
| 3 | Workspace opens creation in a drawer and stays on `/teacher/questions`. | Right-side browser | E2E/manual | PASS |
| 4 | Saving the question dialog renders the question as a preview block. | Right-side browser | E2E/manual | PASS |
| 5 | Saving an option dialog renders the option as a preview block. | Right-side browser | E2E/manual | PASS |
| 6 | Large screens show question and option blocks horizontally while the drawer stays fixed. | Right-side browser | E2E/manual | PASS |
| 7 | Question types use radio cards and update the editor when selected. | Right-side browser | E2E/manual | PASS |
| 8 | The question block fills the column and temporary explanation/preview controls are absent. | Right-side browser | E2E/manual | PASS |
| 9 | Option content keeps table markup and cell attributes through sanitization. | `test/unit/rich-text-editor-utils.test.ts` and `test/unit/question-validation.test.ts` | Unit | PASS |
| 10 | Existing questions open in the creation-equivalent drawer, preserve their content, and save block edits back to Workspace. | Right-side browser at `/teacher/questions` | E2E/manual | PASS |
| 11 | The question card is hidden without a selected category. | Right-side browser at `/teacher/questions` | E2E/manual | PASS |
| 12 | Question rows show localized type badges. | `test/unit/question-editor-blocks.test.ts` and right-side browser | Unit + E2E/manual | PASS |
| 13 | Inline LaTeX in question bodies renders as KaTeX in the list. | `test/unit/math-renderer.test.ts` and right-side browser | Unit + E2E/manual | PASS |

## Coverage and known gaps

Coverage was not generated because `@vitest/coverage-v8` is not installed. Focused ESLint for the changed edit-flow files passed. The existing `/teacher/questions/new` route remains available for direct navigation; Workspace create and edit actions use drawers.

## Merge evidence

Checkpoint commits could not be created because `.git` is read-only in this workspace. RED and GREEN evidence was captured directly in the working tree.
