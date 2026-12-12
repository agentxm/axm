import * as textFormat from "../paint-text.js";
import type { Lines } from "../doc.js";
import { duration, remainingTime } from "../grammar.js";
import type { WaitKeys, WaitView } from "./wait.js";

/** Keep handoff instructions and the available keys in scrollback. */
export const waitDoc = (
  view: WaitView,
  keys: WaitKeys,
  facts: { readonly nowMs: number },
): Lines => [
  textFormat.paragraph({
    text: [
      view.status,
      ...(view.expiresAtMs === undefined ? [] : [remainingTime(view.expiresAtMs - facts.nowMs)]),
      ...(keys.open ? ["o to open"] : []),
      ...(keys.copy ? ["c to copy"] : []),
      "esc to stop",
    ].join(", "),
  }),
];

export const waitSettled = (view: WaitView, elapsedMs: number): Lines => [
  textFormat.paragraph({
    tone: "dim",
    text: `${view.label}: Wait completed in ${duration(elapsedMs)}`,
  }),
];
