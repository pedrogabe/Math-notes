---
title: "Building Math Notes, one decision at a time"
subtitle: "A story about parsing text into mathematics — and keeping the UI out of the way"
author: "Pedro (with Claude)"
date: 2026-06-24
---

# Prologue: what we are actually building

Apple's *Math Notes* lets you type `2 + 2 =` into a note and watch the answer
appear, as if the paper itself did the arithmetic. It feels like magic. This
book is the story of taking that magic apart and rebuilding it from first
principles — not just *that* it works, but *why* each piece exists.

Our first milestone, the one this chapter covers, is the **Combined
Calculations Processor**. The specification reads:

> A multiline text field and a message bar at the bottom. Ignore whitespace,
> understand `+ - x * /`. A line is only processed if it ends in `=`. If it
> does, compute it and offer an inline button with the result. More than one
> `=` is an error ("Line n has an invalid format"). Text on *both* sides of `=`
> is an equality to verify ("Line n does not satisfy the equality").

And one extra constraint, which turned out to shape the whole architecture:

> I'm interested in seeing how you make the message bar UI-framework agnostic.

That last sentence is the secret protagonist of this chapter. Hold onto it.

I assume you can already program: you know variables, classes, functions, and
the syntax of a small language. So I won't dwell on trimming whitespace from a
string. What I *will* dwell on is the interesting part: how a flat line of text
becomes a number, and how we keep the screen from contaminating the math.

---

# Chapter 1: the first temptation, and why I resisted it

When I first read "interpret the basic operators", my fingers itched to write
the obvious thing:

```ts
// The tempting one-liner. Please don't.
const result = eval(line.replace("=", ""));
```

`eval` would even respect precedence for free. But three problems killed it
before I typed the closing paren:

1. **`x` means multiply.** `eval("2 x 3")` is a syntax error in JavaScript. I'd
   have to rewrite the string anyway — and once you start rewriting strings to
   trick `eval`, you've signed up for a thousand edge cases.
2. **I want to *grow* this.** The spec promises future complexity: variables,
   units, maybe matrices. `eval` is a dead end; it can never know what `x`
   means in *my* language.
3. **I want to explain it.** `eval` is a black box. This is a pedagogical
   project; a black box teaches nothing.

So I committed to the longer, more honest road: build a tiny *interpreter*. The
classic pipeline for that is three stages, and naming them early helped me keep
the code tidy:

```
  raw text  ──tokenize──▶  tokens  ──parse──▶  AST  ──evaluate──▶  number
 "2 + 3 x 4"             [2,+,3,x,4]           tree                  14
```

Each arrow is a function. Each box is a data type. If you only remember one
diagram from this book, make it this one — every later feature slots into one
of these three stages.

---

# Chapter 2: tokenizing — turning soup into words

The string `"2 + 3 x 4"` is, to a computer, just twelve characters including
spaces. The *tokenizer* (or lexer) is the stage that chunks those characters
into meaningful units — the way your eye groups letters into words without
conscious effort.

Here's the analogy that made it click for me: tokenizing is like reading a
sentence with the spaces removed. `thequickbrownfox` is hard; but you scan
left to right, and as soon as a run of letters stops making a longer word, you
"emit" the word you have and start the next. The tokenizer does exactly that,
except its "words" are numbers and operators.

The core of it is a single left-to-right walk with a cursor `i`:

```ts
while (i < input.length) {
  const ch = input[i];

  if (ch === " " || ch === "\t") { i++; continue; }   // swallow whitespace here, once

  if (isDigit(ch) || ch === ".") { /* read a whole number */ }

  const type = SINGLE_CHAR_TOKENS[ch];                 // + - * x / ( ) =
  if (type) { tokens.push({ type, ... }); i++; continue; }

  throw new TokenizeError(`Unexpected character "${ch}"`, i);
}
```

Two design notes I'm glad I made here:

- **Whitespace dies in this stage and nowhere else.** Every later stage can
  assume clean input. The spec said "ignore whitespace"; the *right* place to
  obey that is the earliest one, so the rest of the program never thinks about
  it again. This is a recurring theme: handle a concern once, at the boundary.
- **`x` and `*` both tokenize to the same `"times"` type.** The messy fact that
  users type two different multiplication signs is absorbed immediately. By the
  time the parser runs, multiplication is just `times` — one concept.

The number-reading loop has one subtlety worth a sentence: I allow *at most one*
decimal point (`seenDot`). That's the difference between accepting `3.14` and
silently accepting `3.1.4`. Small guardrails like this are where a tokenizer
earns its keep.

