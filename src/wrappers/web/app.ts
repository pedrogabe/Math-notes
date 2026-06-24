// Web wrapper.
//
// Same deal as the terminal: zero math here. We import the *same* core, give
// the message bar a DOM-based renderer, and translate the core's LineResults
// into on-screen affordances — including the inline "insert result" button and
// its show/hide lifecycle.

import { process as processNote, MessageBar } from "../../core/index.ts";
import type { LineResult, Message } from "../../core/index.ts";

// We can't (easily) overlay a button *inside* a native <textarea>, so the
// well-trodden trick is a "mirror": a div positioned exactly under the
// textarea with identical text metrics. The textarea handles editing; the
// mirror handles decoration (the result buttons). This is the same approach
// editors use to draw squiggly underlines.

interface ComputedSpot {
  readonly lineIndex: number;
  readonly value: number;
  /** Character offset of the line's end within the full text. */
  readonly endOffset: number;
}

function setup(): void {
  const textarea = document.getElementById("note") as HTMLTextAreaElement;
  const overlay = document.getElementById("overlay") as HTMLDivElement;
  const barEl = document.getElementById("messagebar") as HTMLDivElement;

  const bar = new MessageBar();

  // --- the message-bar renderer: the DOM adapter for the same core port ---
  const renderMessageBar: (m: readonly Message[]) => void = (messages) => {
    barEl.replaceChildren();
    if (messages.length === 0) {
      barEl.classList.remove("has-errors");
      barEl.textContent = "Ready";
      return;
    }
    barEl.classList.add("has-errors");
    for (const m of messages) {
      const row = document.createElement("div");
      row.className = `msg msg-${m.severity}`;
      row.textContent = m.text;
      barEl.appendChild(row);
    }
  };
  bar.subscribe(renderMessageBar);

  let activeButton: HTMLButtonElement | null = null;

  function clearButton(): void {
    if (activeButton) {
      activeButton.remove();
      activeButton = null;
    }
  }

  function rerender(): void {
    const text = textarea.value;
    const output = processNote(text);
    bar.setMessages(output.messages);
    drawOverlay(text, output.lines);
  }

  function drawOverlay(text: string, results: readonly LineResult[]): void {
    overlay.replaceChildren();
    const lines = text.split("\n");
    results.forEach((result, i) => {
      const lineDiv = document.createElement("div");
      lineDiv.className = "ovline";
      // mirror the line's text so spacing matches the textarea exactly
      lineDiv.append(document.createTextNode(lines[i] ?? ""));

      if (result.status === "computed") {
        const btn = makeResultButton(result.value, i);
        lineDiv.appendChild(btn);
      } else if (result.status === "verified") {
        const mark = document.createElement("span");
        mark.className = result.holds ? "ok" : "bad";
        mark.textContent = result.holds ? " ✓" : " ✗";
        lineDiv.appendChild(mark);
      }
      overlay.appendChild(lineDiv);
    });
  }

  function makeResultButton(value: number, lineIndex: number): HTMLButtonElement {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "result-btn";
    btn.dataset.line = String(lineIndex);
    btn.textContent = String(value);
    btn.title = "Insert result";
    // Use mousedown (fires before the textarea's blur/selection change) so the
    // button is still alive when we read the click.
    btn.addEventListener("mousedown", (e) => {
      e.preventDefault();
      insertResult(lineIndex, value);
    });
    return btn;
  }

  function insertResult(lineIndex: number, value: number): void {
    const lines = textarea.value.split("\n");
    if (lineIndex >= lines.length) return;
    lines[lineIndex] = `${lines[lineIndex]} ${value}`;
    textarea.value = lines.join("\n");
    rerender();
    textarea.focus();
  }

  // --- the show/hide lifecycle the prompt described ---
  // The button is "offered" only while the caret sits at the end of a freshly
  // computed line. Moving the caret elsewhere, or typing a non-whitespace
  // character, hides it. We model this by simply re-deriving the overlay on
  // every input, and by hiding the active button on selection changes.
  textarea.addEventListener("input", () => {
    clearButton();
    rerender();
  });

  document.addEventListener("selectionchange", () => {
    // If the caret is no longer at the end of the line that owns the active
    // button, drop it. The cheap, robust version: just re-derive everything.
    syncCaret(textarea);
  });

  function syncCaret(ta: HTMLTextAreaElement): void {
    const text = ta.value;
    const caret = ta.selectionStart;
    const upto = text.slice(0, caret);
    const lineIndex = upto.split("\n").length - 1;
    const lineStart = upto.lastIndexOf("\n") + 1;
    const lineEnd = (() => {
      const nl = text.indexOf("\n", lineStart);
      return nl === -1 ? text.length : nl;
    })();
    // Hide every result button except the one on the caret's line *and* only
    // when the caret is exactly at the line's end.
    const atEnd = caret === lineEnd;
    overlay.querySelectorAll<HTMLButtonElement>(".result-btn").forEach((btn) => {
      const owner = Number(btn.dataset.line);
      btn.style.visibility = atEnd && owner === lineIndex ? "visible" : "hidden";
    });
  }

  rerender();
  textarea.focus();
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", setup);
  } else {
    setup();
  }
}
