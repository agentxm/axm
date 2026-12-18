import type { Change, Status } from "./doc.js";

/** Every symbol choice a painter needs; authored text never supplies one. */
export interface Glyphs {
  readonly outcomes: Readonly<Record<Change | Status, string>>;
  readonly separator: string;
  readonly cancelled: string;
  readonly deferred: string;
  readonly keySeparator: string;
  /**
   * What leads a nested row's name: a branch, the last branch of its group,
   * and the trunk a branch's wrapped lines continue beside. Each is as wide
   * as one level of nesting.
   */
  readonly tree: { readonly branch: string; readonly last: string; readonly trunk: string };
}

export const unicodeGlyphs: Glyphs = {
  cancelled: "■",
  deferred: "○",
  keySeparator: " · ",
  tree: { branch: "├ ", last: "└ ", trunk: "│ " },
  outcomes: {
    ok: "✔",
    warn: "▲",
    error: "✖",
    info: "●",
    create: "+",
    update: "~",
    remove: "-",
    unchanged: "=",
    blocked: "▲",
    failed: "✖",
    "rolled-back": "↶",
    "not-tried": ".",
  },
  separator: ", ",
};

export const asciiGlyphs: Glyphs = {
  cancelled: "-",
  deferred: "o",
  keySeparator: " | ",
  tree: { branch: "|-", last: "`-", trunk: "| " },
  outcomes: {
    ok: "ok",
    warn: "!!",
    error: "xx",
    info: "..",
    create: "+",
    update: "~",
    remove: "-",
    unchanged: "=",
    blocked: "!!",
    failed: "xx",
    "rolled-back": "<",
    "not-tried": ".",
  },
  separator: ", ",
};
