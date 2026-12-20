---
name: resolve-issue
description: Resolve issue at Github
---

## Workflow

1. Retrieve the stated issue, usually #<issue-number>, from Github using `gh` command (outside the sandbox). If not authenticated, ask human to authenticate.
2. Ensure that you are in `main` branch and update with remote, so try to pull, then read the repository carefully.
3. Summarize the issue into 1-2 sentences based on code fact and the issue.
4. Propose a plan to solve that issue, prefer a checklist about command that will be executed or files that will be modified or created.
5. **DO NOT** code before human approve you plan.
6. Always, work on new branch based on latest `main` branch, named using issue number and title. E.g. `11-foo-bar-buzz-bizz`
7. After approved, execute your plan, and only your plan, then update the plan checklist once you have done.
8. If nothing left, report to human about your job.
9. **DO NOT** claim OK or success without evidence or test.
10. After human approve your job, create PR on Github. You should:
      - Follow the template on `.github` folder.
      - Use @pr skill if applicable.
      - Explain whole your work in PR's body cleanly, and related issue

## Front-end area

While you work on front-end please use @front-end-egineer skill.

## Back-end Area

While you work on back-end, please follow the best practice and follow the official documentation of Nuxt. Use can utilize Nuxt MCP, when it available.
