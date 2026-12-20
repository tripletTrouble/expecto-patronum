---
name: pull-request-review
description: Reeview Pull Request at Github
---

## Workflow

1. Retrieve the stated PR, usually #<pr-number>, from Github and its related issue.
2. Start to review and verify the issue's acceptance or PR's checklist (if any) againts engineer's work (compapre with `main` branch).
3. Use @code-review skill, and review only the touched file only.
4. Focus on problem that make the feature or app to running well, especially on security issue or potiential bug that producen by current work/diff.
5. If you find a blocker, ensure that it is not out of scope. Consult with issue scope.
6. Blocker should be formatted like this:
    ```
    1. The blocker title
    Issue: Reason why your finding should be fixed, explain the impact to the application in a clean way.
    Evidence: File(s) and line(s)
    Suggestion: Your fix suggestion, should be clean to avoid edge case in future
    ```
7. Do not comment before your finding is verified by human.
8. If approved, publish as PR's comment at Github.