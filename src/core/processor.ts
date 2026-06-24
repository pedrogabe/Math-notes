// The orchestrator. Everything above (tokenize, parse, evaluate) is generic
// math machinery. *This* file encodes the app's specific rules:
//
//   - A line not ending in "=" is ignored.
//   - A line ending in "=" with only a left side is computed (offer a result).
//   - A line with content on both sides of "=" is an equality to verify.
//   - More than one "=" is an "invalid format" error.
//
// It produces only plain data (LineResult + Message). No UI anywhere.

import type { LineResult, Message, ProcessOutput, Severity } from "./types.ts";
import { tokenize, TokenizeError } from "./tokenizer.ts";
import { parse, ParseError } from "./parser.ts";
import { evaluate, EvalError } from "./evaluator.ts";

/** Numbers can drift (0.1 + 0.2 !== 0.3); compare with a small tolerance. */
const EPSILON = 1e-9;

function approxEqual(a: number, b: number): boolean {
  return Math.abs(a - b) <= EPSILON * Math.max(1, Math.abs(a), Math.abs(b));
}

function errorMessage(lineNumber: number, text: string): Message {
  return { lineNumber, severity: "error" as Severity, text };
}

/** Evaluate a raw expression string, surfacing our typed errors as strings. */
function evalString(source: string): number {
  return evaluate(parse(tokenize(source)));
}

/** Process a single line (1-based `lineNumber`) into a LineResult. */
export function processLine(line: string, lineNumber: number): LineResult {
  const trimmed = line.trim();

  // Rule: only lines that end in "=" are processed at all.
  if (!trimmed.endsWith("=")) {
    return { status: "ignored", lineNumber };
  }

  // Count "=" signs. The trailing one is structural; anything beyond the
  // single allowed separator is an "invalid format".
  const equalsCount = (trimmed.match(/=/g) ?? []).length;
  if (equalsCount > 2) {
    return {
      status: "error",
      lineNumber,
      message: errorMessage(lineNumber, `Line ${lineNumber} has an invalid format`),
    };
  }

  try {
    if (equalsCount === 1) {
      // "<expr> =" — compute and offer the result.
      const left = trimmed.slice(0, -1); // drop trailing "="
      if (left.trim() === "") {
        return {
          status: "error",
          lineNumber,
          message: errorMessage(lineNumber, `Line ${lineNumber} has an invalid format`),
        };
      }
      const value = evalString(left);
      return { status: "computed", lineNumber, value };
    }

    // equalsCount === 2: the line looks like "<left> = <right> =".
    // Strip the trailing "=", then split the remaining single "=".
    const body = trimmed.slice(0, -1); // "<left> = <right>"
    const parts = body.split("=");
    const leftSrc = parts[0]!;
    const rightSrc = parts[1]!;

    if (leftSrc.trim() === "" || rightSrc.trim() === "") {
      return {
        status: "error",
        lineNumber,
        message: errorMessage(lineNumber, `Line ${lineNumber} has an invalid format`),
      };
    }

    const left = evalString(leftSrc);
    const right = evalString(rightSrc);
    const holds = approxEqual(left, right);
    const result: LineResult = { status: "verified", lineNumber, holds, left, right };
    return result;
  } catch (err) {
    if (
      err instanceof TokenizeError ||
      err instanceof ParseError ||
      err instanceof EvalError
    ) {
      return {
        status: "error",
        lineNumber,
        message: errorMessage(lineNumber, `Line ${lineNumber} has an invalid format`),
      };
    }
    throw err; // unexpected; let it bubble.
  }
}

/** Process the whole multiline text field. */
export function process(text: string): ProcessOutput {
  const lines = text.split("\n");
  const results: LineResult[] = [];
  const messages: Message[] = [];

  lines.forEach((line, index) => {
    const lineNumber = index + 1;
    const result = processLine(line, lineNumber);
    results.push(result);

    if (result.status === "error") {
      messages.push(result.message);
    } else if (result.status === "verified" && !result.holds) {
      messages.push(
        errorMessage(lineNumber, `Line ${lineNumber} does not satisfy the equality`),
      );
    }
  });

  return { lines: results, messages };
}
