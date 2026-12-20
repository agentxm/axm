import { describe, expect, it } from "@effect/vitest";

import { markdownHeadings } from "./headings.js";

const atx = (line: string) => markdownHeadings(line).map(({ level, text }) => ({ level, text }));

describe("ATX headings", () => {
  it.each([
    ["# Title", [{ level: 1, text: "Title" }]],
    ["   ###### Deep", [{ level: 6, text: "Deep" }]],
    ["## \t Spaced \t ", [{ level: 2, text: "Spaced" }]],
    ["## Closed ##", [{ level: 2, text: "Closed" }]],
    ["## Closed\t#   ", [{ level: 2, text: "Closed" }]],
    ["## C#", [{ level: 2, text: "C#" }]],
    ["## Escaped \\#", [{ level: 2, text: "Escaped \\#" }]],
    ["## Not # closed x", [{ level: 2, text: "Not # closed x" }]],
    ["## Wide\u00a0##", [{ level: 2, text: "Wide\u00a0##" }]],
    ["## \u00a0Nbsp\u00a0 ##", [{ level: 2, text: "Nbsp" }]],
    ["## ###", []],
    ["##", []],
    ["####### Seven", []],
    ["#Tight", []],
    ["    # Indented", []],
    ["## Carriage\rreturn", []],
    ["## Separator\u2028line", []],
  ] as const)("reads %j as %j", (line, expected) => {
    expect(atx(line)).toEqual(expected);
  });
});
