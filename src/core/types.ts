// The vocabulary shared between the core and every wrapper.
//
// Nothing in this file knows about terminals, browsers, the DOM, or React.
// The core's whole job is to turn *text* into these plain data structures.
// Each wrapper then decides how to *render* them. That boundary is what makes
// the message bar (and everything else) UI-framework agnostic.

/** How serious a message is. Wrappers map this to colors, icons, etc. */
export type Severity = "info" | "error";

/**
 * A single message destined for the message bar.
 *
 * It is pure data: a line number, a severity, and human-readable text.
 * The core produces it; it has no idea whether it will become a red toast,
 * a console line, or a `<div>`.
 */
export interface Message {
  readonly lineNumber: number;
  readonly severity: Severity;
  readonly text: string;
}

/**
 * The outcome of evaluating one line of the note.
 *
 * `status` discriminates the union so wrappers can switch on it exhaustively.
 */
export type LineResult =
  // Line did not end in "=", so we left it alone.
  | { readonly status: "ignored"; readonly lineNumber: number }
  // Line ended in "=" with an expression on the left: we computed a value.
  // The wrapper may offer the inline "insert result" button.
  | {
      readonly status: "computed";
      readonly lineNumber: number;
      readonly value: number;
    }
  // Line had expressions on *both* sides of "=": we checked the equality.
  | {
      readonly status: "verified";
      readonly lineNumber: number;
      readonly holds: boolean;
      readonly left: number;
      readonly right: number;
    }
  // Something was wrong (bad format, parse error, ...). See `message`.
  | {
      readonly status: "error";
      readonly lineNumber: number;
      readonly message: Message;
    };

/** What the core hands back after processing the whole text field. */
export interface ProcessOutput {
  readonly lines: readonly LineResult[];
  /** Every error/info message, in line order. The message bar renders these. */
  readonly messages: readonly Message[];
}
