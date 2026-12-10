import * as path from "node:path";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import { ConfigureAgents } from "@agentxm/workspace-features/configuration";
import { makeConfigurationFixture } from "@agentxm/workspace-features/configuration/testing";
import { ExportLock, resolveViewHandle } from "@agentxm/workspace-features/inspection";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { verifyWorkspaceRead, workspaceQuery } from "@agentxm/workspace-kernel/workspace-state";

it.effect(
  "lock export, typed view and agent selection share only the documents each operation demands",
  () => {
    const f = makeConfigurationFixture({
      settings: {
        owner: "@acme",
        agents: ["claude-code"],
        skills: { review: { source: "@acme/skills/review@1.0.0" } },
      },
      files: { "axm.lock": "version = 1\n" },
    });
    return Effect.gen(function* () {
      const host = yield* FileSystem.FileSystem;
      const lock = path.join(f.root, "axm.lock");
      const settings = path.join(f.root, "axm.json");
      const reads: string[] = [];
      const recorder = FileSystem.make({
        ...host,
        readFile: (file) =>
          Effect.suspend(() => {
            if (file === lock || file === settings) reads.push(file);
            return host.readFile(file);
          }),
      });
      yield* f.provide(
        workspaceQuery(
          Effect.gen(function* () {
            const exported = yield* ExportLock.query();
            expect(exported).toContain("CycloneDX");
            expect(reads).toEqual([lock]);
            const typed = yield* resolveViewHandle({
              handle: "review",
              type: Option.some("skill"),
            });
            expect(typed).toEqual({ owner: "@acme", type: "skill", name: "review" });
            const selected = yield* ConfigureAgents.list();
            expect(selected.configured).toContain("claude-code");
            expect(reads.filter((file) => file === lock)).toHaveLength(1);
            expect(reads.filter((file) => file === settings)).toHaveLength(1);
            const all = yield* ConfigureAgents.list({ available: true });
            expect(all.items.length).toBeGreaterThan(selected.items.length);
            expect(yield* ExportLock.query()).toBe(exported);
            expect(reads).toHaveLength(2);
            f.writeFile("axm.lock", "version = 999\n");
            const refused = yield* verifyWorkspaceRead(ExportLock.query()).pipe(Effect.result);
            expect(refused).toMatchObject({
              _tag: "Failure",
              failure: { _tag: "LockfileVersionUnsupported" },
            });
            expect(reads.filter((file) => file === lock)).toHaveLength(2);
            expect(reads.filter((file) => file === settings)).toHaveLength(1);
          }),
        ).pipe(Effect.provideService(FileSystem.FileSystem, recorder)),
      );
    }).pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(f.cleanup)));
  },
);
