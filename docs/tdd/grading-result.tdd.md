# Complex grading and result display TDD evidence

## Source plan

No plan file was provided. The user journeys and acceptance criteria were derived from the request and its clarification that a complex multiple-choice answer is worth one point.

## User journeys

- As a student, I want a complex multiple-choice question to award one point only when I select the complete correct set.
- As a student, I want my result score shown as a large number without a percent sign, with the number of correct answers below it.

## RED and GREEN evidence

- RED command: `bun run test -- test/unit/grading.test.ts test/unit/teacher-questions.test.ts test/unit/exam-snapshot.test.ts test/unit/exam-result.test.ts`
- RED result: 10 tests failed because complex multiple-choice still used stored multi-point values and the result display helper did not exist.
- GREEN command: `bun run test -- test/unit/grading.test.ts test/unit/teacher-questions.test.ts test/unit/exam-snapshot.test.ts test/unit/teacher-exams.test.ts test/unit/teacher-exam-questions.test.ts test/unit/exam-result.test.ts test/unit/get-attempt.test.ts test/unit/submit-attempt-handler.test.ts test/unit/finalize-attempt.test.ts`
- GREEN result: 9 test files passed; 112 tests passed.

### Follow-up score displays

- RED command: `bun run test -- test/unit/exam-result.test.ts`
- RED result: 2 tests failed because the shared finished-attempt label formatter did not exist.
- GREEN command: `bun run test -- test/unit/grading.test.ts test/unit/teacher-questions.test.ts test/unit/exam-snapshot.test.ts test/unit/teacher-exams.test.ts test/unit/teacher-exam-questions.test.ts test/unit/exam-result.test.ts test/unit/get-attempt.test.ts test/unit/submit-attempt-handler.test.ts test/unit/finalize-attempt.test.ts test/unit/student-dashboard.test.ts`
- GREEN result: 10 test files passed; 119 tests passed.

## Test specification

| # | What is guaranteed | Test file | Test type | Result |
|---|---|---|---|---|
| 1 | An exact complex multiple-choice answer earns one point regardless of the number of correct options | `test/unit/grading.test.ts` | unit | PASS |
| 2 | Attempt totals count every supported question as one point | `test/unit/grading.test.ts` | unit | PASS |
| 3 | New and existing snapshots normalize complex multiple-choice points to one | `test/unit/exam-snapshot.test.ts` | unit | PASS |
| 4 | Teacher question and exam summaries report one point for complex multiple-choice questions | `test/unit/teacher-questions.test.ts`, `test/unit/teacher-exams.test.ts`, `test/unit/teacher-exam-questions.test.ts` | unit | PASS |
| 5 | A 10-of-20 result displays `50` without a percent sign and shows `10 dari 20` beneath it | `test/unit/exam-result.test.ts` | unit | PASS |
| 6 | Finished-attempt labels on the student exam list use the numeric score and correct-answer count without `%` | `test/unit/exam-result.test.ts` | unit | PASS |

## Additional verification and known gaps

- `bun run lint` passed with 24 existing warnings and no errors.
- `bun run test` ran 407 tests successfully, but the suite exited non-zero because `@tiptap/extension-table` is missing from the installed modules for `test/unit/rich-text-editor-schema.test.ts`.
- `bun run typecheck` remains blocked by existing errors in the rich-text table setup and nested category Prisma client types; no errors were reported in the changed files.
- `bun run test -- --coverage` could not run because `@vitest/coverage-v8` is not installed. No dependency was added.
- Checkpoint commits could not be created because this workspace blocks writes under `.git`; RED and GREEN evidence was captured directly in the working tree.
