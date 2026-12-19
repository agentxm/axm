/**
 * Installing a workspace-authored Rule records its package's content
 * hash. A caller may hand over a hash its listing computed for that exact
 * package root; a hash handed over for another root is never recorded.
 */

import * as nodeFs from "node:fs";
import * as nodeOs from "node:os";
import * as nodePath from "node:path";
import { describe, expect, it } from "@effect/vitest";
import { afterEach, beforeEach } from "vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import { RegistryTransportTest } from "@agentxm/registry-client/testing";
import { NativePlatformTest, workObservations } from "@agentxm/workspace-kernel/locations/testing";
import { RuleManager } from "@agentxm/workspace-kernel/materialization";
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
  computePackageContentHash,
} from "@agentxm/workspace-kernel/workspace-state";
import {
  AcceptedResolutionWriterTest,
  MockWorkspaceTransactionScope,
  WorkspaceReadTest,
  configuredRow,
} from "@agentxm/workspace-kernel/workspace-state/testing";
import type { SourceHash } from "@agentxm/extension-model/unstable/sources/source-hash";
import { RuleManagerLive } from "./manager.js";

const OWNER = "@acme";
const NAME = "review";

let baseDir: string;

beforeEach(() => {
  baseDir = nodeFs.realpathSync(
    nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "axm-rule-install-hash-")),
  );
});

afterEach(() => {
  nodeFs.rmSync(baseDir, { recursive: true, force: true });
});

const writeFiles = (root: string, files: Readonly<Record<string, string>>) => {
  for (const [relative, content] of Object.entries(files)) {
    const file = nodePath.join(root, relative);
    nodeFs.mkdirSync(nodePath.dirname(file), { recursive: true });
    nodeFs.writeFileSync(file, content);
  }
};

/** An authored Rule package under the project's authored root. */
const writeAuthoredPackage = () => {
  const root = nodePath.join(baseDir, "rules", NAME);
  const identity = { owner: OWNER, type: "rule", name: NAME, version: "1.0.0" };
  writeFiles(root, {
    "rule.json": JSON.stringify({ ...identity, description: "Review rule" }),
    "src/RULE.md": "Review every change.\n",
  });
  return root;
};

const decodeSettings = Schema.decodeUnknownSync(SettingsSchema);

/** The manager over one authored entry declared for `baseDir`. */
const managerLayer = () => {
  const axmDir = nodePath.join(baseDir, ".axm");
  const settings = decodeSettings({
    owner: OWNER,
    agents: ["claude-code"],
    rules: { [NAME]: "workspace" },
  });
  const rows = [configuredRow({ type: "rule", name: NAME, source: "workspace" })];
  return RuleManagerLive.pipe(
    Layer.provideMerge(WorkspaceCatalogLive),
    Layer.provideMerge(CodingAgentRepositoryLive),
    Layer.provideMerge(NativeWriteAuthorityLive),
    Layer.provideMerge(
      WorkspaceReadTest({
        baseDir,
        runtimeDir: axmDir,
        settings,
        graph: {
          packMembership: [],
          nodes: [
            {
              type: "rule",
              name: NAME,
              identity: { authority: "workspace", fqn: `${OWNER}/rules/${NAME}` },
              source: "workspace",
              enabled: true,
              origins: [{ type: "settings", source: "workspace", enabled: true }],
              constraint: UNCONSTRAINED_DESIRED_NODE,
            },
          ],
          mcpSourceClosures: [],
          problems: [],
        },
        records: { rows: (type) => Effect.succeed(type === "rule" ? rows : []) },
      }),
    ),
    Layer.provideMerge(AcceptedResolutionWriterTest()),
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

/**
 * The authored entry as the authoring closure lists it, with an install of
 * that listed ref: the source hash it recorded.
 */
const listedInstall = Effect.gen(function* () {
  const manager = yield* RuleManager;
  const [ref] = yield* manager.listMaterializable();
  if (ref?.refType !== "workspace") return yield* Effect.die("no workspace entry listed");
  const install = (preparedSourceHash?: { readonly root: string; readonly hash: SourceHash }) =>
    manager
      .materializeInstall({
        ref,
        ...(preparedSourceHash === undefined ? {} : { preparedSourceHash }),
      })
      .pipe(Effect.map((facts) => facts.sourceHash));
  return { listed: { root: ref.location, hash: ref.sourceHash }, install };
});

describe("RuleManager.materializeInstall of a workspace-authored package", () => {
  it.effect("computes the package hash only when the listed root differs", () => {
    const root = writeAuthoredPackage();
    const elsewhere = nodePath.join(baseDir, "elsewhere");
    writeFiles(elsewhere, { "other.txt": "other\n" });
    return Effect.gen(function* () {
      const { listed, install } = yield* listedInstall;
      const fresh = yield* computePackageContentHash(root);
      const foreign = yield* computePackageContentHash(elsewhere);
      const work = workObservations(false);
      expect(yield* install(listed).pipe(work.provide)).toEqual(Option.some(fresh));
      expect(work.facts.some((fact) => fact.kind === "axm.hash.package")).toBe(false);
      expect(yield* install({ root: elsewhere, hash: foreign }).pipe(work.provide)).toEqual(
        Option.some(fresh),
      );
      expect(work.facts.filter((fact) => fact.kind === "axm.hash.package")).toHaveLength(1);
      expect(work.facts.filter((fact) => fact.kind === "axm.hash.materialized-tree")).toHaveLength(
        2,
      );
    }).pipe(Effect.provide(managerLayer()));
  });
});
