// Stage 3: the evaluator. It walks the AST and reduces it to a single number.
//
// Because the parser already encoded precedence and grouping in the tree's
// shape, evaluation is almost embarrassingly simple: recurse, then combine.
// This is the classic payoff of building a tree — the hard thinking happened
// in the parser, so the evaluator is a faithful, mechanical post-order walk.

import type { Expr } from "./parser.ts";

export class EvalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EvalError";
  }
}

export function evaluate(expr: Expr): number {
  switch (expr.kind) {
    case "number":
      return expr.value;

    case "unary":
      // Only "-" exists for now.
      return -evaluate(expr.operand);

    case "binary": {
      const left = evaluate(expr.left);
      const right = evaluate(expr.right);
      switch (expr.op) {
        case "+":
          return left + right;
        case "-":
          return left - right;
        case "x":
          return left * right;
        case "/":
          if (right === 0) throw new EvalError("Division by zero");
          return left / right;
      }
    }
  }
}
