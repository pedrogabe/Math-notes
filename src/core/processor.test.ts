import { test } from "node:test";
import assert from "node:assert/strict";
import { process, processLine } from "./processor.ts";
import { tokenize } from "./tokenizer.ts";
import { parse } from "./parser.ts";
import { evaluate } from "./evaluator.ts";

function evalStr(s: string): number {
  return evaluate(parse(tokenize(s)));
}

test("arithmetic respects precedence", () => {
  assert.equal(evalStr("2 + 3 x 4"), 14);
  assert.equal(evalStr("2 * 3 + 4"), 10);
  assert.equal(evalStr("10 / 2 - 1"), 4);
  assert.equal(evalStr("(2 + 3) x 4"), 20);
  assert.equal(evalStr("-3 + 5"), 2);
  assert.equal(evalStr("2.5 + 2.5"), 5);
});

test("lines not ending in = are ignored", () => {
  assert.deepEqual(processLine("2 + 2", 1), { status: "ignored", lineNumber: 1 });
  assert.deepEqual(processLine("just some text", 3), { status: "ignored", lineNumber: 3 });
});

test("a single trailing = computes the value", () => {
  const r = processLine("2 + 3 x 4 =", 1);
  assert.equal(r.status, "computed");
  assert.equal(r.status === "computed" && r.value, 14);
});

test("both sides verifies equality", () => {
  const ok = processLine("2 + 2 = 4 =", 1);
  assert.equal(ok.status, "verified");
  assert.equal(ok.status === "verified" && ok.holds, true);

  const bad = processLine("2 + 2 = 5 =", 2);
  assert.equal(bad.status, "verified");
  assert.equal(bad.status === "verified" && bad.holds, false);
});

test("more than one inner = is invalid format", () => {
  const r = processLine("2 = 2 = 2 =", 5);
  assert.equal(r.status, "error");
  assert.equal(
    r.status === "error" && r.message.text,
    "Line 5 has an invalid format",
  );
});

test("garbage before = is an invalid format error", () => {
  const r = processLine("2 ++ =", 4);
  assert.equal(r.status, "error");
});

test("process emits equality-failure messages with correct line numbers", () => {
  const out = process(["2 + 2 = 4 =", "2 + 2 = 5 =", "hello"].join("\n"));
  assert.equal(out.messages.length, 1);
  assert.equal(out.messages[0]!.lineNumber, 2);
  assert.equal(out.messages[0]!.text, "Line 2 does not satisfy the equality");
});

test("floating point equality uses tolerance", () => {
  const r = processLine("0.1 + 0.2 = 0.3 =", 1);
  assert.equal(r.status === "verified" && r.holds, true);
});

test("division by zero is reported as invalid format", () => {
  const r = processLine("1 / 0 =", 1);
  assert.equal(r.status, "error");
});
