import { afterEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";

import { deriveOperationOutcome, previewPlanExecution } from "@agentxm/workspace-kernel/operations";
import { ConfigureHook } from "../index.js";
import { makeConfigurationFixture } from "../testing.js";

describe("Hook extension configuration preview", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  for (const valid of [true, false]) {
    it.effect(`${valid ? "valid" : "invalid"} values leave every file unchanged`, () => {
      const world = makeConfigurationFixture({
        settings: { owner: "@acme", agents: [], hooks: { audit: "workspace" } },
        files: {
          "hooks/audit/hook.json": JSON.stringify({
            owner: "@acme",
            type: "hook",
            name: "audit",
            version: "1.0.0",
            configuration: { label: { type: "string", required: true } },
            bindings: {
              audit: { event: "native", effects: [], coverage: "matched", onFailure: "host" },
            },
            implementations: [
              {
                id: "claude",
                protocol: "claude-code",
                bindings: [
                  {
                    id: "audit",
                    event: "PreToolUse",
                    handler: {
                      type: "command",
                      runtime: "bash",
                      entrypoint: "src/hook.sh",
                      args: [{ config: "label" }],
                    },
                  },
                ],
              },
            ],
          }),
          "hooks/audit/src/hook.sh": "#!/usr/bin/env bash\ntouch executed-sentinel\n",
          ".claude/settings.json": "foreign bytes\n",
        },
      });
      cleanups.push(world.cleanup);
      return world
        .provide(
          Effect.gen(function* () {
            const before = world.snapshot();
            const candidate = yield* ConfigureHook.prepare({
              name: "audit",
              configuration: valid ? { label: "preview" } : { unknown: "invalid" },
            }).pipe(Effect.result);
            if (candidate._tag === "Success") {
              expect(valid).toBe(true);
              expect(
                deriveOperationOutcome(
                  yield* ConfigureHook.previewOrApply(candidate.success, previewPlanExecution),
                ),
              ).toBe("previewed");
            } else {
              expect(valid).toBe(false);
              expect(candidate.failure).toMatchObject({
                _tag: "OperationRefused",
                diagnostic: { kind: "workspace-configuration-failed" },
              });
            }
            expect(world.snapshot()).toEqual(before);
            expect(world.exists("executed-sentinel")).toBe(false);
            expect(world.exists("hooks/audit/executed-sentinel")).toBe(false);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    });
  }
});
