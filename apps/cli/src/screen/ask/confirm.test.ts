import { describe, expect, it } from "vitest";

import type { ConfirmAsk, ConfirmChoice } from "./ask.js";
import { initialConfirmState, reduceConfirm } from "./confirm.js";

type GateAnswer = "declined" | "approved";

const no: ConfirmChoice<GateAnswer> = { key: "n", word: "no", value: "declined" };
const yes: ConfirmChoice<GateAnswer> = { key: "y", word: "yes", value: "approved" };

const gate: ConfirmAsk<GateAnswer> = {
  _tag: "Confirm",
  question: "Apply 4 changes?",
  label: "Apply changes",
  choices: [no, yes],
};

describe("reduceConfirm", () => {
  it("enter takes the first choice, which is the default", () => {
    expect(reduceConfirm(gate, initialConfirmState, { name: "return", ctrl: false })).toEqual({
      _tag: "Submit",
      submission: no,
    });
  });
});