A token, by the way, carries its starting column:

```ts
interface Token { type: TokenType; lexeme: string; value?: number; column: number; }
```

I almost left `column` out. Then I imagined a future error message — "Expected a
number at column 7" — and put it back in. Diagnostics are a feature; thread the
information through *before* you need it, because retrofitting positions later is
miserable.

---

# Chapter 3: parsing — the stage where precedence lives

Here is the trap I walked straight into. Having a nice list of tokens
`[2, +, 3, x, 4]`, I thought: "I'll just fold them left to right." That gives
`((2 + 3) x 4) = 20`. Wrong. Every schoolchild knows it should be
`2 + (3 x 4) = 14`. Multiplication binds tighter than addition.

A flat list simply *cannot* express that "3 x 4 belongs together more strongly
than 2 + 3". I needed a shape that could. That shape is a tree — an **Abstract
Syntax Tree (AST)**:

```
        (+)
       /   \
      2    (x)
          /   \
         3     4
```

Read it bottom-up and precedence falls out for free: to know the value of `+`,
you must first know its right child, which forces `3 x 4 = 12` to happen before
`2 + 12`. The *structure of the tree is the precedence*. Once I saw that, the
whole problem reframed itself: parsing isn't about computing anything, it's
about building the right-shaped tree.

## The technique: recursive descent

The method I reached for is called **recursive descent**, and it's beautiful
because the code ends up looking like the grammar it implements. I write the
grammar from *lowest* precedence (loosest binding) to *highest*:

```
  expression := term  (("+" | "-") term)*      <- addition / subtraction
  term       := factor (("x" | "/") factor)*    <- multiplication / division
  factor     := number | "-" factor | "(" expression ")"
```

The trick — and it took me a beat to feel why it works — is that **lower
precedence is at the top**. `expression` is allowed to contain `term`s, and a
`term` is allowed to contain `factor`s, but not the other way around. So when
`expression` sees a `+`, both sides of that `+` have *already* been fully parsed
as `term`s, which means any `x` inside them has already been bundled up tighter.
Precedence emerges from *which function calls which*.

Each grammar rule becomes one method. Addition:

```ts
private expression(): Expr {
  let left = this.term();                       // parse the tighter thing first
  while (this.match("plus", "minus")) {
    const op = this.previous().type === "plus" ? "+" : "-";
    const right = this.term();                  // ...and again on the other side
    left = { kind: "binary", op, left, right }; // grow the tree leftward
  }
  return left;
}
```

`term()` is the same shape with `x`/`/`. And `factor()` is the base case — the
place recursion bottoms out or dives back in:

```ts
private factor(): Expr {
  if (this.match("minus")) return { kind: "unary", op: "-", operand: this.factor() };
  if (this.match("number")) return { kind: "number", value: this.previous().value };
  if (this.match("lparen")) {
    const inner = this.expression();            // recurse! parens reset precedence
    this.consume("rparen", "Expected ')'");
    return inner;
  }
  throw new ParseError(`Expected a number or '('`, ...);
}
```

The parenthesis case is my favourite line in the whole core. When `factor` sees
`(`, it calls `expression` again — diving back to the *lowest* precedence inside
the brackets. That single recursive call is the entire reason `(2 + 3) x 4`
works: the parentheses create a little island where addition is free to happen
first. Grouping is just "start the grammar over, but nested."

> **Anecdote.** My first version had no `factor` recursion for unary minus; I
> handled `-` only as a binary operator. Then `-3 + 5` blew up, because the
> leading `-` had no left operand. The fix wasn't a special case bolted on — it
> was realizing that "negate a factor" is itself a factor. The grammar told me
> where the feature belonged. This happens constantly: when you're unsure where
> a feature goes, ask the grammar.

---

# Chapter 4: evaluating — the easy stage (on purpose)

After the parser, the evaluator felt almost anticlimactic, and that's the
point. All the hard thinking about precedence and grouping was *spent* building
the tree. Evaluation is a mechanical post-order walk: compute the children, then
combine.

```ts
export function evaluate(expr: Expr): number {
  switch (expr.kind) {
    case "number": return expr.value;
    case "unary":  return -evaluate(expr.operand);
    case "binary": {
      const left = evaluate(expr.left);
      const right = evaluate(expr.right);
      switch (expr.op) {
        case "+": return left + right;
        case "-": return left - right;
        case "x": return left * right;
        case "/":
          if (right === 0) throw new EvalError("Division by zero");
          return left / right;
      }
    }
  }
}
```

