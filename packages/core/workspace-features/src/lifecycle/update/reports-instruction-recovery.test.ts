import * as fs from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";

import {
  StepFailureConversion,
  kernelFailureToStepFailure,
} from "@agentxm/workspace-kernel/reconciliation";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import {
  applyInstall,
  previewInstall,
  installRequest,
  makeInstallWorld,
} from "../../testing/install-world.js";
import { applySync } from "../../testing/sync-fixture.js";
import {
  configuredUpdateRequest,
  targetedUpdateRequest,
  previewUpdate,
  expectResolved,
} from "./test-helpers.js";

// Each refusing route keeps one example; the two instruction producers
// alternate across them because both reach the same shared instruction route.
for (const [kind, route] of [
  ["rule", "install"],
  ["knowledge", "targeted-update"],
  ["rule", "bulk-update"],
] as const)
  it.effect(`${route} of a ${kind} Pack reports and recovers a missing instruction alias`, () => {
    const { workspace, registry, cleanup } = makeInstallWorld({
      settings: {
        agents: ["claude-code", "codex"],
        instructionFiles: { fileName: "AGENTS.md" },
      },
    });
    const versions = [{ version: "1.0.0", body: "Guidance." }];
    if (kind === "rule") registry.writeRule("policy", versions);
    else registry.writeKnowledge("policy", versions);
    const dependencies = { [`@acme/${kind === "rule" ? "rules" : "knowledge"}/policy`]: "^1.0.0" };
    registry.writePack("toolkit", [{ version: "1.0.0", dependencies }]);
    const request = installRequest({
      type: "pack",
      subject: { kind: "source", source: "@acme/packs/toolkit" },
    });
    const retry = Effect.gen(function* () {
      if (route === "install") return yield* previewInstall(request);
      return expectResolved(
        yield* previewUpdate(
          route === "targeted-update"
            ? targetedUpdateRequest({ source: "@acme/packs/toolkit" })
            : configuredUpdateRequest({}),
        ),
      );
    });
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* applyInstall(request);
          if (route !== "install")
            registry.writePack("toolkit", [
              { version: "1.0.0", dependencies },
              { version: "1.1.0", dependencies },
            ]);
          const alias = path.join(workspace.root, "CLAUDE.md");
          fs.unlinkSync(alias);
          const before = workspace.snapshot();
          const error = yield* retry.pipe(Effect.flip);
          expect(error).toMatchObject({
            category: "conflict",
            detail: expect.stringContaining(alias),
            suggestions: [{ invocation: { command: ["sync"], arguments: [] } }],
          });
          expect(workspace.snapshot()).toEqual(before);
          yield* applySync();
          expect(fs.existsSync(alias)).toBe(true);
          expect(["previewed", "no-op"]).toContain(deriveOperationOutcome(yield* retry));
        }).pipe(
          Effect.provideService(StepFailureConversion, {
            toStepFailure: kernelFailureToStepFailure,
          }),
        ),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  });
