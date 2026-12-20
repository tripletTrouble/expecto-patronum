# Grading rules TDD evidence

## Source plan

No plan file was provided. The user journey and acceptance criteria were derived from the requested grading rule change.

## User journey

As a teacher or student, I want TRUE/FALSE and MATCHING questions to use all-or-nothing scoring, so that a question is worth one point only when every answer is correct.

## RED and GREEN evidence

- RED command: `bun run test -- test/unit/grading.test.ts test/unit/teacher-questions.test.ts`
- RED result: 9 tests failed because TRUE/FALSE and MATCHING still awarded partial points and their server-derived points were greater than one.
- GREEN command: `bun run test`
- GREEN result: 58 test files passed, 2 skipped; 405 tests passed, 8 skipped.

## Test specification

| What is guaranteed | Test file | Result |
| --- | --- | --- |
| TRUE/FALSE awards one point only when every statement is correct | `test/unit/grading.test.ts` | PASS |
| MATCHING awards one point only when every pair is correct | `test/unit/grading.test.ts` | PASS |
| TRUE/FALSE and MATCHING derive one maximum point | `test/unit/teacher-questions.test.ts` | PASS |
| Existing stale stored points are normalized to one in new attempt snapshots | `test/unit/exam-snapshot.test.ts` | PASS |
| Attempt totals use one maximum point for TRUE/FALSE and MATCHING | `test/unit/grading.test.ts` | PASS |

## Additional verification

- `bun run typecheck` passed.
- `bun run lint` passed.
- `bun run test -- --coverage` was not available because `@vitest/coverage-v8` is not installed. No dependency was added.
