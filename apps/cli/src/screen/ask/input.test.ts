import * as Result from "effect/Result";
import { describe, expect, it } from "vitest";

import type { AskKey, InputAsk } from "./ask.js";
import { initialInputState, reduceInput, type InputAction } from "./input.js";

const fileName: InputAsk<string> = {
  _tag: "Input",
  question: "Instructions file name",
  validate: (raw) =>
    raw.trim().length === 0 ? Result.fail("Enter a file name.") : Result.succeed(raw.trim()),
};

/** Every character of `text` as the key a terminal reports for it. */
const typed = (text: string): ReadonlyArray<AskKey> =>
  [...text].map((char) => ({ name: char, char, ctrl: false }));

const replay = (keys: ReadonlyArray<AskKey>): InputAction<string> =>
  keys.reduce<InputAction<string>>(
    (action, next) => (action._tag === "Next" ? reduceInput(fileName, action.state, next) : action),
    { _tag: "Next", state: initialInputState },
  );

describe("reduceInput", () => {
  it("enter submits what validate made of the line", () => {
    expect(replay([...typed(" AGENTS.md "), { name: "return", ctrl: false }])).toEqual({
      _tag: "Submit",
      submission: { value: "AGENTS.md", raw: " AGENTS.md " },
    });
  });
});
