import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { makeRecordingFileSystem } from "@agentxm/test-support";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Effect from "effect/Effect";

import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { AdoptMcpServers } from "../index.js";
import { makeConfigurationFixture } from "../testing.js";

const fixtureForBatch = () =>
  makeConfigurationFixture({
    settings: { agents: ["claude-code", "cursor"] },
    files: {
      ".cursor/mcp.json": JSON.stringify({
        mcpServers: {
          good: { command: "node", args: ["fixture.js"] },
          blocked: { command: "node", args: ["fixture.js"], unsupportedHostOption: true },
        },
      }),
    },
  });

describe("selected native adoption batch", () => {
  it.effect("writes nothing when the default batch contains a blocker", () => {
    const fixture = fixtureForBatch();
    const before = fixture.snapshot();
    return fixture
      .provide(
        Effect.gen(function* () {
          const candidate = yield* AdoptMcpServers.prepare();
          expect(candidate.preflight.conflicts.map((finding) => finding.name)).toContain("blocked");
          yield* AdoptMcpServers.previewOrApply(candidate, preapprovedPlanExecution).pipe(
            Effect.result,
          );
          expect(fixture.snapshot()).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(fixture.cleanup)));
  });
  it.effect("adopts an explicit valid subset and preserves the excluded blocker", () => {
    const fixture = fixtureForBatch();
    return fixture
      .provide(
        Effect.gen(function* () {
          const candidate = yield* AdoptMcpServers.prepare(["good"]);
          expect(candidate.preflight.conflicts).toEqual([]);
          const result = yield* AdoptMcpServers.previewOrApply(candidate, preapprovedPlanExecution);
          expect(deriveOperationOutcome(result)).toBe("applied");
          const native: unknown = JSON.parse(fixture.readFile(".cursor/mcp.json"));
          expect(native).toMatchObject({
            mcpServers: {
              blocked: { command: "node", args: ["fixture.js"], unsupportedHostOption: true },
            },
          });
          expect(fixture.readFile("axm.json")).toContain('"good"');
          expect(fixture.readFile("axm.json")).not.toContain('"blocked"');
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(fixture.cleanup)));
  });
  it.effect(
    "refuses a source document changed after discovery without reverting that foreign edit",
    () => {
      const fixture = fixtureForBatch();
      return Effect.gen(function* () {
        const { fileSystem, recording } = makeRecordingFileSystem(yield* FileSystem.FileSystem);
        const path = yield* Path.Path;
        const native = path.join(fixture.workspaceRoot, ".cursor/mcp.json");
        yield* fixture
          .provide(
            Effect.gen(function* () {
              const candidate = yield* AdoptMcpServers.prepare(["good"]);
              expect(recording.contentReads(native)).toBe(1);
              fixture.writeFile(
                ".cursor/mcp.json",
                JSON.stringify({ mcpServers: { good: { command: "changed" } } }),
              );
              const afterForeignEdit = fixture.snapshot();
              const result = yield* AdoptMcpServers.previewOrApply(
                candidate,
                preapprovedPlanExecution,
              );
              expect(result.blocking?.class).toBe("stale-candidate");
              expect(recording.contentReads(native)).toBe(2);
              expect(fixture.snapshot()).toEqual(afterForeignEdit);
            }),
          )
          .pipe(Effect.provideService(FileSystem.FileSystem, fileSystem));
      }).pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(fixture.cleanup)));
    },
  );
});
