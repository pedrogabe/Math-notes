# Prompt history

This file records the prompts that drove changes to the code, in order.

---

## 2026-06-24 — Combined Calculations Processor (initial implementation)

> Combined Calculations Processor
> The app has a multiline text field, and a message bar at the bottom.
> The app knows how to process a text field, ignore whitespace, and interpret
> the basic operators (addition +, subtraction -, multiplication x* and
> division /).
> If the line doesn't end in =, it isn't processed. If it ends in =, the
> calculations are performed and a pseudo-inline button is shown — in the style
> of the native copy/paste buttons — with the result (tapping it should append
> the result to the end of the line; if the cursor moves to another location or
> a non-whitespace character is typed, that button should be hidden again). If
> the line has more than one =, an error is shown in the message bar ("Line n
> has an invalid format"). If the line has text on both sides of the =, the
> equality is verified, and if it doesn't hold, an error is shown in the message
> bar ("Line n does not satisfy the equality").
> I'm interested in seeing how you make the message bar UI-framework agnostic.

**Decisions taken:** TypeScript shared core (runs in Node + browser + future
React Native); both a terminal and a web wrapper built this round to demonstrate
the agnostic core across two very different UIs.

**What was created:**

- `src/core/` — the UI-agnostic core:
  - `types.ts` — the data contract (`Message`, `LineResult`, `ProcessOutput`).
  - `tokenizer.ts` — text → tokens, ignoring whitespace.
  - `parser.ts` — tokens → AST via recursive descent (operator precedence).
  - `evaluator.ts` — AST → number.
  - `processor.ts` — the app's business rules around `=`.
  - `message-bar.ts` — the framework-agnostic message bar (a port + renderers).
  - `index.ts` — public surface.
  - `processor.test.ts` — core unit tests (9 cases).
- `src/wrappers/terminal/main.ts` — terminal wrapper + message-bar adapter.
- `src/wrappers/web/` — `index.html`, `style.css`, `app.ts` (DOM wrapper with the
  inline result button + show/hide lifecycle), `serve.ts` (zero-dep dev server
  that strips TS types on the fly).
- `package.json`, `tsconfig.json`.
- `The story/the-story.md` — the pedagogical book, written in parallel.

**Verified:** `npm run typecheck` clean; core tests pass (9/9); web wrapper
driven in headless Chromium — result buttons render (`14`, `2`), message bar
shows the exact required strings, equality `✗` shown, clicking a result button
appends the value to the line.
