import { FileSystemRecorder, layerRecordingFileSystem } from "@agentxm/test-support";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Context from "effect/Context";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import { NativeEntryRemovalLive } from "../../locations/live.js";
import { NativePlatformTest } from "../../locations/testing.js";
import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import * as nodeFs from "node:fs";
import * as nodeOs from "node:os";
import * as nodePath from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { WorkspaceFileWriteLocksLive } from "../../settlement/live.js";
import * as Option from "effect/Option";
import { LOCKFILE_VERSION, type SkillLockEntry } from "../desired/lockfile/schema.js";
import { emitLockfileToml } from "../desired/lockfile/toml.js";
import type { GitHostedSkillRef } from "@agentxm/extension-model/unstable/extensions/refs/skill";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { exactVersion, extensionName, handle, storedLockfileFixture } from "../testing.js";
import {
  acceptedCanonicalObservation,
  acceptedLockedResolutionRef,
  acceptedResolutionRef,
  acceptedCanonicalOwnership,
  prepareAcceptedCanonicalTransition,
  usableAcceptedCanonicalRef,
} from "./accepted-canonical-ref.js";
import { resolveWorkspaceExtensionRef } from "./configured-entry-resolution/workspace-ref.js";
import { DesiredStateReader } from "./desired-state-reader.js";
import { prepareWorkspaceRead, verifyWorkspaceRead } from "./workspace-operations.js";
import { AcceptedResolutionWriter } from "./accepted-resolution-writer.js";
import { DesiredStateWriter } from "./desired-state-writer.js";
import { McpSourceKey } from "./mcp-source-identity.js";
import { WorkspaceLocation } from "./location.js";
import { UNCONSTRAINED_DESIRED_NODE, type DesiredExtensionNode } from "./desired-state-graph.js";
import { computeMaterializedTreeIntegrity } from "./materialized-tree.js";
import { TEST_TREE_INTEGRITY, makeRegistryMcpServerLockEntry } from "./test-stubs.js";
import { WorkspaceLayerTest, WorkspaceStateTest } from "../testing.js";

describe("accepted canonical source transitions", () => {
  it.effect("removes only the superseded accepted package", () =>
    Effect.gen(function* () {
      const root = nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "axm-source-transition-"));
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => nodeFs.rmSync(root, { recursive: true, force: true })),
      );

      const previousPath = nodePath.join(
        root,
        "agent_extensions",
        "registry.agentxm.ai",
        "@acme",
        "skills",
        "review",
      );
      const unrelatedPath = nodePath.join(
        root,
        "agent_extensions",
        "github",
        "other",
        "extensions",
        "skills",
        "review",
      );
      nodeFs.mkdirSync(previousPath, { recursive: true });
      nodeFs.mkdirSync(unrelatedPath, { recursive: true });

      const accepted = {
        source: {
          type: "registry",
          url: decodeRegistryEndpointSync("https://registry.agentxm.ai"),
        },
        identity: { owner: handle("@acme"), name: extensionName("review") },
        resolved: {
          version: exactVersion("1.0.0"),
          integrity:
            "sha512-W6hmaNcCrEx5sOAbpgd9XOw+u68VBl+mKXJFoIxt5kihKN1+FVD/jdm1bqL40gSWuROKd0lEc0d45/aL2aNWqg==",
          publisherBindingId: "hbnd_review",
        },
        treeIntegrity: yield* computeMaterializedTreeIntegrity(previousPath),
      } satisfies SkillLockEntry;
      nodeFs.writeFileSync(nodePath.join(root, "axm.json"), "{}\n");
      nodeFs.writeFileSync(
        nodePath.join(root, "axm.lock"),
        emitLockfileToml(
          storedLockfileFixture({
            lockfileVersion: LOCKFILE_VERSION,
            skills: { review: accepted },
          }),
        ),
      );
      const sourcePath = "skills/review";
      const sourceRoot = nodePath.join(root, "checkout", sourcePath);
      const ref = {
        type: "skill",
        refType: "git-hosted",
        source: {
          type: "git",
          url: new URL("https://github.com/acme/extensions.git"),
          ref: Option.some("main"),
          subPath: Option.some(sourcePath),
        },
        name: extensionName("review"),
        sourcePath,
        portable: true,
        location: pathToFileURL(sourceRoot).href,
        gitTreeSha: "tree-2",
        gitCommitSha: "commit-2",
        skill: {
          name: extensionName("review"),
          description: Option.none(),
          metadata: Option.none(),
        },
      } satisfies GitHostedSkillRef;

      const cleanup = yield* prepareAcceptedCanonicalTransition({
        type: "skill",
        name: "review",
        ref,
      }).pipe(
        Effect.provide(
          WorkspaceStateTest({
            scope: "project",
            projectRoot: decodeAbsolutePathSync(root),
          }),
        ),
      );
      expect(nodeFs.existsSync(previousPath)).toBe(true);

      yield* cleanup;

      expect(nodeFs.existsSync(previousPath)).toBe(false);
      expect(nodeFs.existsSync(unrelatedPath)).toBe(true);
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.provideMerge(WorkspaceFileWriteLocksLive, NativePlatformTest)),
    ),
  );
});

