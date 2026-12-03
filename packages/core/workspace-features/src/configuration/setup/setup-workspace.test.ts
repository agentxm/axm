/**
 * Setup trusts an observed settings absence only at the settings path it
 * resolves; an absence observed anywhere else never hides existing settings.
 */
import * as path from "node:path";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";

import { makeSetupFixture } from "../testing.js";
import { SetupWorkspace, type SetupWorkspaceRequest } from "./setup-workspace.js";
import { setupWorkspaceTestLayer } from "./test-helpers.js";

describe("setup preparation over an observed settings absence", () => {
  it.effect("finds existing settings when the absence was observed at another path", () => {
    const fixture = makeSetupFixture({
      files: {
        "axm.json": JSON.stringify({
          agents: ["claude-code"],
          skills: {},
          instructionFiles: { fileName: "AGENTS.md" },
        }),
        "axm.lock": "version = 1\n",
        "AGENTS.md": "# Team instructions\n",
      },
    });
    const settingsPath = path.join(fixture.root, "axm.json");
    const setupRequest: SetupWorkspaceRequest = {
      scope: "project",
      agents: ["codex"],
      nonInteractive: false,
      projectRoot: decodeAbsolutePathSync(fixture.root),
      telemetryEnabled: false,
      observedSettings: {
        settingsPath: path.join(fixture.root, "nested", "axm.json"),
        exists: false,
      },
    };
    return fixture
      .provide(
        Effect.gen(function* () {
          const prepared = yield* SetupWorkspace.prepare(setupRequest);
          if (prepared._tag !== "SetupWorkspace") return yield* Effect.die("approval required");
          expect({
            settingsExist: prepared.settingsExist,
            settingsPath: prepared.settingsPath,
          }).toEqual({ settingsExist: true, settingsPath });
        }).pipe(Effect.provide(setupWorkspaceTestLayer(setupRequest))),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
  });
});
