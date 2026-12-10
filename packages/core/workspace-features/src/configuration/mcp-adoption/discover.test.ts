import { makeRecordingFileSystem } from "@agentxm/test-support";
import { verifyWorkspaceRead, workspaceQuery } from "@agentxm/workspace-kernel/workspace-state";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { AdoptMcpServers } from "../index.js";
import { makeConfigurationFixture } from "../testing.js";

it.effect(
  "native import discovery shares one source read across selections and rechecks changed MCP input in fresh verification",
  () => {
    const relative = ".cursor/mcp.json";
    const configuration = (name: string, command: string) =>
      JSON.stringify({ mcpServers: { [name]: { command, args: [] } } });
    const fixture = makeConfigurationFixture({
      settings: { agents: ["cursor"] },
      files: { [relative]: configuration("server", "initial") },
    });
    return Effect.gen(function* () {
      const { fileSystem, recording } = makeRecordingFileSystem(yield* FileSystem.FileSystem);
      const path = yield* Path.Path;
      const native = path.join(fixture.workspaceRoot, relative);
      yield* fixture
        .provide(
          workspaceQuery(
            Effect.gen(function* () {
              const selected = yield* AdoptMcpServers.discover(["server"]);
              expect(selected.preflight.conflicts).toEqual([]);
              expect(selected.preflight.candidates).toMatchObject([
                { name: "server", definition: { command: "initial" } },
              ]);
              expect(recording.contentReads(native)).toBe(1);
              const again = yield* AdoptMcpServers.discover(["server"]);
              expect(again.preflight.candidates).toMatchObject([
                { name: "server", definition: { command: "initial" } },
              ]);
              const missing = yield* AdoptMcpServers.discover(["other"]);
              expect(missing.preflight.candidates).toEqual([]);
              expect(missing.preflight.conflicts.map((item) => item.name)).toEqual(["other"]);
              expect(recording.contentReads(native)).toBe(1);
              fixture.writeFile(relative, configuration("other", "changed"));
              const fresh = yield* verifyWorkspaceRead(
                AdoptMcpServers.discover(["server", "other"]),
              );
              expect(fresh.preflight.candidates).toMatchObject([
                { name: "other", definition: { command: "changed" } },
              ]);
              expect(fresh.preflight.conflicts.map((item) => item.name)).toEqual(["server"]);
              expect(recording.contentReads(native)).toBe(2);
            }),
          ),
        )
        .pipe(Effect.provideService(FileSystem.FileSystem, fileSystem));
    }).pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(fixture.cleanup)));
  },
);