/** A project owned by `@acme` holding one authored extension of `type`, and its services. */
const authoredProject = (type: "skill" | "rule", name: string) =>
  Effect.gen(function* () {
    const root = nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "axm-accepted-authored-"));
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => nodeFs.rmSync(root, { recursive: true, force: true })),
    );
    nodeFs.writeFileSync(nodePath.join(root, "axm.json"), '{ "owner": "@acme" }\n');
    const packageDir = nodePath.join(root, `${type}s`, name);
    nodeFs.mkdirSync(nodePath.join(packageDir, "src"), { recursive: true });
    nodeFs.writeFileSync(
      nodePath.join(packageDir, "src", type === "skill" ? "SKILL.md" : "index.md"),
      "# Authored\n",
    );
    const manifestPath = nodePath.join(packageDir, `${type}.json`);
    nodeFs.writeFileSync(
      manifestPath,
      `${JSON.stringify({ owner: "@acme", type, name, version: "1.0.0" })}\n`,
    );
    const desired: DesiredExtensionNode = {
      type,
      name,
      identity: { authority: "workspace", fqn: `@acme/${type}/${name}` },
      source: "workspace",
      enabled: true,
      constraint: UNCONSTRAINED_DESIRED_NODE,
      origins: [{ type: "settings", source: "workspace", enabled: true }],
    };
    const state = WorkspaceStateTest({
      scope: "project",
      projectRoot: decodeAbsolutePathSync(root),
    });
    return { manifestPath, args: { type, name, desired }, state };
  });

const nodePlatform = Layer.mergeAll(WorkspaceFileWriteLocksLive, NativeEntryRemovalLive).pipe(
  Layer.provideMerge(NodeServices.layer),
);

describe("usable accepted canonical of an authored extension", () => {
  it.effect("resolves the ref the extension resolves to on its own", () =>
    Effect.gen(function* () {
      const { args, state } = yield* authoredProject("skill", "review");

      const value = yield* Effect.provide(usableAcceptedCanonicalRef(args), state);

      const standalone = yield* Effect.gen(function* () {
        const location = yield* WorkspaceLocation;
        return yield* resolveWorkspaceExtensionRef({
          settingsName: "review",
          source: "workspace",
          expectedType: "skill",
          layout: yield* Ref.get(location.layout),
          scope: location.scope,
        });
      }).pipe(Effect.provide(state));
      expect(value).toEqual(Option.some(standalone));
    }).pipe(Effect.scoped, Effect.provide(nodePlatform)),
  );

  it.effect("resolves nothing when the manifest names another owner", () =>
    Effect.gen(function* () {
      const { manifestPath, args, state } = yield* authoredProject("rule", "policy");
      nodeFs.writeFileSync(
        manifestPath,
        JSON.stringify({ owner: "@other", type: "rule", name: "policy", version: "1.0.0" }),
      );

      const observed = yield* Effect.provide(acceptedCanonicalObservation(args), state);
      expect(Option.map(observed, (canonical) => canonical.observation.status)).toEqual(
        Option.some("wrong-origin"),
      );
      expect(yield* Effect.provide(usableAcceptedCanonicalRef(args), state)).toEqual(Option.none());
    }).pipe(Effect.scoped, Effect.provide(nodePlatform)),
  );
});

/**
 * One project declaring a Registry MCP connection and a Registry Skill, each
 * with its accepted row. The user settings are absent.
 */
