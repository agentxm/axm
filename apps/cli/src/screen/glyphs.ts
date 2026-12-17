import type { Change, Status } from "./doc.js";

/** Every symbol choice a painter needs; authored text never supplies one. */
export interface Glyphs {
  readonly outcomes: Readonly<Record<Change | Status, string>>;
  readonly separator: string;
  readonly cancelled: string;
  readonly deferred: string;
  readonly keySeparator: string;
}

export const unicodeGlyphs: Glyphs = {
  cancelled: "■",
  deferred: "○",
  keySeparator: " · ",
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
