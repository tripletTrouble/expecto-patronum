# Student dashboard TDD evidence

## Source plan

Journeys were derived from the approved dashboard request in the conversation.

## User journeys

- As an approved student, I want dashboard cards for attempt count and graded score summaries so that I can see my progress.
- As an approved student, I want to view my past attempts so that I can continue an unfinished exam or open a finished result.
- As an approved student, I want to enter an exam code so that I can open the exam flow.
- As an exam participant, I want separate class and number fields so that the server stores the identifier as `class-number`.

## TDD task report

### RED

Command

```text
bun run test -- test/unit/student-dashboard.test.ts test/unit/exam-attempt-schema.test.ts
```

The new dashboard test failed because `server/utils/student-dashboard` did not exist. The updated schema test failed because `className` and `number` were not accepted by the previous schema.

### GREEN

Command

```text
bun run test
```

Result

```text
Test Files  58 passed | 2 skipped (60)
Tests       404 passed | 8 skipped (412)
```

The passing tests cover dashboard calculations, expired and resumable attempt actions, student-only endpoint authorization, student-owned attempt queries, and class-number identifier construction.

## Test specification

| # | Guarantee | Test | Type | Result |
|---|---|---|---|---|
| 1 | Dashboard summary counts attempts and calculates highest, lowest, and average graded percentages | `test/unit/student-dashboard.test.ts` | unit | PASS |
| 2 | Empty graded data returns empty score cards | `test/unit/student-dashboard.test.ts` | unit | PASS |
| 3 | An unfinished attempt past its deadline opens the result flow | `test/unit/student-dashboard.test.ts` | unit | PASS |
| 4 | A current unfinished attempt opens the continue flow | `test/unit/student-dashboard.test.ts` | unit | PASS |
| 5 | Student endpoints require the `STUDENT` role | `test/unit/student-dashboard-handler.test.ts`, `test/unit/student-exams-handler.test.ts` | unit | PASS |
| 6 | Attempt queries are scoped to the authenticated student and exclude snapshots | `test/unit/student-dashboard-query.test.ts` | unit | PASS |
| 7 | Class and number are trimmed and combined as `class-number` | `test/unit/exam-attempt-schema.test.ts`, `test/unit/start-attempt.test.ts` | unit | PASS |

## Verification

```text
bun run lint     PASS
bun run typecheck PASS
bun run test     PASS, 404 passed and 8 skipped
```

Coverage was requested with `bun run test -- --coverage`, but the repository does not include `@vitest/coverage-v8`. No dependency was added because the task did not authorize dependency changes.

## Decisions and known gaps

- Score cards use percentages so results from exams with different maximum scores remain comparable. The UI displays the percent sign.
- Class and number remain optional as a pair to preserve the existing optional participant identifier behavior. When provided, both fields are required together and are stored in the existing `guestIdentifier` column.
- Expired in-progress attempts expose the result action. Opening the result endpoint performs the existing server-side finalization and grading flow.
- No browser E2E suite exists in the repository, so the critical behavior is covered by unit and endpoint handler tests.
