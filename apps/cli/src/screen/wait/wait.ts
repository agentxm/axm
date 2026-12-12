import type * as Effect from "effect/Effect";

import type { Lines } from "../doc.js";
import { isQuitKey, type InteractionKey } from "../interaction.js";

/** One handoff to a person, as the terminal shows it while it stands open. */
export interface WaitView {
  /**
   * The lifecycle unit this wait parks. A wait whose subject is a unit id
   * identifies the paused unit for as long as it stands open.
   */
  readonly subject: string;
  /** Why the operation is parked, as human narration and machine output read it. */
  readonly detail: string;
  /** The label the settled line carries. */
  readonly label: string;
  /** Status printed when the wait starts. */
  readonly status: string;
  /** Instructions and copyable values printed once before the wait. */
  readonly brief: Lines;
  /** Expiry time in epoch milliseconds, shown as an absolute deadline in scrollback. */
  readonly expiresAtMs?: number;
}

/** What a wait's keys do. A key with nothing to do is not offered. */
export interface WaitActions {
  /** Reopen the browser at the handoff's location. */
  readonly open?: Effect.Effect<unknown>;
  /** Copy the value the person needs, usually the link. */
  readonly copy?: Effect.Effect<unknown>;
}

/** Which keys one wait offers, which decides both its instructions and its key handler. */
export interface WaitKeys {
  readonly open: boolean;
  readonly copy: boolean;
}

export const waitKeys = (actions: WaitActions): WaitKeys => ({
  open: actions.open !== undefined,
  copy: actions.copy !== undefined,
});

type WaitKeyAction = "open" | "copy" | "stop" | "ignore";

/**
 * One key against an open wait. Escape and an interrupt stop it; `o` and `c`
 * act where the wait offers them. Every other key leaves the wait exactly as
 * it stood, because a wait has nothing to answer.
 */
export const reduceWaitKey = (key: InteractionKey, keys: WaitKeys): WaitKeyAction => {
  if (isQuitKey(key) || key.name === "escape") return "stop";
  const typed = (key.char ?? key.name).toLowerCase();
  if (keys.open && typed === "o") return "open";
  if (keys.copy && typed === "c") return "copy";
  return "ignore";
};
