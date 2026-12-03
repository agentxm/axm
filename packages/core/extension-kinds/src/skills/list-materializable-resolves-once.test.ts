/**
 * The skills manager composes refs resolved from disk with refs restored from
 * accepted canonical state. Reusing the disk pass's ref yields exactly what a
 * standalone resolution would, and never crosses a differing desired source.
 */

import * as nodeFs from "node:fs";
import * as nodeOs from "node:os";
import * as nodePath from "node:path";
import { describe, expect, it } from "@effect/vitest";
import { afterEach, beforeEach } from "vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Ref from "effect/Ref";
import * as Schema from "effect/Schema";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import { RegistryTransportTest } from "@agentxm/registry-client/testing";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { SkillManager } from "@agentxm/workspace-kernel/materialization";
import { WorkspaceFileWriteLocksLive } from "@agentxm/workspace-kernel/settlement/live";
import {
  CodingAgentRepositoryLive,
  NativeWriteAuthorityLive,
} from "@agentxm/workspace-kernel/projection/live";
import { SourceHostProviders } from "@agentxm/workspace-kernel/sources";
import { WorkspaceCatalogLive } from "@agentxm/workspace-kernel/sources/live";
import {
  SettingsSchema,
  UNCONSTRAINED_DESIRED_NODE,
  WorkspaceLocation,
  resolveWorkspaceExtensionRef,
  type DesiredExtensionNode,
} from "@agentxm/workspace-kernel/workspace-state";
import {
  MockWorkspaceTransactionScope,
  WorkspaceReadTest,
  configuredRow,
} from "@agentxm/workspace-kernel/workspace-state/testing";
import { SkillManagerLive } from "./manager.js";

const OWNER = "@acme";

let baseDir: string;

beforeEach(() => {
  baseDir = nodeFs.realpathSync(
    nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "axm-skills-materializable-")),
  );
});

afterEach(() => {
  nodeFs.rmSync(baseDir, { recursive: true, force: true });
});

/** An authored skill package under the project's authored root. */
const writeAuthoredSkill = (name: string, options: { readonly payload?: boolean } = {}) => {
  const root = nodePath.join(baseDir, "skills", name);
  nodeFs.mkdirSync(nodePath.join(root, "src"), { recursive: true });
  nodeFs.writeFileSync(
    nodePath.join(root, "skill.json"),
    JSON.stringify({ owner: OWNER, type: "skill", name, version: "1.0.0" }),
  );
  if (options.payload !== false)
    nodeFs.writeFileSync(
      nodePath.join(root, "src", "SKILL.md"),
      `---\nname: ${name}\ndescription: ${name} skill\n---\n\nUse ${name}.\n`,
    );
  return root;
};

const authoredNode = (name: string, source = "workspace"): DesiredExtensionNode => ({
  type: "skill",
  name,
  identity: { authority: "workspace", fqn: `${OWNER}/skills/${name}` },
  source,
  enabled: true,
  origins: [{ type: "settings", source: "workspace", enabled: true }],
  constraint: UNCONSTRAINED_DESIRED_NODE,
});

const bundledNode = (name: string): DesiredExtensionNode => ({
  type: "skill",
  name,
  identity: { authority: "bundled", fqn: `@agentxm/skills/${name}` },
  source: "workspace",
  enabled: true,
  origins: [{ type: "settings", source: "workspace", enabled: true }],
  constraint: UNCONSTRAINED_DESIRED_NODE,
});

const decodeSettings = Schema.decodeUnknownSync(SettingsSchema);

/** The manager over explicit settings, rows, and desired nodes for `baseDir`. */
const managerLayer = (args: {
  readonly skills: Readonly<Record<string, unknown>>;
  readonly nodes: ReadonlyArray<DesiredExtensionNode>;
}) => {
  const axmDir = nodePath.join(baseDir, ".axm");
  const settings = decodeSettings({ owner: OWNER, agents: [], skills: args.skills });
  const rows = Object.keys(args.skills).map((name) =>
    configuredRow({ type: "skill", name, source: "workspace" }),
  );
  return SkillManagerLive.pipe(
    Layer.provideMerge(WorkspaceCatalogLive),
    Layer.provideMerge(CodingAgentRepositoryLive),
    Layer.provideMerge(NativeWriteAuthorityLive),
    Layer.provideMerge(
      WorkspaceReadTest({
        baseDir,
        runtimeDir: axmDir,
        settings,
        graph: { packMembership: [], nodes: args.nodes, mcpSourceClosures: [], problems: [] },
        records: { rows: (type) => Effect.succeed(type === "skill" ? rows : []) },
      }),
    ),
    Layer.provideMerge(MockWorkspaceTransactionScope(axmDir)),
    Layer.provide(
      Layer.succeed(SourceHostProviders, {
        resolveNamedRegistry: () => Effect.die("not used"),
        find: () => Effect.die("not used"),
        fetch: () => Effect.die("not used"),
        acquireForTransition: () => Effect.die("not used"),
        cloneUrl: () => Option.none(),
        origin: () => "registry",
      }),
    ),
    Layer.provideMerge(WorkspaceFileWriteLocksLive),
    Layer.provideMerge(
      Layer.provideMerge(RegistryTransportTest(FetchHttpClient.layer), NativePlatformTest),
    ),
  );
};

/** One `listMaterializable` call. */
const listOnce = Effect.gen(function* () {
  const manager = yield* SkillManager;
  return yield* manager.listMaterializable();
});

describe("SkillManager.listMaterializable", () => {
  it.effect("returns the refs a standalone resolution of each skill produces", () => {
    writeAuthoredSkill("alpha");
    writeAuthoredSkill("beta");
    return Effect.gen(function* () {
      const location = yield* WorkspaceLocation;
      const layout = yield* Ref.get(location.layout);
      const standalone = yield* Effect.forEach(["alpha", "beta"], (settingsName) =>
        resolveWorkspaceExtensionRef({
          settingsName,
          source: "workspace",
          expectedType: "skill",
          layout,
          scope: location.scope,
        }),
      );
      expect(yield* listOnce).toEqual(standalone);
    }).pipe(
      Effect.provide(
        managerLayer({
          skills: { alpha: "workspace", beta: "workspace" },
          nodes: [authoredNode("alpha"), authoredNode("beta")],
        }),
      ),
    );
  });

  it.effect("leaves bundled skills to their own materialization", () => {
    writeAuthoredSkill("alpha");
    return Effect.gen(function* () {
      const refs = yield* listOnce;
      expect(refs.map((ref) => ref.skill.name)).toEqual(["alpha"]);
    }).pipe(
      Effect.provide(
        managerLayer({
          skills: { alpha: "workspace", axm: { source: "workspace", origin: "bundled" } },
          nodes: [authoredNode("alpha"), bundledNode("axm")],
        }),
      ),
    );
  });

  it.effect("resolves a desired source other than the configured one on its own", () => {
    writeAuthoredSkill("alpha");
    return Effect.gen(function* () {
      const manager = yield* SkillManager;
      const failure = yield* Effect.flip(manager.listMaterializable());
      expect(failure).toMatchObject({
        _tag: "WorkspaceSourceInvalid",
        source: "workspace:@acme/skills/alpha",
      });
    }).pipe(
      Effect.provide(
        managerLayer({
          skills: { alpha: "workspace" },
          nodes: [authoredNode("alpha", "workspace:@acme/skills/alpha")],
        }),
      ),
    );
  });
});