There is a deeper lesson hiding in how *boring* this function is. A good
intermediate representation (our AST) pushes complexity upstream so the
downstream stages can be dumb. If your evaluator is full of special cases, it's
often a sign your parser didn't do enough. The tree should arrive
pre-digested.

The one judgment call: division by zero. I chose to throw a typed `EvalError`
rather than return `Infinity`. Why? Because upstream, the processor wants to
turn *any* failure into the user-facing "invalid format" message, and a typed
error is something I can `catch` and translate. Returning `Infinity` would leak
a nonsense number into the UI. Decide where errors become *messages*, and make
everything below that point speak in exceptions.

---

# Chapter 5: the rules around `=` — where the app gets opinions

Stages 1–3 are generic math machinery; you could lift them into any calculator.
The `processor` is where *this specific app's personality* lives. It reads one
line and decides what kind of thing it is. I drew the decision tree on paper
before coding it, and the code is a faithful transcription:

```
                 line ends in "=" ?
                  /            \
                no              yes
                 |               |
            [ ignored ]    how many "=" ?
                          /      |       \
                       0(n/a)   ==1      ==2          >2
                                 |        |            |
                          [ compute ]  [ verify ]  [ invalid format ]
                                       left vs right
```

Translated:

```ts
export function processLine(line: string, lineNumber: number): LineResult {
  const trimmed = line.trim();
  if (!trimmed.endsWith("=")) return { status: "ignored", lineNumber };

  const equalsCount = (trimmed.match(/=/g) ?? []).length;
  if (equalsCount > 2) return invalidFormat(lineNumber);

  if (equalsCount === 1) {                    // "<expr> ="  → compute
    const value = evalString(trimmed.slice(0, -1));
    return { status: "computed", lineNumber, value };
  }
  // equalsCount === 2 → "<left> = <right> ="  → verify equality
  ...
}
```

The bit that needed real care was **counting** the `=`. Because every processed
line ends in `=`, that trailing one is *structural*, not arithmetic. So:

- `2 + 2 =` has **one** `=` → it's a computation. (`14 =` style.)
- `2 + 2 = 4 =` has **two** `=` → the inner one separates left from right, the
  outer one is the "process me" marker → it's an equality check.
- `1 = 2 = 3 =` has **three** `=` → more than one *real* separator → invalid.

I got this wrong on the first pass by counting `=` *before* stripping the
trailing one, which made every equality check look like an error. The fix was to
think of the trailing `=` as punctuation that means "evaluate this line," quite
separate from the `=` that means "these two things should be equal." Naming that
distinction in my head fixed the logic instantly.

For equality, floating point bit me exactly as expected:

```ts
0.1 + 0.2 === 0.3   // false! it's 0.30000000000000004
```

So equality uses a tolerance, not `===`:

```ts
function approxEqual(a: number, b: number): boolean {
  return Math.abs(a - b) <= EPSILON * Math.max(1, Math.abs(a), Math.abs(b));
}
```

The `Math.max(1, ...)` scales the tolerance with magnitude, so it's as forgiving
for `1000000` as for `0.3`. A fixed epsilon would be too strict for big numbers
and too loose for tiny ones.

And here is the most important property of this whole file: **it returns data,
never UI.** Look at what `processLine` produces — a `LineResult`, a plain
object. It never prints, never touches a DOM node, never colours anything red.
That restraint is what makes the next chapter possible.

---

# Chapter 6: the message bar, or "how to keep the UI out of the math"

This is the chapter the spec specifically asked for: *make the message bar
UI-framework agnostic.* Let me tell you how I got there, including the wrong
turn.

My first instinct was an interface like `MessageBar { show(text, color) }`, and
to pass an implementation into the core. But the moment I wrote `color` I felt
the leak: *color is a UI concept.* If the core says "show this in red," the core
now knows about red, which is a property of screens, which is exactly the
coupling I was trying to avoid. The core should not know red exists.

The reframing that fixed it: **the core's output is data; rendering is somebody
else's job.** The core emits a `Message` — a line number, a severity, and text:

```ts
interface Message {
  lineNumber: number;
  severity: "info" | "error";   // a *meaning*, not a colour
  text: string;
}
```

Notice `severity` is a *meaning* ("this is an error"), not a *presentation*
("this is red"). The mapping from `error` → red is a decision each UI makes for
itself. A terminal might choose ANSI red; the web might choose `#f38ba8`; a
screen reader might choose a stern tone of voice. The core stays innocent.

