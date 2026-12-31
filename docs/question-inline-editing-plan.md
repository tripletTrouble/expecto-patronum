# Preview-first question authoring

Implement this plan in the teacher question editor. Read [AGENTS.md](../AGENTS.md) and inspect the working tree first. At planning time, the editor, form utilities and Workspace page contain local changes. Build on them and preserve unrelated work. The per-field dialogs, large type cards and side-by-side panels in [the earlier drawer journeys](tdd/question-editor-drawer.tdd.md) are superseded here. Keep the Workspace drawer itself.

## Target experience

Opening a new or existing question shows **zero active editors**. A teacher can click any question or answer, type immediately, then click another field once. The first becomes a rendered preview and the second receives the caret. Clicking outside returns every field to preview. No field-level Edit, Save or Cancel step is required. Only the question-level save actions persist the question.

Use the existing Nuxt UI controls, application theme, icons and Indonesian copy. The following layout is sufficient to implement the design without access to the chat prototype.

~~~text
Workspace  ›  [selected category path]
Buat soal
[ Pilihan ganda | Multijawaban | Benar / Salah | Menjodohkan ]

Pertanyaan
  [ Rendered question, including math and images             ✎ ]

Pilihan jawaban                        Pilih satu kunci jawaban
  (A) [ Rendered content                                   ✎ ]   Delete
  (B) [ Rendered content                                   ✎ ] ✓ Kunci   Delete
  (C) [ Formatting tools | Rumus | Gambar                    ]   Delete
      [ Active rich text with caret                          ]
  + Tambah opsi

  Batal                         Simpan & buat lagi    Simpan soal
~~~

The sketch shows C being edited while B remains correct. Use an icon with an Indonesian accessible name for deletion. Keep the current page-specific title, category selector, cancel and save actions. Show repeat creation only where already enabled. Stack question above answers, keep type choices directly selectable and wrap them into two columns on phones. Avoid duplicate drawer headings. Highlight the selected key with a check and label as well as color. Use a separate focus outline for editing.

## Implementation order

### 1. Establish the content and rendering contract

- [QuestionEditor.vue](../app/components/teacher/questions/QuestionEditor.vue) owns the draft. Keep `form.body` and each option's `text` as canonical sanitized editor HTML. Continue updating them on every editor update. Never reconstruct editor input from preview DOM, rendered KaTeX or plain text. Keep UI state out of `toQuestionForm` and the request payload.
- Use one small field component beside `QuestionEditor.vue` for the repeated body, option, statement and matching-side controls. In preview mode follow [QuestionPreview.vue](../app/components/teacher/questions/QuestionPreview.vue). Apply the runtime-configured sanitizer for the correct mode, then [renderRichText](../app/utils/rich-text-renderer.ts). Use the existing rich text styles and load KaTeX CSS on standalone routes too. Only inject the sanitized rendering result. Keep server sanitization, media ownership and validation intact.
- A genuinely empty field, including empty paragraph markup, shows a clickable Indonesian placeholder. A valid image or formula alone is content. Preserve lists, formatting, multiple inline formulas, owned images and tables allowed by the existing mode. Do not impose the prototype's single-image or single-formula limitation.
- In editing mode reuse [RichTextEditor.vue](../app/components/editor/RichTextEditor.vue) with the correct mode, accessible label, disabled state and upload events. Make the toolbar available immediately on activation, including for answers. Keep table support from [the existing table editor](tdd/table-editor.tdd.md). Do not copy the prototype's HTML editor or add dependencies.

**Checkpoint** — Existing rich content renders on first open. Repeated preview/edit transitions without typing preserve its meaning and do not modify the answer key.

### 2. Coordinate one active field and focus

Use one nullable active ID in `QuestionEditor.vue`. Reuse `QUESTION_BODY_EDITOR_ID` and stable option `editorId` values, including distinct IDs for Kiri and Kanan. Keep them independent of indices, labels and matching keys. Replace the current new-form body autofocus with explicit activation. Reset active state when the form is replaced, the active row disappears, the type changes or repeat creation succeeds.

| Event | Required result |
| --- | --- |
| Open create, edit or a fresh repeat form | All fields show previews or placeholders. No toolbar or mobile keyboard opens automatically. |
| Click or tap the preview surface, or press Enter or Space on its control | Activate and focus that editor when Tiptap is ready. Ignore stale focus callbacks after a rapid switch. |
| Move from field A to B | One gesture activates B. The last input in A is visible in its preview. No intermediate click or focus jump back to A. |
| Click blank space, Tab out of the field, or press Escape in the editor | Show the current preview without discarding changes. Escape returns focus to the preview control before it can close the drawer. Keep table keyboard navigation intact. |
| Use a toolbar, formula dialog, file chooser or alt-text prompt | Keep the owning field and selection alive. Closing or cancelling the tool returns to the same editor. Escape closes the innermost dialog first. |
| Choose a key or delete a row | Act on that control only. Do not activate a field. Keep remaining content, key associations and focus consistent after renumbering. |
| Add an option, statement or pair | Open the new field immediately, starting with Kiri for a pair. |
| Submit invalid input | Retain the draft and display adjacent errors. Activate and reveal the first invalid rich field or focus the relevant category, type or key control. |

