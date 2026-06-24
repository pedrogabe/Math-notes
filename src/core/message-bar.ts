// The UI-framework-agnostic message bar.
//
// This is the piece worth dwelling on. The core *generates* messages; the UI
// *renders* them. We never let those two responsibilities meet in the same
// object. The contract between them is a single tiny interface — a "port", in
// hexagonal-architecture terms:
//
//        ┌────────────┐   Message[]   ┌──────────────────┐   "draw it"   ┌─────────┐
//        │   core      │ ───────────▶ │  MessageBar      │ ───────────▶ │ adapter │
//        │ (process)   │              │  (this file)     │              │ term/web │
//        └────────────┘              └──────────────────┘              └─────────┘
//
// The MessageBar holds state (the current messages) and notifies a *renderer*
// whenever that state changes. A renderer is just a function. The terminal
// wrapper's renderer prints lines; the web wrapper's renderer patches the DOM.
// Neither knows the other exists, and the core knows about neither.

import type { Message } from "./types.ts";

/**
 * A renderer is any function that knows how to display a set of messages.
 * That is the *entire* surface a UI must implement. This is why the bar is
 * framework-agnostic: "framework" never appears in the type.
 */
export type MessageRenderer = (messages: readonly Message[]) => void;

export class MessageBar {
  private messages: readonly Message[] = [];
  private readonly renderers: Set<MessageRenderer> = new Set();

  /** Subscribe a renderer. Returns an unsubscribe function. */
  subscribe(renderer: MessageRenderer): () => void {
    this.renderers.add(renderer);
    renderer(this.messages); // paint current state immediately
    return () => this.renderers.delete(renderer);
  }

  /** Replace the displayed messages and notify every renderer. */
  setMessages(messages: readonly Message[]): void {
    this.messages = messages;
    this.emit();
  }

  /** Convenience: clear the bar. */
  clear(): void {
    this.setMessages([]);
  }

  current(): readonly Message[] {
    return this.messages;
  }

  private emit(): void {
    for (const render of this.renderers) render(this.messages);
  }
}
