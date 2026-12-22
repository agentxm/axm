import { describe, expect, expectTypeOf, it } from "vitest";
import { pipe } from "effect/Function";
import * as Option from "effect/Option";
import { extensionName, handle } from "../../test-helpers.js";
import {
  extensionRefName,
  isExtensionRefOfType,
  sourceHolds,
  type ExtensionRef,
} from "./extension-ref.js";
import { sourceInheritedMembersNamed } from "./pack.js";
import type { SkillExtensionRef } from "./skill.js";

const owner = handle("@acme");
const name = extensionName("review");
const local = {
  refType: "local",
  owner,
  name,
  location: "file:///review",
  source: { type: "local", path: "./review" },
} as const;

const references: ReadonlyArray<ExtensionRef> = [
  { ...local, type: "rule", rule: { name } },
  {
    ...local,
    type: "skill",
    heldBySource: true,
    skill: { name, metadata: Option.none(), description: Option.none() },
  },
];

describe("Extension reference selection", () => {
  it("narrows by kind in a branch, a pipeline and a collection predicate", () => {
    const skills = references.filter(isExtensionRefOfType("skill"));
    expectTypeOf(skills).toEqualTypeOf<Array<SkillExtensionRef>>();
    expect(skills).toEqual([references[1]]);
    expectTypeOf<"unknown">().not.toExtend<Parameters<typeof isExtensionRefOfType>[1]>();
    for (const ref of references) {
      const matches = ref.type === "skill";
      expect(pipe(ref, isExtensionRefOfType("skill"))).toBe(matches);
      if (isExtensionRefOfType(ref, "skill")) {
        expectTypeOf(ref).toEqualTypeOf<SkillExtensionRef>();
        expect(matches).toBe(true);
        expect(extensionRefName(ref)).toBe(ref.skill.name);
        expect(sourceHolds(ref)).toBe(true);
      } else {
        expect(matches).toBe(false);
        expect(sourceHolds(ref)).toBe(false);
      }
    }
  });

  it("excludes same-named extensions of another type when resolving Pack members", () => {
    const members = references.filter((ref) => ref.type !== "pack");
    expect(
      sourceInheritedMembersNamed({ sourceMembers: members }, { owner, name, type: "skill" }),
    ).toEqual([references[1]]);
  });
});
