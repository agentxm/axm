import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  acceptanceFiles,
  acceptanceLimitSeconds,
  measureAcceptance,
} from "../benchmarks/acceptance-time.js";

const root = resolve("fixture");
const requirement = "setup.requirement.spec.md";
const inventory = (...names: string[]) =>
  JSON.stringify({
    schema_version: 1,
    complete: true,
    files: [
      { path: requirement, declarations: [] },
      ...names.map((name, index) => ({
        path: resolve(root, String(index) + ".test.ts"),
        declarations: [{ name, location: { path: requirement, element: "verification" } }],
      })),
    ],
  });

describe("acceptance examples", () => {
  it("uses the sole procedure or the one named for acceptance, regardless of order", () => {
    expect([...acceptanceFiles(inventory("Platform checks"))]).toEqual([
      resolve(root, "0.test.ts"),
    ]);
    expect([...acceptanceFiles(inventory("Additional check", "Acceptance example"))]).toEqual([
      resolve(root, "1.test.ts"),
    ]);
  });

  it("leaves non-Vitest procedures outside the budget", () => {
    const mixed = inventory("Platform checks", "Manual review").replace("1.test.ts", "review.md");
    expect([...acceptanceFiles(mixed)]).toEqual([resolve(root, "0.test.ts")]);
  });

  it("rejects truncated and incomplete source inventories", () => {
    expect(() => acceptanceFiles("{")).toThrow();
    expect(() => acceptanceFiles(inventory("Check").replace("true", "false"))).toThrow();
  });

  it("refuses a missing or ambiguous procedure", () => {
    expect(() => acceptanceFiles(inventory())).toThrow("No acceptance examples");
    expect(() => acceptanceFiles(inventory("Additional check"))).toThrow(requirement);
    expect(() => acceptanceFiles(inventory("One", "Two"))).toThrow(requirement);
    expect(() => acceptanceFiles(inventory("Acceptance A", "Acceptance B"))).toThrow(requirement);
  });
});

const selected = new Set([
  resolve(root, "scripts/example.test.ts"),
  resolve(root, "apps/cli-e2e/src/example.e2e.test.ts"),
  resolve(root, "apps/cli-e2e/src/performance.e2e.test.ts"),
]);
const timing = (name: string, time: string) =>
  '<testsuite name="' + name + '" time="' + time + '"></testsuite>';
const check = (scripts: string, performance?: string) =>
  measureAcceptance(selected, {
    root,
    ownerOf: (file) => {
      const cli = file.startsWith("apps");
      return {
        name: cli ? "cli-e2e" : "axm",
        root: cli ? "apps/cli-e2e" : "",
        sourceRoot: cli ? "apps/cli-e2e/src" : "scripts",
        tags: [],
        targets: {},
      };
    },
    read: (file) => {
      if (file === "test-results/scripts/junit.xml") return scripts;
      if (file === "test-results/cli-e2e/junit.xml")
        return timing("src/example.e2e.test.ts", "70") + timing("src/unrelated.test.ts", "800");
      if (file === "test-results/cli-e2e-performance/junit.xml" && performance !== undefined)
        return timing("src/performance.e2e.test.ts", performance);
      throw new Error("Missing " + file);
    },
  });

describe("aggregate acceptance timing", () => {
  it("counts only selected files from scripts, CLI processes and isolated performance", () => {
    const decision = readFileSync(
      new URL(
        "../specs/quality/testability/testability.quality-attribute.spec.md",
        import.meta.url,
      ),
      "utf8",
    );
    expect(decision).toContain("exceeds " + String(acceptanceLimitSeconds) + " seconds");
    const scripts = timing("example.test.ts", "80");
    expect(check(scripts, "210")).toContain("3 acceptance files");
    expect(() => check(scripts, "210.001")).toThrow("limit");
  });

  it("rejects missing or duplicate measurements and missing reports", () => {
    const scripts = timing("example.test.ts", "3");
    expect(() => check("", "1")).toThrow("Missing timings");
    expect(() => check(scripts + scripts, "1")).toThrow("Duplicate timing");
    expect(() => check(scripts)).toThrow("Missing test-results/cli-e2e-performance/junit.xml");
  });

  it.each(["", "-1", "false", "NaN", "1e900", "12s"])("rejects invalid duration %s", (time) => {
    expect(() => check(timing("example.test.ts", time), "1")).toThrow("Invalid timing");
  });
});
