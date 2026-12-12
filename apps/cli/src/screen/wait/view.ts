import * as textFormat from "../paint-text.js";
import type { Lines } from "../doc.js";
import { duration, moment } from "../grammar.js";
import type { WaitKeys, WaitView } from "./wait.js";

/** Keep handoff instructions and the available keys in scrollback. */
export const waitDoc = (
  view: WaitView,
  keys: WaitKeys | undefined,
  facts: { readonly nowMs: number },
): Lines => [
  textFormat.paragraph({
    text: [
      view.status,
      ...(view.expiresAtMs === undefined
        ? []
        : [view.expiresAtMs <= facts.nowMs ? "expired" : `expires ${moment(view.expiresAtMs)}`]),
      ...(keys?.open ? ["o to open"] : []),
      ...(keys?.copy ? ["c to copy"] : []),
      ...(keys === undefined ? [] : ["esc to stop"]),
    ].join(", "),
  }),
];

export const waitSettled = (view: WaitView, elapsedMs: number): Lines => [
  textFormat.paragraph({
    tone: "dim",
    text: `${view.label} wait ended after ${duration(elapsedMs)}`,
  }),
];
