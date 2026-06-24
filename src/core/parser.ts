// Stage 2: the parser. It turns a flat list of tokens into a tree (an AST)
// that captures *structure* — crucially, operator precedence and grouping.
//
// "2 + 3 x 4" must mean 2 + (3 x 4) = 14, not (2 + 3) x 4 = 20. A flat token
// list can't express that; a tree can:
//
//          (+)
//         /   \
//        2    (x)
//            /   \
//           3     4
//
// We use *recursive descent*: one function per precedence level, each calling
// the next-tighter level. The grammar (lowest precedence first):
//
//   expression := term  (("+" | "-") term)*
//   term       := factor (("x" | "/") factor)*
//   factor     := number | "-" factor | "(" expression ")"

import type { Token, TokenType } from "./tokenizer.ts";

export type Expr =
  | { readonly kind: "number"; readonly value: number }
  | { readonly kind: "unary"; readonly op: "-"; readonly operand: Expr }
  | {
      readonly kind: "binary";
      readonly op: "+" | "-" | "x" | "/";
      readonly left: Expr;
      readonly right: Expr;
    };

export class ParseError extends Error {
  readonly column: number;
  constructor(message: string, column: number) {
    super(message);
    this.name = "ParseError";
    this.column = column;
  }
}

export class Parser {
  private pos = 0;
  private readonly tokens: readonly Token[];

  constructor(tokens: readonly Token[]) {
    this.tokens = tokens;
  }

  /** Parse a complete expression and assert we consumed every token. */
  parseExpression(): Expr {
    const expr = this.expression();
    if (!this.atEnd()) {
      const tok = this.peek()!;
      throw new ParseError(`Unexpected "${tok.lexeme}"`, tok.column);
    }
    return expr;
  }

  // expression := term (("+" | "-") term)*
  private expression(): Expr {
    let left = this.term();
    while (this.match("plus", "minus")) {
      const op = this.previous().type === "plus" ? "+" : "-";
      const right = this.term();
      left = { kind: "binary", op, left, right };
    }
    return left;
  }

  // term := factor (("x" | "/") factor)*
  private term(): Expr {
    let left = this.factor();
    while (this.match("times", "divide")) {
      const op = this.previous().type === "times" ? "x" : "/";
      const right = this.factor();
      left = { kind: "binary", op, left, right };
    }
    return left;
  }

  // factor := number | "-" factor | "(" expression ")"
  private factor(): Expr {
    if (this.match("minus")) {
      return { kind: "unary", op: "-", operand: this.factor() };
    }
    if (this.match("number")) {
      return { kind: "number", value: this.previous().value! };
    }
    if (this.match("lparen")) {
      const inner = this.expression();
      this.consume("rparen", "Expected ')'");
      return inner;
    }
    const tok = this.peek();
    if (!tok) throw new ParseError("Unexpected end of expression", -1);
    throw new ParseError(`Expected a number or '(' but found "${tok.lexeme}"`, tok.column);
  }

  // --- small helpers that make the grammar above read cleanly ---

  private match(...types: TokenType[]): boolean {
    if (this.atEnd()) return false;
    if (types.includes(this.peek()!.type)) {
      this.pos++;
      return true;
    }
    return false;
  }

  private consume(type: TokenType, message: string): Token {
    if (!this.atEnd() && this.peek()!.type === type) {
      return this.tokens[this.pos++]!;
    }
    const tok = this.peek();
    throw new ParseError(message, tok ? tok.column : -1);
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private previous(): Token {
    return this.tokens[this.pos - 1]!;
  }

  private atEnd(): boolean {
    return this.pos >= this.tokens.length;
  }
}

export function parse(tokens: readonly Token[]): Expr {
  return new Parser(tokens).parseExpression();
}
