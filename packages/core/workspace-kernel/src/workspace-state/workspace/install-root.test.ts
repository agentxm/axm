import * as nodeFs from "node:fs";
import {
  UNCONSTRAINED_DESIRED_NODE,
  type DesiredExtensionNode,
  type DesiredStateGraph,
} from "./desired-state-graph.js";
import * as nodeOs from "node:os";
import * as nodePath from "node:path";
import { FileSystemRecorder, layerRecordingFileSystem } from "@agentxm/test-support";
import { expect, layer } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import { afterEach, beforeEach } from "vitest";
import { makeAbsolutePath } from "@agentxm/extension-model/unstable/path-types";

import { handle, storedLockfileFixture, WorkspaceStateTest } from "../testing.js";
import { NativePlatformTest } from "../../locations/testing.js";
import { WorkspaceFileWriteLocksLive } from "../../settlement/live.js";
import { emitLockfileToml } from "../desired/lockfile/toml.js";
import { WorkspaceRecords } from "./workspace-records.js";
import { workspaceQuery } from "./workspace-operations.js";
import { observeInstallRoot } from "./install-root.js";
import { resolveProjectWorkspaceLayout } from "./layout.js";
import { LOCKFILE_VERSION, type Lockfile } from "../desired/lockfile/schema.js";
import { makeRegistrySkillLockEntry } from "./test-stubs.js";

const node = (name: string): DesiredExtensionNode => ({
  type: "skill",
  name,
  identity: {
    authority: "registry",
    fqn: `@acme/skills/${name}`,
    registry: { sourceName: "agentxm", endpoint: undefined },
  },
  source: `agentxm:@acme/skills/${name}@^1.0.0`,
  enabled: true,
  constraint: UNCONSTRAINED_DESIRED_NODE,
  origins: [{ type: "settings", source: `agentxm:@acme/skills/${name}@^1.0.0`, enabled: true }],
});

const graph = (nodes: ReadonlyArray<DesiredExtensionNode>): DesiredStateGraph => ({
  nodes,
  mcpSourceClosures: [],
  problems: [],
  packMembership: [],
});

layer(NativePlatformTest, { excludeTestServices: true })("install-root inventory", (it) => {
  let root: string;
  beforeEach(() => {
    root = nodeFs.realpathSync(
      nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "axm-install-root-")),
    );
  });
  afterEach(() => nodeFs.rmSync(root, { recursive: true, force: true }));

  const write = (relative: string, content = "") => {
    const absolute = nodePath.join(root, relative);
    nodeFs.mkdirSync(nodePath.dirname(absolute), { recursive: true });
    nodeFs.writeFileSync(absolute, content);
  };
  const observe = (
    desired: DesiredStateGraph,
    locks: { readonly lockfile: Effect.Effect<Lockfile> },
  ) =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const layout = yield* resolveProjectWorkspaceLayout(makeAbsolutePath(path, root), {
        owner: handle("@acme"),
      });
      const inventory = yield* observeInstallRoot({ layout, graph: desired, locks });
      const relative = (absolute: string) => nodePath.relative(root, absolute);
      return {
        packages: inventory.packages.map((entry) => [relative(entry.path), entry.reached]),
        leftovers: inventory.leftovers.map((entry) => relative(entry.path)),
      };
    });

  it.effect("retains a shared path when any accepted binding remains desired", () =>
    Effect.gen(function* () {
      write("agent_extensions/registry.agentxm.ai/@acme/skills/review/skill.json", "{}");
      const entry = makeRegistrySkillLockEntry({ owner: handle("@acme"), name: "review" });
      for (const skills of [
        { review: entry, other: entry },
        { other: entry, review: entry },
      ]) {
        const observed = yield* observe(graph([node("review")]), {
          lockfile: Effect.succeed({ lockfileVersion: LOCKFILE_VERSION, skills }),
        });
        expect(observed.packages).toEqual([
          ["agent_extensions/registry.agentxm.ai/@acme/skills/review", true],
        ]);
        expect(observed.leftovers).toEqual([]);
      }
    }),
  );

  it.effect("only unexplained inventory and targeted discovery need the ownership walk", () =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const recorder = yield* FileSystemRecorder;
      const folder = "agent_extensions/registry.agentxm.ai/@acme/skills";
      const owner = handle("@acme");
      const skill = (name: string) => {
        write(
          `${folder}/${name}/skill.json`,
          JSON.stringify({ owner, type: "skill", name, version: "1.0.0", description: "Fixture" }),
        );
        write(
          `${folder}/${name}/src/SKILL.md`,
          `---\nname: ${name}\ndescription: Fixture\n---\n# Fixture\n`,
        );
      };
      write(
        "axm.json",
        JSON.stringify({ owner, skills: { review: "agentxm:@acme/skills/review" } }),
      );
      write(
        "axm.lock",
        emitLockfileToml(
          storedLockfileFixture({
            lockfileVersion: LOCKFILE_VERSION,
            skills: {
              review: makeRegistrySkillLockEntry({ owner, name: "review" }),
              stale: makeRegistrySkillLockEntry({ owner, name: "stale" }),
            },
          }),
        ),
      );
      skill("review");
      const state = WorkspaceStateTest({
        scope: "project",
        projectRoot: makeAbsolutePath(path, root),
      }).pipe(
        Layer.provide(WorkspaceFileWriteLocksLive),
        Layer.provide(
          ConfigProvider.layer(
            ConfigProvider.fromEnv({ env: { AXM_USER_HOME: path.join(root, "home") } }),
          ),
        ),
      );
      const review = path.join(root, folder, "review");
      const list = workspaceQuery(
        Effect.flatMap(WorkspaceRecords, (records) => records.getInventory({})),
      ).pipe(
        Effect.map(({ items }) =>
          items.map(({ name, classification }) => [name, classification.lifecycle]),
        ),
      );
      yield* Effect.gen(function* () {
        recorder.reset();
        expect(yield* list).toEqual([["review", "configured"]]);
        expect(recorder.contentReads(path.join(review, "skill.json"))).toBe(1);
        expect(
          recorder
            .calls({ method: "readLink" })
            .filter((call) => call.path.startsWith(path.join(root, "agent_extensions"))),
        ).toHaveLength(0);
        skill("stale");
        skill("extra");
        recorder.reset();
        expect(yield* list).toEqual([
          ["extra", "unmanaged"],
          ["review", "configured"],
          ["stale", "leftover"],
        ]);
        expect(recorder.calls({ method: "readLink", path: review })).toHaveLength(1);
        recorder.reset();
        const discovered = yield* workspaceQuery(
          Effect.flatMap(WorkspaceRecords, (records) => records.installation("skill", "extra")),
        );
        expect(discovered?.installed).toBe(true);
        expect(recorder.contentReads(path.join(review, "skill.json"))).toBe(0);
        expect(recorder.calls({ method: "readLink", path: review })).toHaveLength(1);
        write("axm.lock", "[");
        recorder.reset();
        expect((yield* Effect.flip(list))._tag).toBe("LockfileParseError");
        expect(recorder.calls({ path: review })).toEqual([]);
      }).pipe(Effect.provide(state));
    }).pipe(Effect.provide(layerRecordingFileSystem(NativePlatformTest))),
  );
});
