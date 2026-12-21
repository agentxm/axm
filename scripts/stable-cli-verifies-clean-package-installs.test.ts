import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { readReleaseWorkflow } from "./release-workflow-graph.js";

describe("Stable CLI package installation", () => {
  it.effect("requires clean installations under each supported package manager", () =>
    Effect.sync(() => {
      const workflow = readReleaseWorkflow();
      const verification = workflow.jobs["package-verify"];
      const summary = workflow.jobs["summary"];
      expect(verification?.needs).toBe("release");
      expect(verification?.["continue-on-error"]).not.toBe(true);
      expect(verification?.strategy?.matrix.include).toEqual(
        expect.arrayContaining([
          { os: "ubuntu-latest", manager: "npm" },
          { os: "ubuntu-latest", manager: "pnpm" },
          { os: "ubuntu-latest", manager: "yarn" },
          { os: "macos-latest", manager: "npm" },
          { os: "macos-latest", manager: "pnpm" },
          { os: "windows-latest", manager: "npm" },
        ]),
      );
      expect(
        verification?.steps.some(
          (step) =>
            step.run?.includes("axm:verify-installed-package") &&
            step.run.includes("matrix.manager") &&
            step.run.includes("needs.release.outputs.version"),
        ),
      ).toBe(true);
      expect(summary?.needs).toContain("package-verify");
      expect(
        summary?.steps.some(
          (step) => step.run?.includes("package-verify") && step.run.includes("success"),
        ),
      ).toBe(true);
    }),
  );
});
