import { describe, expect, it } from "@effect/vitest";

import { classifyVersionRelation, decideUpgrade, type VersionRelation } from "./policy.js";

describe("decideUpgrade", () => {
  const rows: ReadonlyArray<
    readonly [VersionRelation, boolean, boolean, ReturnType<typeof decideUpgrade>]
  > = [
    ["current", true, false, "manual"],
    ["unknown-local", false, true, "mutate"],
  ];

  it.each(rows)(
    "%s reinstall=%s supported=%s => %s",
    (relation, reinstall, supported, expected) => {
      expect(decideUpgrade(relation, reinstall, supported)).toBe(expected);
    },
  );
});

describe("version relationships", () => {
  it.each([
    ["invalid", "2.0.0", null, "unknown-local"],
    ["2.0.0-rc.1", "2.0.0", "2.0.0-rc.1", "upgrade-available"],
  ] as const)("classifies local %s against target %s", (local, target, normalized, relation) => {
    expect(classifyVersionRelation(local, target)).toEqual({
      localVersion: normalized,
      versionRelation: relation,
    });
  });
});
