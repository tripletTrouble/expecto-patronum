# Nested categories TDD evidence

## Source plan

The journeys and acceptance criteria were derived from the nested category implementation plan in the task conversation.

## User journeys

- As a teacher, I want to create a category under another category, so that I can organize subjects such as `Matematika > Aljabar`.
- As a teacher, I want to move a category within my own category tree, so that I can correct the hierarchy later.
- As a teacher, I want invalid parents and cycles rejected, so that the category tree stays valid.
- As a teacher, I want to open a category and see its direct subcategories and questions, so that Workspace navigation follows the hierarchy.
- As a teacher, I want category choices in question and exam forms to show hierarchy indentation, so that I can select the intended category.

## TDD evidence

### RED

- `bun run test -- test/unit/teacher-categories.test.ts` failed with 5 intended failures for parent creation, invalid parents, cycles, child deletion, and hierarchical list data.
- `bun run test -- test/unit/category-tree.test.ts` failed because `getCategoryPath` was not implemented.
- `bun run test -- test/unit/category-tree.test.ts` failed because collapsed-tree filtering was not implemented.

### GREEN

- `bun run test -- test/unit/teacher-categories.test.ts test/unit/category-tree.test.ts` passed with 13 tests.
- `bun run test -- test/unit/category-tree.test.ts` passed with 6 tests after adding breadcrumb, active-parent, collapse, and modal-title helpers.
- The latest full `bun run test` run reached 384 passing tests but stopped on one unrelated existing rich-text table sanitization failure in `test/unit/rich-text-editor-utils.test.ts`; two integration files remain skipped unless `M2_INTEGRATION=1` is configured.
- `set -a; . .env; set +a; M2_INTEGRATION=1 bun run test -- test/integration/m2-api.integration.test.ts` passed with 7 integration tests.
- `bun run typecheck` passed.
- `bunx prisma validate` passed.
- `bunx prisma migrate deploy` applied `20261220000000_add_nested_categories` to the configured local database.
- `bunx prisma migrate status` reported `Database schema is up to date!`.
- `bun run build` passed.
- Focused ESLint over the changed nested-category files passed with no errors.
- `bunx prisma migrate deploy` was attempted against the configured local PostgreSQL database and could not connect because the local database service was unavailable.

## Test specification

| # | Guarantee | Test | Type | Result |
|---|---|---|---|---|
| 1 | Category responses include `parentId` and child counts. | `test/unit/teacher-categories.test.ts` | Unit | PASS |
| 2 | A child category verifies that its parent belongs to the teacher. | `test/unit/teacher-categories.test.ts` | Unit | PASS |
| 3 | Foreign parents are rejected. | `test/unit/teacher-categories.test.ts` | Unit | PASS |
| 4 | Moving a category below a descendant is rejected. | `test/unit/teacher-categories.test.ts` | Unit | PASS |
| 5 | Categories with children cannot be deleted. | `test/unit/teacher-categories.test.ts` | Unit | PASS |
| 6 | Category options are ordered and indented by depth. | `test/unit/category-tree.test.ts` | Unit | PASS |
| 7 | Breadcrumb paths resolve from a nested category to its root. | `test/unit/category-tree.test.ts` | Unit | PASS |
| 8 | The API creates and lists a nested category. | `test/integration/m2-api.integration.test.ts` | Integration | PASS |
| 9 | Workspace exposes the category tree, category actions, breadcrumbs, and direct-question scope. | Right-side browser at `/teacher/questions` | E2E/manual | PASS |
| 10 | Workspace creates categories under the active folder and creates questions with the active category query. | Right-side browser at `/teacher/questions` | E2E/manual | PASS |
| 11 | Category descendants can be collapsed and expanded without losing sibling categories. | `test/unit/category-tree.test.ts` and right-side browser | Unit + E2E/manual | PASS |
| 12 | Category creation submits with Enter and category modals no longer show a parent selector. | Right-side browser at `/teacher/questions` | E2E/manual | PASS |
| 13 | Category creation modal title explains the active destination path. | `test/unit/category-tree.test.ts` and right-side browser | Unit + E2E/manual | PASS |

## Coverage and known gaps

Coverage could not be generated because `@vitest/coverage-v8` is not installed. Adding that dependency was outside the requested change.

The Workspace uses direct questions for the selected category. Parent category views do not aggregate descendant questions.

The browser flow verified category collapse/expand, Enter submission, and the simplified category modal. Temporary test data was deleted; existing local categories were left unchanged.

## Merge evidence

Checkpoint commits could not be created because this workspace exposes `.git` as read-only. The working tree contains the RED and GREEN evidence above without rewriting the existing branch history.
