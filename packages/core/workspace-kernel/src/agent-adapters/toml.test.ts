import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";
import { stringifyTomlKey, stringifyTomlValue } from "./toml.js";

describe("toml utilities", () => {
  it.each([
    ["a backslash sequence after a line break", "Match\n\\d+ in C:\\work"],
    ["three quotes after a line break", 'a\n""" b'],
    ["quote runs up to the closing delimiter", 'a\n""""'],
    ["a leading line break", "\nindented"],
    ["carriage returns and control characters", "a\r\nb\u0000c\u007fd\te"],
    ["a one-line backslash and quote", 'say "\\n" literally'],
  ])("round-trips %s exactly", (_, value) => {
    expect(parse(`value = ${stringifyTomlValue(value)}`)).toEqual({ value });
  });

  it("round-trips a quoted key with escapes", () => {
    const key = 'odd "key"\\\n';
    expect(parse(`${stringifyTomlKey(key)} = 1`)).toEqual({ [key]: 1 });
  });
});
