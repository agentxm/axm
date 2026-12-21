import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach } from "vitest";

import { lintProjectWithHome, lintServices } from "../test-helpers.js";
import { makeLintWorkspace } from "../testing.js";

describe("Missing settings", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("completes with a workspace/initialized error and creates nothing", () => {
    const project = makeLintWorkspace();
    project.remove("axm.json");
    const home = makeLintWorkspace();
    cleanups.push(project.cleanup, home.cleanup);
    return Effect.gen(function* () {
      const before = project.snapshot();
      const { document, outcome } = yield* lintProjectWithHome(project, home.root);
      expect(outcome).toBe("fail");
      expect(
        document.findings
          .filter(({ ruleId }) => ruleId === "workspace/initialized")
          .map(({ severity, message, location }) => ({ severity, message, file: location?.file })),
      ).toEqual([
        {
          severity: "error",
          message: "The workspace settings file is missing.",
          file: "axm.json",
        },
      ]);
      expect(project.exists("axm.json")).toBe(false);
      expect(project.snapshot()).toEqual(before);
    }).pipe(Effect.provide(lintServices(project)));
  });
});
