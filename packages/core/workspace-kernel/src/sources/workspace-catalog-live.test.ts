import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { vi } from "vitest";
import { expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import { NativePlatformTest } from "../locations/testing.js";
import { WorkspaceFileWriteLocksLive } from "../settlement/live.js";
import {
  AcceptedResolutionWriter,
  DesiredStateReader,
  SettingsWriter,
  workspaceQuery,
} from "../workspace-state/index.js";
import { registrySelection, WorkspaceStateTest } from "../workspace-state/testing.js";
import { WorkspaceCatalogLive } from "./workspace-catalog-live.js";
import { WorkspaceCatalog } from "./workspace-catalog.js";

it.effect(
  "source lookup, the desired graph and recorded projection reads use the selected operation's documents",
  () =>
    Effect.gen(function* () {
      const host = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
      const settings = path.join(root, "axm.json");
      const lock = path.join(root, "axm.lock");
      const setRegistry = (name: string) =>
        host.writeFileString(
          settings,
          JSON.stringify({
            defaultRegistry: name,
            sources: [{ name, type: "registry", location: "https://registry.example.test" }],
          }),
        );
      yield* setRegistry("initial");
      yield* host.writeFileString(lock, "version = 1\n");
      const reads: Array<string> = [];
      const counted = FileSystem.make({
        ...host,
        readFile: (name) =>
          host.readFile(name).pipe(
            Effect.tap(() =>
              Effect.sync(() => {
                if (name === settings || name === lock) reads.push(name);
              }),
            ),
          ),
      });
      const state = WorkspaceStateTest({
        scope: "project",
        projectRoot: decodeAbsolutePathSync(root),
      }).pipe(
        Layer.provide(WorkspaceFileWriteLocksLive),
        Layer.provide(
          ConfigProvider.layer(
            ConfigProvider.fromEnv({ env: { AXM_USER_HOME: path.join(root, "home") } }),
          ),
        ),
      );
      const program = Effect.gen(function* () {
        const catalog = yield* WorkspaceCatalog;
        const recorded = yield* AcceptedResolutionWriter;
        const merge = yield* Effect.acquireRelease(
          Effect.sync(() => vi.spyOn(registrySelection, "mergeSources")),
          (spy) => Effect.sync(() => spy.mockRestore()),
        );
        const read = workspaceQuery(
          Effect.gen(function* () {
            const direct = yield* DesiredStateReader;
            const [selected, sources, graph, fromCatalog, rows, hosts] = yield* Effect.all(
              [
                catalog.defaultRegistry,
                catalog.configuredSources,
                direct.graph(),
                catalog.desiredExtensionGraph,
                recorded.projectionRows("knowledge"),
                catalog.registrySourceHosts,
              ],
              { concurrency: 5 },
            );
            expect(sources.map((source) => source.name)).toContain(selected);
            expect(hosts.map((source) => source.name)).toContain(selected);
            expect(fromCatalog).toBe(graph);
            expect(rows.size).toBe(0);
            return selected;
          }),
        );
        // Both files changed since workspace construction. A bound provider must use
        // the new operation's documents, including when another reader overlaps it.
        yield* setRegistry("first");
        yield* host.writeFileString(lock, "version = 1\n# changed after selection\n");
        reads.length = 0;
        merge.mockClear();
        expect(yield* read).toBe("first");
        expect(merge).toHaveBeenCalledTimes(1);
        expect([...reads].sort()).toEqual([settings, lock].sort());
        yield* setRegistry("second");
        expect(yield* read).toBe("second");
        expect(merge).toHaveBeenCalledTimes(2);
        expect([...reads].sort()).toEqual([settings, settings, lock, lock].sort());
        yield* workspaceQuery(
          Effect.gen(function* () {
            expect(yield* catalog.defaultRegistry).toBe("second");
            yield* setRegistry("edited-after-read");
            yield* (yield* SettingsWriter).addConfiguredAgent("codex");
          }),
        );
        const after = yield* host.readFileString(settings);
        expect(JSON.parse(after)).toMatchObject({
          defaultRegistry: "edited-after-read",
          agents: ["codex"],
        });
      });
      yield* program.pipe(
        Effect.provide(WorkspaceCatalogLive.pipe(Layer.provideMerge(state))),
        Effect.provideService(FileSystem.FileSystem, counted),
      );
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);
