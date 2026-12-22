/**
 * Withdrawing a skill's native projection, on removal or when an install
 * renames it, removes the owned link and keeps its canonical source.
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
  extensionName,
} from "@agentxm/workspace-kernel/workspace-state/testing";
import { SkillManagerLive } from "./manager.js";

const OWNER = "@acme";
const NAME = "review";

let baseDir: string;

beforeEach(() => {
  baseDir = nodeFs.realpathSync(
    nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "axm-skill-removal-")),
  );
});

afterEach(() => {
  nodeFs.rmSync(baseDir, { recursive: true, force: true });
});

/** The authored package whose `src` directory is the canonical skill source. */
const writeAuthoredSkill = () => {
  const root = nodePath.join(baseDir, "skills", NAME);
  nodeFs.mkdirSync(nodePath.join(root, "src"), { recursive: true });
  nodeFs.writeFileSync(
    nodePath.join(root, "skill.json"),
    JSON.stringify({ owner: OWNER, type: "skill", name: NAME, version: "1.0.0" }),
  );
  nodeFs.writeFileSync(
    nodePath.join(root, "src", "SKILL.md"),
    `---\nname: ${NAME}\ndescription: ${NAME} skill\n---\n\nUse ${NAME}.\n`,
  );
  return nodePath.join(root, "src");
};

const node: DesiredExtensionNode = {
  type: "skill",
  name: NAME,
  identity: { authority: "workspace", fqn: `${OWNER}/skills/${NAME}` },
  source: "workspace",
  enabled: true,
  origins: [{ type: "settings", source: "workspace", enabled: true }],
  constraint: UNCONSTRAINED_DESIRED_NODE,
};

const managerLayer = () => {
  const axmDir = nodePath.join(baseDir, ".axm");
  const settings = Schema.decodeUnknownSync(SettingsSchema)({
    owner: OWNER,
    agents: [],
    skills: { [NAME]: "workspace" },
  });
  const rows = [configuredRow({ type: "skill", name: NAME, source: "workspace" })];
  return SkillManagerLive.pipe(
    Layer.provideMerge(WorkspaceCatalogLive),
    Layer.provideMerge(CodingAgentRepositoryLive),
    Layer.provideMerge(NativeWriteAuthorityLive),
    Layer.provideMerge(
      WorkspaceReadTest({
        baseDir,
        runtimeDir: axmDir,
        settings,
        graph: { packMembership: [], nodes: [node], mcpSourceClosures: [], problems: [] },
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

const projection = () => nodePath.join(baseDir, ".agents", "skills", NAME);

/** One uninstall of the skill. */
const uninstall = Effect.gen(function* () {
  const manager = yield* SkillManager;
  return yield* manager.materializeUninstall({
    target: { type: "skill", name: extensionName(NAME) },
  });
});

describe("skill projection withdrawal", () => {
  it.effect("removes a linked projection and keeps its canonical source", () =>
    Effect.gen(function* () {
      const source = writeAuthoredSkill();
      nodeFs.mkdirSync(nodePath.dirname(projection()), { recursive: true });
      nodeFs.symlinkSync(source, projection());

      const facts = yield* uninstall;

      expect(nodeFs.existsSync(projection())).toBe(false);
      expect(nodeFs.existsSync(source)).toBe(true);
      expect(facts.observation.nativeLocations).toEqual([
        expect.objectContaining({
          address: { kind: "entry", path: projection() },
          mechanism: "symlink",
          ownership: "absent",
          state: "removed",
        }),
      ]);
    }).pipe(Effect.provide(managerLayer())),
  );
});

/** Give the authored skill a new native name while it keeps its extension identity. */
const renameAuthoredSkill = (source: string, nativeName: string) =>
  nodeFs.writeFileSync(
    nodePath.join(source, "SKILL.md"),
    `---\nname: ${nativeName}\ndescription: ${NAME} skill\n---\n\nUse ${NAME}.\n`,
  );

/** One install of the authored skill. */
const install = Effect.gen(function* () {
  const manager = yield* SkillManager;
  const location = yield* WorkspaceLocation;
  const ref = yield* resolveWorkspaceExtensionRef({
    settingsName: NAME,
    source: "workspace",
    expectedType: "skill",
    layout: yield* Ref.get(location.layout),
    scope: location.scope,
  });
  if (ref.type !== "skill") return yield* Effect.die("Expected a skill ref");
  return yield* manager.materializeInstall({ ref });
});

const renamed = () => nodePath.join(baseDir, ".agents", "skills", "reviewer");

describe("skill install retirement of a renamed projection", () => {
  it.effect("retires the previously named link and projects the renamed skill", () =>
    Effect.gen(function* () {
      const source = writeAuthoredSkill();
      nodeFs.mkdirSync(nodePath.dirname(projection()), { recursive: true });
      nodeFs.symlinkSync(source, projection());
      renameAuthoredSkill(source, "reviewer");

      const facts = yield* install;

      expect(nodeFs.existsSync(projection())).toBe(false);
      expect(nodeFs.existsSync(renamed())).toBe(true);
      expect(facts.observation.nativeLocations?.[0]).toMatchObject({
        address: { kind: "entry", path: projection() },
        mechanism: "symlink",
        ownership: "absent",
        state: "removed",
      });
    }).pipe(Effect.provide(managerLayer())),
  );
});