const acceptedRowsProject = (options: { readonly sharedSkillRow?: boolean } = {}) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const temp = yield* fs.realPath(yield* fs.makeTempDirectoryScoped({ prefix: "axm-rows-" }));
    const root = path.join(temp, "project");
    const home = path.join(temp, "home");
    yield* fs.makeDirectory(root, { recursive: true });
    yield* fs.makeDirectory(home, { recursive: true });
    yield* fs.writeFileString(
      path.join(root, "axm.json"),
      `${JSON.stringify({
        owner: "@acme",
        agents: [],
        defaultRegistry: "test",
        sources: [{ name: "test", type: "registry", location: "https://registry.agentxm.ai/" }],
      })}\n`,
    );
    yield* fs.writeFileString(
      path.join(root, "axm.lock"),
      emitLockfileToml(storedLockfileFixture({ lockfileVersion: LOCKFILE_VERSION, skills: {} })),
    );
    const services = yield* Layer.build(
      WorkspaceLayerTest({ scope: "project", projectRoot: decodeAbsolutePathSync(root) }),
    ).pipe(
      Effect.provide(
        ConfigProvider.layer(ConfigProvider.fromEnv({ env: { AXM_USER_HOME: home } })),
      ),
    );
    const writer = Context.get(services, DesiredStateWriter);
    const mcpEntry = makeRegistryMcpServerLockEntry({ owner: handle("@acme"), name: "docs" });
    yield* writer.declare("mcp-server", {
      name: "docs",
      resolutionKey: McpSourceKey.fromLockEntry(mcpEntry),
      lockEntry: mcpEntry,
      versionRange: Option.none(),
    });
    const skillEntry = {
      source: { type: "registry", url: decodeRegistryEndpointSync("https://registry.agentxm.ai") },
      identity: { owner: handle("@acme"), name: extensionName("review") },
      resolved: {
        version: exactVersion("1.0.0"),
        integrity: `sha512-${"A".repeat(86)}==`,
        publisherBindingId: "hbnd_review",
      },
      treeIntegrity: TEST_TREE_INTEGRITY,
    } satisfies SkillLockEntry;
    yield* writer.declare("skill", {
      name: "review",
      lockEntry: skillEntry,
      versionRange: Option.none(),
    });
    // The second Skill row binds the same accepted package under another name.
    if (options.sharedSkillRow === true)
      yield* writer.declare("skill", {
        name: "review-copy",
        lockEntry: skillEntry,
        versionRange: Option.none(),
      });
    return { services, mcpEntry, skillEntry };
  });

type AcceptedRowsProject = Effect.Success<ReturnType<typeof acceptedRowsProject>>;

/** The desired node the project's own graph holds for `type` and `name`. */
const desiredNode = (
  project: AcceptedRowsProject,
  type: DesiredExtensionNode["type"],
  name: string,
) =>
  Effect.gen(function* () {
    const graph = yield* DesiredStateReader.graph;
    const node = graph.nodes.find(
      (candidate) => candidate.type === type && candidate.name === name,
    );
    if (node === undefined) return yield* Effect.die(`${type} ${name} is not desired`);
    return node;
  }).pipe(Effect.provideContext(project.services));

