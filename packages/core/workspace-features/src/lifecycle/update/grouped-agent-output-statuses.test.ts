import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import { zipSync } from "fflate";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import {
  applyInstallAcceptingExecutionChanges,
  installRequest,
} from "../../testing/install-world.js";
import { makeLifecycleFixture } from "../testing.js";
import { configuredUpdateRequest } from "./test-helpers.js";
import { UpdateExtensions } from "./update-extensions.js";

it.effect("a co-located Rule's preflight leaves the selected Skill's evidence intact", () => {
  const source = "https://packages.example.test/components.zip";
  const data = (value: string) => new TextEncoder().encode(value);
  const manifest = (type: string) =>
    data(JSON.stringify({ type, owner: "@acme", name: "joint", version: "1.0.0" }));
  const archive = (body: string) =>
    zipSync({
      "vendor/joint/skill.json": manifest("skill"),
      "vendor/joint/src/SKILL.md": data(
        "---\nname: joint\ndescription: Joint guidance.\n---\n# Skill\n" + body,
      ),
      "vendor/joint/rule.json": manifest("rule"),
      "vendor/joint/src/RULE.md": data("# Joint\n" + body),
    });
  let bytes = archive("Original.");
  const client = HttpClient.make((request) =>
    Effect.succeed(HttpClientResponse.fromWeb(request, new Response(bytes))),
  );
  const workspace = makeLifecycleFixture({
    sources: "live",
    settings: { agents: ["claude-code"], instructionFiles: { fileName: "AGENTS.md" } },
    httpClient: Layer.succeed(HttpClient.HttpClient, client),
  });
  const run = Effect.gen(function* () {
    for (const type of ["skill", "rule"] as const) {
      const installed = yield* applyInstallAcceptingExecutionChanges(
        installRequest({ type, subject: { kind: "source", source }, names: ["joint"] }),
      );
      expect(deriveOperationOutcome(installed)).toBe("applied");
    }
    bytes = archive("New body.");
    const candidate = yield* UpdateExtensions.prepare(
      configuredUpdateRequest({ type: "skill", nameFilters: ["joint"] }),
    );
    if (candidate.outcome !== "planned") return expect.fail(candidate.outcome);
    const steps = candidate.execution.plan.jobs.flatMap((job) => job.steps);
    expect(steps).toHaveLength(1);
    const forecast = steps[0]?.agentOutputStatuses;
    const { operationResult } = yield* UpdateExtensions.previewOrApply(
      candidate,
      preapprovedPlanExecution,
    );
    expect(deriveOperationOutcome(operationResult)).toBe("applied");
    expect(workspace.readFile("AGENTS.md")).toContain("New body.");
    expect(workspace.readFile(".claude/skills/joint/SKILL.md")).toContain("New body.");
    expect(forecast).toMatchObject([
      { extensionType: "rule", name: "joint", reasonCode: "planned-native-unit" },
      {
        extensionType: "skill",
        name: "joint",
        outcome: "projected",
        nativeUnits: [{ address: { kind: "entry" } }],
      },
    ]);
    expect(operationResult.units).toMatchObject([
      {
        state: "committed",
        agentOutputStatuses: [
          {
            extensionType: "skill",
            name: "joint",
            outcome: "current",
            nativeUnits: [{ address: { kind: "entry" } }],
          },
        ],
      },
    ]);
  });
  return workspace
    .provide(run)
    .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(workspace.cleanup)));
});
