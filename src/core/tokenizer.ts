// Stage 1 of turning text into math: the tokenizer (a.k.a. lexer).
//
// It walks a string left-to-right and groups characters into "tokens" — the
// indivisible words of our little language: numbers, operators, parentheses.
// Whitespace is swallowed here, so no later stage ever has to think about it.

export type TokenType =
  | "number"
  | "plus"
  | "minus"
  | "times"
  | "divide"
  | "lparen"
  | "rparen"
  | "equals";

export interface Token {
  readonly type: TokenType;
  /** Original text, useful for error messages. */
  readonly lexeme: string;
  /** For numbers, the parsed value. Undefined for operators. */
  readonly value?: number;
  /** Column where this token started (0-based), for diagnostics. */
  readonly column: number;
}

export class TokenizeError extends Error {
  readonly column: number;
  constructor(message: string, column: number) {
    super(message);
    this.name = "TokenizeError";
    this.column = column;
  }
}

// Both "x" and "*" mean multiplication, matching the prompt. We treat a bare
// "x" as multiplication too — there are no variables yet, so it is unambiguous.
const SINGLE_CHAR_TOKENS: Record<string, TokenType> = {
  "+": "plus",
  "-": "minus",
  "*": "times",
  x: "times",
  X: "times",
  "/": "divide",
  "(": "lparen",
  ")": "rparen",
  "=": "equals",
};

function isDigit(ch: string): boolean {
  return ch >= "0" && ch <= "9";
}

export function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i]!;

    // Skip whitespace entirely — the prompt says we ignore it.
    if (ch === " " || ch === "\t") {
      i++;
      continue;
    }

    // Numbers: a run of digits, with an optional single decimal point.
    if (isDigit(ch) || ch === ".") {
      const start = i;
      let seenDot = false;
      while (i < input.length) {
        const c = input[i]!;
        if (isDigit(c)) {
          i++;
        } else if (c === "." && !seenDot) {
          seenDot = true;
          i++;
        } else {
          break;
        }
      }
      const lexeme = input.slice(start, i);
      const value = Number(lexeme);
      if (Number.isNaN(value)) {
        throw new TokenizeError(`Invalid number "${lexeme}"`, start);
      }
      tokens.push({ type: "number", lexeme, value, column: start });
      continue;
    }

    // Single-character tokens (operators, parens, equals).
    const type = SINGLE_CHAR_TOKENS[ch];
    if (type) {
      tokens.push({ type, lexeme: ch, column: i });
      i++;
      continue;
    }

    throw new TokenizeError(`Unexpected character "${ch}"`, i);
  }

  return tokens;
}