describe("accepted row lookups", () => {
  it.effect(
    "shares an immutable selected row only within its phase and rechecks reachability",
    () =>
      Effect.gen(function* () {
        const project = yield* acceptedRowsProject();
        const target = { type: "skill", name: "review" } as const;
        const detached = { type: "skill", name: "detached" } as const;
        yield* Effect.gen(function* () {
          const writer = yield* AcceptedResolutionWriter;
          yield* writer.setAccepted("skill", detached.name, {
            ...project.skillEntry,
            identity: { ...project.skillEntry.identity, name: extensionName(detached.name) },
          });
          const read = Effect.gen(function* () {
            const locked = Option.getOrUndefined(yield* acceptedLockedResolutionRef(target));
            if (locked?.refType !== "registry") return expect.unreachable("Missing Registry Skill");
            const desired = Option.getOrUndefined(yield* acceptedResolutionRef(target));
            expect(desired).toBe(locked);
            expect(desired).toMatchObject({ version: "1.0.0" });
            expect(Object.isFrozen(locked.source.location)).toBe(true);
            expect(Object.isFrozen(locked)).toBe(true);
            expect(Option.isSome(yield* acceptedLockedResolutionRef(detached))).toBe(true);
            expect(yield* acceptedResolutionRef(detached)).toEqual(Option.none());
          });
          yield* prepareWorkspaceRead(read, "documents");
          yield* writer.setAccepted("skill", target.name, {
            ...project.skillEntry,
            resolved: { ...project.skillEntry.resolved, version: exactVersion("2.0.0") },
          });
          const current = yield* verifyWorkspaceRead(acceptedResolutionRef(target));
          expect(Option.getOrUndefined(current)).toMatchObject({ version: "2.0.0" });
        }).pipe(Effect.provideContext(project.services));
      }).pipe(Effect.scoped, Effect.provide(nodePlatform)),
  );

  it.effect("restores distinct local MCP names that share one accepted source row", () =>
    Effect.gen(function* () {
      const project = yield* acceptedRowsProject();
      yield* Context.get(project.services, DesiredStateWriter).declare("mcp-server", {
        name: "reference",
        resolutionKey: McpSourceKey.fromLockEntry(project.mcpEntry),
        lockEntry: project.mcpEntry,
        versionRange: Option.none(),
      });
      const read = (name: string) => acceptedResolutionRef({ type: "mcp-server", name });
      const [first, second] = yield* prepareWorkspaceRead(
        Effect.all([read("docs"), read("reference")]),
        "observations",
      ).pipe(Effect.provideContext(project.services));
      expect(Option.getOrUndefined(first)).toMatchObject({
        name: "docs",
        server: { name: "docs" },
      });
      expect(Option.getOrUndefined(second)).toMatchObject({
        name: "docs",
        server: { name: "reference" },
      });
    }).pipe(Effect.scoped, Effect.provide(nodePlatform)),
  );

  it.effect(
    "reads package ownership without opening its contents and preserves a newly shared binding",
    () =>
      Effect.gen(function* () {
        const project = yield* acceptedRowsProject();
        const desired = yield* desiredNode(project, "skill", "review");
        const args = { type: "skill", name: "review", desired } as const;
        const binding = acceptedCanonicalOwnership(args).pipe(
          Effect.provideContext(project.services),
        );
        const first = Option.getOrUndefined(yield* binding);
        if (first?.path === undefined || first.accepted === undefined)
          return expect.unreachable("Missing selected Skill");
        const manifest = nodePath.join(first.path, "skill.json");
        nodeFs.mkdirSync(first.path, { recursive: true });
        nodeFs.writeFileSync(manifest, "{incomplete");
        const recorder = yield* FileSystemRecorder;
        recorder.reset();
        expect(Option.getOrUndefined(yield* binding)?.removablePath).toBe(first.path);
        expect(recorder.calls({ path: manifest })).toHaveLength(0);
        expect(recorder.calls({ path: first.path })).toHaveLength(0);
        const injected = Context.get(project.services, DesiredStateWriter);
        // Publish a second binding with the same accepted identity using the real workspace writer.
        yield* injected.declare("skill", {
          name: "second",
          lockEntry: project.skillEntry,
          versionRange: Option.none(),
        });
        const shared = Option.getOrUndefined(yield* binding);
        expect(shared?.path).toBe(first.path);
        expect(shared?.sharedPackage).toBe(true);
        expect(shared?.removablePath).toBeUndefined();
        expect(recorder.calls({ path: manifest })).toHaveLength(0);
        const condition = Option.getOrUndefined(
          yield* acceptedCanonicalObservation(args).pipe(Effect.provideContext(project.services)),
        );
        expect(condition?.observation.status).toBe("corrupt");
        expect(recorder.contentReads(manifest)).toBeGreaterThan(0);
      }).pipe(
        Effect.scoped,
        Effect.provide(
          Layer.mergeAll(WorkspaceFileWriteLocksLive, NativeEntryRemovalLive).pipe(
            Layer.provideMerge(layerRecordingFileSystem(NodeServices.layer)),
            Layer.provideMerge(NodeServices.layer),
          ),
        ),
      ),
  );

  it.effect("keeps a package another Skill row binds", () =>
    Effect.gen(function* () {
      const project = yield* acceptedRowsProject({ sharedSkillRow: true });
      const desired = yield* desiredNode(project, "skill", "review");
      const value = yield* acceptedCanonicalObservation({
        type: "skill",
        name: "review",
        desired,
      }).pipe(Effect.provideContext(project.services));
      expect(Option.map(value, (observed) => observed.sharedPackage)).toEqual(Option.some(true));
    }).pipe(Effect.scoped, Effect.provide(nodePlatform)),
  );

  it.effect("keys a proposed MCP connection's row by the current graph", () =>
    Effect.gen(function* () {
      const project = yield* acceptedRowsProject();
      const current = yield* desiredNode(project, "mcp-server", "docs");
      const proposed: DesiredExtensionNode =
        current.identity.authority === "registry"
          ? { ...current, identity: { ...current.identity, fqn: "@other/mcp-servers/docs" } }
          : current;
      const value = yield* acceptedCanonicalObservation({
        type: "mcp-server",
        name: "docs",
        desired: proposed,
      }).pipe(Effect.provideContext(project.services));
      expect(Option.map(value, (observed) => observed.accepted)).toEqual(
        Option.some(project.mcpEntry),
      );
    }).pipe(Effect.scoped, Effect.provide(nodePlatform)),
  );
});
