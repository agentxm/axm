import * as nodeFs from "node:fs";
import {
  UNCONSTRAINED_DESIRED_NODE,
  type DesiredExtensionNode,
  type DesiredStateGraph,
} from "./desired-state-graph.js";
import * as nodeOs from "node:os";
import * as nodePath from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Path from "effect/Path";
import { afterEach, beforeEach } from "vitest";
import { makeAbsolutePath } from "@agentxm/extension-model/unstable/path-types";

import { handle } from "../testing.js";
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

layer(NodeServices.layer, { excludeTestServices: true })("install-root inventory", (it) => {
  let root: string;
  beforeEach(() => {
    root = nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "axm-install-root-"));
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
});