So where does the actual *bar* live? In a tiny class that is the bridge between
"data produced" and "pixels drawn" — a **port**, in the language of hexagonal
architecture:

```ts
export type MessageRenderer = (messages: readonly Message[]) => void;

export class MessageBar {
  private messages: readonly Message[] = [];
  private renderers = new Set<MessageRenderer>();

  subscribe(renderer: MessageRenderer): () => void {
    this.renderers.add(renderer);
    renderer(this.messages);          // paint current state right away
    return () => this.renderers.delete(renderer);
  }
  setMessages(messages: readonly Message[]) {
    this.messages = messages;
    for (const render of this.renderers) render(this.messages);
  }
}
```

Stare at the type `MessageRenderer = (messages) => void`. That is the *entire*
contract a user interface must satisfy to host a message bar. The word
"framework" appears nowhere. That absence is the whole trick. Here's the data
flow:

```
   core.process(text)                       ┌─ terminal renderer → console.log(red)
        │ Message[]                         │
        ▼                                   ├─ web renderer → patch <div>s
   bar.setMessages(messages) ── notifies ──▶│
                                            └─ (future) RN renderer → <Text>
```

The proof that this works is that I wrote two completely different renderers
without touching a single line of the core:

**Terminal** — a renderer is just a function that prints:

```ts
function renderMessageBar(messages: readonly Message[]): void {
  for (const m of messages) {
    console.log(m.severity === "error" ? `${RED}${m.text}${RESET}` : m.text);
  }
}
bar.subscribe(renderMessageBar);   // wire the terminal to the port
```

**Web** — a renderer that builds DOM nodes:

```ts
const renderMessageBar = (messages) => {
  barEl.replaceChildren();
  for (const m of messages) {
    const row = document.createElement("div");
    row.className = `msg msg-${m.severity}`;  // CSS decides the colour
    row.textContent = m.text;
    barEl.appendChild(row);
  }
};
bar.subscribe(renderMessageBar);   // wire the browser to the *same* port
```

Same core, same `MessageBar`, same `Message[]`. Two universes of UI. If next
month I add a React Native wrapper, I write a third `(messages) => void` that
returns `<Text>` elements and change *nothing* else. *That* is what
"UI-framework agnostic" buys you — and why the spec was right to ask for it
explicitly. It's the difference between a calculator and a calculator *platform*.

---

# Chapter 7: the inline result button (and the show/hide dance)

The spec wants a pseudo-inline button — like the native copy/paste popovers —
that appears at the end of a computed line, inserts the result when tapped, and
politely vanishes when the caret moves or you type a non-whitespace character.

