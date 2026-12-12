import { describe, expect, it } from "@effect/vitest";

import {
  classifyVersionRelation,
  decideUpgrade,
  Yarn,
  Npm,
  type VersionRelation,
  type InstallMethodType,
} from "./index.js";

describe("decideUpgrade", () => {
  const yarn = (managerMajorVersion: number) =>
    new Yarn({ importUrl: "file:///axm", managerMajorVersion });
  const rows: ReadonlyArray<
    readonly [VersionRelation, boolean, InstallMethodType, ReturnType<typeof decideUpgrade>]
  > = [
    ["current", true, yarn(3), "manual"],
    ["current", true, yarn(1), "mutate"],
    ["unknown-local", false, new Npm({ importUrl: "file:///axm" }), "mutate"],
  ];

  it.each(rows)("%s reinstall=%s method=%j => %s", (relation, reinstall, method, expected) => {
    expect(decideUpgrade(relation, { reinstall, method })).toBe(expected);
  });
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
