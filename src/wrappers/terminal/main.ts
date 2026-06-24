// Terminal wrapper.
//
// Its only jobs: (1) read the note text, (2) ask the core to process it,
// (3) provide a *renderer* for the message bar, and (4) present the inline
// "insert result" affordance in a terminal-appropriate way.
//
// Notice what is NOT here: any parsing, any arithmetic, any equality rules.
// All of that lives in the core. This file is pure presentation.

import { process as processNote, MessageBar } from "../../core/index.ts";
import type { LineResult, Message } from "../../core/index.ts";
import { readFileSync } from "node:fs";

// --- the message-bar renderer: this is the adapter for the terminal ---
// It is the entire "UI" the message bar needs. For a TTY we color it; for a
// pipe we stay plain. Either way: messages in, text out.
const RED = "\x1b[31m";
const DIM = "\x1b[2m";
const RESET = "\x1b[0m";
const color = process.stdout?.isTTY ?? false;

function renderMessageBar(messages: readonly Message[]): void {
  console.log("─".repeat(40));
  if (messages.length === 0) {
    console.log(color ? `${DIM}(no messages)${RESET}` : "(no messages)");
    return;
  }
  for (const m of messages) {
    const line = m.text;
    console.log(color && m.severity === "error" ? `${RED}${line}${RESET}` : line);
  }
}

/** Render one note line plus, for computed lines, the inline result button. */
function renderLine(source: string, result: LineResult): void {
  switch (result.status) {
    case "ignored":
      console.log(source);
      break;
    case "computed":
      // The "pseudo-inline button". In a terminal we draw it as a tag the
      // user could "tap" (here: a hint). The web wrapper makes it clickable.
      console.log(`${source} ${button(String(result.value))}`);
      break;
    case "verified":
      console.log(`${source}  ${result.holds ? "✓" : "✗"}`);
      break;
    case "error":
      console.log(source);
      break;
  }
}

function button(label: string): string {
  return color ? `\x1b[7m ${label} \x1b[0m` : `[ ${label} ]`;
}

function main(): void {
  const path = process.argv[2];
  const text = path
    ? readFileSync(path, "utf8")
    : ["2 + 3 x 4 =", "2 + 2 = 5 =", "(10 - 2) / 4 =", "just a note", "1 = 2 = 3 ="].join("\n");

  const bar = new MessageBar();
  bar.subscribe(renderMessageBar); // wire the terminal adapter to the port

  const output = processNote(text);
  const sourceLines = text.split("\n");

  console.log("\n=== note ===");
  output.lines.forEach((result, i) => renderLine(sourceLines[i] ?? "", result));

  console.log("\n=== message bar ===");
  bar.setMessages(output.messages); // core data flows into the agnostic bar
}

main();
