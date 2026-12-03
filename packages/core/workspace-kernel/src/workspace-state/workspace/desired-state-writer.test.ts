import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import type * as Scope from "effect/Scope";

import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import type { NativeEntryRemoval } from "../../locations/index.js";
import { NativeEntryRemovalLive } from "../../locations/live.js";
import type { WorkspaceFileWriteLocks } from "../../settlement/index.js";
import { WorkspaceFileWriteLocksLive } from "../../settlement/live.js";
import { LOCKFILE_VERSION, type RuleLockEntry } from "../desired/lockfile/schema.js";
import { emitLockfileToml } from "../desired/lockfile/toml.js";
import { exactVersion, extensionName, handle, storedLockfileFixture } from "../testing.js";
import { WorkspaceLayerTest } from "../testing.js";
import { DesiredStateWriter, type DesiredStateWriterService } from "./desired-state-writer.js";
import { McpSourceKey } from "./mcp-source-identity.js";
import { TEST_TREE_INTEGRITY, makeRegistryMcpServerLockEntry } from "./test-stubs.js";

const corp = { name: "corp", type: "registry", location: "https://registry.corp.test/" };

const ruleEntry = (name = "style") =>
  ({
    source: { type: "registry", url: decodeRegistryEndpointSync("https://registry.agentxm.ai") },
    identity: { owner: handle("@acme"), name: extensionName(name) },
    resolved: {
      version: exactVersion("1.0.0"),
      integrity: `sha512-${"A".repeat(86)}==`,
      publisherBindingId: `hbnd_${name}`,
    },
    treeIntegrity: TEST_TREE_INTEGRITY,
  }) satisfies RuleLockEntry;

const declareRule = (writer: DesiredStateWriterService, name = "style") =>
  writer.declare("rule", {
    name,
    lockEntry: ruleEntry(name),
    versionRange: Option.none(),
  });

const fixture = (documents: { readonly project: string }) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const temp = yield* fs.realPath(yield* fs.makeTempDirectoryScoped({ prefix: "axm-declare-" }));
    const root = path.join(temp, "project");
    const home = path.join(temp, "home");
    yield* fs.makeDirectory(root, { recursive: true });
    yield* fs.makeDirectory(path.join(home, ".axm", "workspace"), { recursive: true });
    const settings = path.join(root, "axm.json");
    const lock = path.join(root, "axm.lock");
    yield* fs.writeFileString(settings, documents.project);
    yield* fs.writeFileString(
      lock,
      emitLockfileToml(storedLockfileFixture({ lockfileVersion: LOCKFILE_VERSION, skills: {} })),
    );
    return { root, home, settings, lock };
  });

/** The project workspace's services. */
const workspace = (paths: { readonly root: string; readonly home: string }) =>
  Layer.build(
    WorkspaceLayerTest({ scope: "project", projectRoot: decodeAbsolutePathSync(paths.root) }),
  ).pipe(
    Effect.provide(
      ConfigProvider.layer(ConfigProvider.fromEnv({ env: { AXM_USER_HOME: paths.home } })),
    ),
  );

const scoped = <A, E>(
  effect: Effect.Effect<
    A,
    E,
    FileSystem.FileSystem | Path.Path | Scope.Scope | WorkspaceFileWriteLocks | NativeEntryRemoval
  >,
) =>
  effect.pipe(
    Effect.scoped,
    Effect.provide(
      Layer.mergeAll(WorkspaceFileWriteLocksLive, NativeEntryRemovalLive).pipe(
        Layer.provideMerge(NodeServices.layer),
      ),
    ),
  );

describe("DesiredStateWriter.declare settings inputs", () => {
  it.effect("preserves a foreign edit made between two declarations", () =>
    scoped(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const paths = yield* fixture({ project: '{\n  "agents": []\n}\n' });
        const writer = Context.get(yield* workspace(paths), DesiredStateWriter);
        yield* declareRule(writer, "style");
        const declared: unknown = JSON.parse(yield* fs.readFileString(paths.settings));
        yield* fs.writeFileString(
          paths.settings,
          `${JSON.stringify({ ...Object(declared), agents: ["claude-code"] }, undefined, "\t")}\n`,
        );
        yield* declareRule(writer, "lint");
        expect(JSON.parse(yield* fs.readFileString(paths.settings))).toEqual({
          agents: ["claude-code"],
          rules: { style: "agentxm:@acme/rules/style", lint: "agentxm:@acme/rules/lint" },
        });
      }),
    ),
  );

  it.effect("fails corrupt project settings without writing", () =>
    scoped(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const paths = yield* fixture({ project: '{\n  "agents": []\n}\n' });
        const writer = Context.get(yield* workspace(paths), DesiredStateWriter);
        yield* fs.writeFileString(paths.settings, "{");
        const failure = yield* declareRule(writer).pipe(Effect.flip);
        expect(failure).toMatchObject({ _tag: "SettingsParseError", path: paths.settings });
        expect(yield* fs.readFileString(paths.settings)).toBe("{");
      }),
    ),
  );
});

describe("DesiredStateWriter.undeclare MCP", () => {
  const project = `${JSON.stringify({ agents: [], sources: [corp] }, undefined, 2)}\n`;
  const corpDocs = makeRegistryMcpServerLockEntry({
    owner: handle("@acme"),
    name: "docs",
    endpoint: decodeRegistryEndpointSync(corp.location),
  });
  const declareCorpDocs = (writer: DesiredStateWriterService, name: string) =>
    writer.declare("mcp-server", {
      name,
      resolutionKey: McpSourceKey.fromLockEntry(corpDocs),
      lockEntry: corpDocs,
      versionRange: Option.none(),
    });

  it.effect("keeps an accepted row another local name still resolves to", () =>
    scoped(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const paths = yield* fixture({ project });
        const empty = yield* fs.readFileString(paths.lock);
        const writer = Context.get(yield* workspace(paths), DesiredStateWriter);
        yield* declareCorpDocs(writer, "docs");
        yield* declareCorpDocs(writer, "docs-mirror");
        const accepted = yield* fs.readFileString(paths.lock);
        yield* writer.undeclare("mcp-server", "docs");
        expect(yield* fs.readFileString(paths.lock)).toBe(accepted);
        yield* writer.undeclare("mcp-server", "docs-mirror");
        expect(yield* fs.readFileString(paths.lock)).toBe(empty);
        expect(JSON.parse(yield* fs.readFileString(paths.settings))).toMatchObject({
          mcpServers: {},
        });
      }),
    ),
  );
});
