# Math Notes

A Math Notes-style app: type `2 + 3 x 4 =` and get the answer. Built as a
**UI-framework-agnostic core** with multiple wrappers (terminal + web today,
mobile later). The companion book in [`The story/`](./The%20story/the-story.md)
explains how every piece works and why.

## Layout

```
src/
  core/              # the brain — no UI, fully testable
    tokenizer.ts     #   text  -> tokens
    parser.ts        #   tokens -> AST (recursive descent, real precedence)
    evaluator.ts     #   AST   -> number
    processor.ts     #   the "=" business rules -> plain data
    message-bar.ts   #   the framework-agnostic message bar (a port)
  wrappers/
    terminal/        # prints to the console
    web/             # textarea + inline result buttons + DOM message bar
```

Dependencies point inward: wrappers import the core; the core knows nothing of
any UI.

## Requirements

Node 22+ (uses built-in TypeScript type-stripping; no build step or bundler).

```sh
npm install        # only typescript + @types/node, for typechecking
```

## Run it

```sh
npm run terminal             # demo note printed to the console
npm run terminal -- note.txt # process a file
npm run web                  # dev server at http://localhost:5173
```

## Develop

```sh
npm test         # core unit tests
npm run typecheck
```