In the terminal this is mostly symbolic (you can't really click a TTY), so I
render it as a little tag and move on. The web is where it gets interesting, and
where I hit the wall that everyone hits: **you cannot put a `<button>` inside a
native `<textarea>`.** A textarea's contents are plain text, full stop. No child
elements allowed.

I considered switching to a `contenteditable` div, but that opens a notorious
can of worms (selection handling in `contenteditable` is a swamp). The technique
I landed on is the one real code editors use for squiggly underlines: a
**mirror overlay**.

```
   ┌─────────────────────────────────────┐
   │  #overlay  (a div, behind)          │   ← draws the buttons & ✓/✗
   │  2 + 3 x 4 = [14]                    │      mirrored text is invisible
   │  2 + 2 = 5 = ✗                       │
   ├─────────────────────────────────────┤
   │  #note  (the <textarea>, in front)  │   ← handles all editing
   │  transparent text, real caret       │      (its own text is see-through)
   └─────────────────────────────────────┘
        both share identical font metrics
```

Two layers, pixel-aligned: the textarea on top handles editing and owns the
caret; a div underneath mirrors the same text (but invisibly) and draws the
decorations. The alignment is pure CSS discipline — identical font, size,
line-height, and padding on both layers — so character N sits at the same x,y in
both. The overlay is `pointer-events: none` so clicks fall through to the
textarea, *except* the buttons themselves, which re-enable pointer events so
they can be clicked.

The lifecycle is the subtle part. "Show the button only while the caret is at
the end of a freshly computed line; hide it on a move or on typing." I model it
declaratively rather than with a tangle of flags:

- On every `input`, I re-run the core and rebuild the overlay from scratch. New
  text → new truth. (Typing a non-whitespace char changes the line, so the
  computed button for the *old* text simply isn't regenerated. The "hide on
  typing" behaviour is free.)
- On `selectionchange`, I compute which line the caret is on and whether it sits
  exactly at that line's end, and toggle button visibility accordingly:

```ts
function syncCaret(ta) {
  const caret = ta.selectionStart;
  const lineEnd = /* offset of the newline after the caret's line */;
  const atEnd = caret === lineEnd;
  overlay.querySelectorAll(".result-btn").forEach((btn) => {
    const owner = Number(btn.dataset.line);
    btn.style.visibility = atEnd && owner === caretLine ? "visible" : "hidden";
  });
}
```

> **Anecdote.** My first button used a `click` handler and it kept failing to
> fire. The reason: clicking the button blurs the textarea, the blur shuffles
> the selection, the selection change re-rendered the overlay and *destroyed the
> very button mid-click*. The fix was to listen for `mousedown` (which fires
> *before* blur) and `preventDefault()` so focus never leaves. A two-line change
> that took an hour to understand — the classic ratio of UI work.

Insertion itself is trivial precisely because the core gave us the number
already:

```ts
function insertResult(lineIndex, value) {
  const lines = textarea.value.split("\n");
  lines[lineIndex] = `${lines[lineIndex]} ${value}`;
  textarea.value = lines.join("\n");
  rerender();
}
```

---

# Chapter 8: how the repo is shaped, and why

The directory layout encodes the central idea — *one brain, many faces*:

```
src/
  core/                 ← the brain. No UI, no framework, fully testable.
    types.ts            ← the data contract everyone shares
    tokenizer.ts        ← text  → tokens
    parser.ts           ← tokens → AST
    evaluator.ts        ← AST   → number
    processor.ts        ← the "=" business rules
    message-bar.ts      ← the agnostic port + renderer type
    index.ts            ← public surface (wrappers import only this)
  wrappers/
    terminal/main.ts    ← a face: prints to the console
    web/                ← a face: textarea + overlay + DOM message bar
      index.html  style.css  app.ts  serve.ts
```

The rule I hold sacred: **dependencies point inward.** Wrappers import the core;
the core imports nothing from wrappers and has no idea they exist. You could
delete `wrappers/` entirely and the core would still compile and pass its tests.
That one-directional arrow is what lets the app "grow in complexity of elements
to parse and supported calculations" (the project's stated goal) without each
new feature rippling into three different UIs. Add a feature to the core once;
every face inherits it.

A note on tooling, since it shaped the code in one visible way: I run TypeScript
*directly* on Node via its built-in type-stripping (`--experimental-strip-types`),
and the browser gets its JS from a 40-line dev server that strips types on the
fly. No build step, no bundler — wonderful for a learning project. The one tax:
strip-only mode forbids TypeScript "parameter properties"
(`constructor(private x)`), so you'll see me declare fields the long way. A tiny
constraint from the tooling, made visible in the code, and worth it for a
zero-dependency dev loop.

---

# Epilogue: what we earned, and what comes next

Reading back, the spec's throwaway line — "I'm interested in how you make the
message bar UI-framework agnostic" — turned out to be load-bearing. Chasing it
honestly forced the cleanest possible seam between *meaning* and *presentation*,
and that seam is now the backbone the whole app hangs from. The message bar was
never really about the message bar. It was a test of whether the architecture
keeps the UI and the math apart. It does.

What we built this chapter:

- A real three-stage interpreter (tokenize → parse → evaluate), not an `eval`
  hack, so it can grow.
- An AST whose *shape* encodes precedence, making evaluation trivial.
- A processor that owns the app's rules and emits pure data.
- A genuinely UI-agnostic message bar, proven by two unrelated renderers.
- An inline result button via a mirror overlay, with a declarative show/hide
  lifecycle.

Where this naturally grows next — each item, satisfyingly, is "a change to the
core, free for every face":

- **Variables and assignments** (`a = 5`, then `a + 2 =`). The tokenizer learns
  identifiers; the parser learns assignment; the evaluator gains an environment.
  Note this reopens the question of what a bare `x` means — today it's
  multiplication; the day variables arrive, that ambiguity needs a real rule.
- **Units** (`3 m + 50 cm =`). A new token type and a typed number.
- **Persistence per wrapper** (files for terminal, `localStorage` for web) —
  notably the *one* concern that legitimately differs per face, so it lives in
  the wrappers, not the core.
- **A React Native wrapper** — a third renderer, and almost nothing else.

But that's the next chapter. For now: type `2 + 3 x 4 =`, watch `14` appear in a
little button, and know exactly — tokenizer to overlay — how the magic works.
```