Treat the editor, toolbar and owned overlays as one interaction. Tiptap blur alone cannot decide when editing ends. Account for portalled dialogs, missing focus targets during native pickers, pointer events before click and keyboard focus leaving the group. Avoid collapsing a row on pointer-down in a way that moves the next target before its click. Clean up listeners on unmount. Use a keyboard-operable preview trigger with a distinct Indonesian accessible name. Keep key and delete controls outside that trigger and use non-submit buttons for editing actions.

**Checkpoint** — With a mouse, keyboard and touch, only one field exposes an editable surface. Switching fields, selecting a key and clicking Save each work on the first attempt.

### 3. Verify math and image handling before finishing the layout

The reported LaTeX error occurred in a prototype. Its cause in the application is unconfirmed. Reproduce through the real components before changing the renderer.

- Trace [MathFormulaDialog.vue](../app/components/editor/MathFormulaDialog.vue), [math-extension.ts](../app/components/editor/math-extension.ts), [MathFormulaNodeView.vue](../app/components/editor/MathFormulaNodeView.vue) and [renderMath](../app/utils/math-renderer.ts). Use the existing dialog for insertion and allow editing an existing formula with its original LaTeX prefilled. Update only the selected math node. Cancelling preserves its original content. Verify installed Tiptap APIs before use.
- Preserve `<span data-type="math" data-latex="…"></span>` through edit, blur, save and reopen. Keep KaTeX trust disabled and respect the existing length limit. Check for double escaping, lost backslashes, duplicate MathML and missing styles. Never save generated KaTeX markup. Invalid input must remain correctable without replacing a valid formula.
- Use [image-upload.ts](../app/components/editor/image-upload.ts) for file selection, paste and drop. Keep the current file checks and owned media references. A pending upload must survive a switch to a different field. Keep its originating editor mounted but inactive until insertion finishes, or retain the upload and insertion target independently. The current async insertion calls `focus()`. Guard against stealing focus, writing into a different row or inserting after the form was replaced.
- Preserve the pending-upload save guard. Prevent overlapping uploads from clearing it early. Surface failure next to the originating field even in preview mode, preserve other input and allow retry. Never remove a stored object when an option is edited or removed.

**Checkpoint** — A formula-only answer and an image-only answer survive save and reopen. Starting an upload in A and typing in B leaves the caret and text in B while the image appears only in A.

### 4. Integrate all form variants

- Keep [question-editor-utils.ts](../app/components/teacher/questions/question-editor-utils.ts) defaults, type switching, limits, validation and submission intents. Use one radio group for `SINGLE`, independent checkboxes for `MULTIPLE`, Benar/Salah per `TRUE_FALSE` statement and labelled Kiri/Kanan fields per `MATCHING` pair. Keep the current scoring and permission rules unchanged.
- Verify create and edit in [Workspace](../app/pages/teacher/questions/index.vue), [standalone create](../app/pages/teacher/questions/new.vue) and [standalone edit](../app/pages/teacher/questions/%5Bid%5D/edit.vue). Preserve the separate question-list preview and category context. Avoid changes to callers unless integration requires them.
- Save directly from an active editor, including the last keystroke. Blur must never submit a question. Keep the existing media upload request separate. Ordinary save retains the caller's navigation behavior. “Simpan & buat lagi” preserves category and type, resets values and keys to current defaults and returns to preview mode only after success. Preserve the draft on failure. Prevent duplicate submissions and retries caused by a failed list refresh.

## Verification and handoff

1. Add regression coverage before changing behavior. Start with `test/unit/question-editor-utils.test.ts`, `question-editor-blocks.test.ts`, `rich-text-editor-utils.test.ts`, `rich-text-editor-schema.test.ts` and `math-renderer.test.ts` in the same directory. Cover stable identity, empty versus media-only content, sanitized rendering and raw HTML round trips. Keep unrelated tests intact.
2. In a local or isolated teacher session, exercise the event table for all four types at desktop and 360 px. Check Tab, Shift+Tab, Escape, a rapid A → B → C switch, deletion of a middle row, insertion of a table, and horizontal overflow. Long formulas and tables may scroll within their field.
3. In both body and option, try `x^2-5x+6=0`, `\frac{1}{2}+\sqrt{x}`, `x_1 < x_2` and incomplete `\frac{`. Check dialog preview, editor, blurred preview, saved HTML and reopened form. Verify a mixed text/formula/image answer, a cancelled picker, failed upload and switching during a delayed upload.
4. Observe request counts during blur, direct save, double activation, failed save and two consecutive repeat saves. Expect zero question writes on blur and one write per successful save action. Confirm no editor IDs or rendered formulas enter the payload.
5. Run the repository checks from the project root.

~~~sh
bun run typecheck
bun run lint
bun run test
git diff --check
~~~

Report files changed, automated results, browser observations and any checks blocked by missing access or tooling. Record the exact math input and failing stage for unresolved rendering issues. Do not claim focus or upload behavior is verified from unit tests alone.
