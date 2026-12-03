import { describe, expect, it } from "vitest";

import { pickAsk, type AskKey, type PickOption } from "./ask.js";
import { initialPickState, reducePick, type PickAction, type PickState } from "./pick.js";

const skill = (title: string, details: string, selected?: true): PickOption<string> => ({
  title,
  details: [details],
  value: title,
  group: "Skills",
  ...(selected === undefined ? {} : { selected }),
});

/** Four grouped skills, two already picked. */
const toolkit = pickAsk({
  question: "Which extensions should be installed?",
  label: "Extensions",
  noun: { one: "extension", other: "extensions" },
  options: [
    skill("code-review", "Reviews a diff before you open a pull request", true),
    skill("triage", "Sorts incoming issues by severity", true),
    skill("changelog", "Drafts release notes from merged work"),
    skill("standup", "Summarises yesterday from your commits"),
  ],
});

const key = (name: string): AskKey => ({
  name,
  ...(name.length === 1 ? { char: name } : {}),
  ctrl: false,
});

const space: AskKey = { name: "space", char: " ", ctrl: false };

const stateAfter = (keys: ReadonlyArray<AskKey>): PickState => {
  const action = keys.reduce<PickAction>(
    (current, next) =>
      current._tag === "Next" ? reducePick(toolkit, current.state, next) : current,
    { _tag: "Next", state: initialPickState(toolkit) },
  );
  if (action._tag !== "Next") throw new Error(`the list settled: ${action._tag}`);
  return action.state;
};

describe("reducePick", () => {
  it("toggles only the options of a group that the filter shows", () => {
    // `diff` leaves code-review under Skills; the caret moves to it, then up to
    // its header, which toggles code-review alone and leaves hidden triage picked.
    const state = stateAfter([...[..."diff"].map(key), key("up"), space]);
    expect([...state.picked].sort((left, right) => left - right)).toEqual([1]);
  });
});
