import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import * as nodeFs from "node:fs";
import {
  UNCONSTRAINED_DESIRED_NODE,
  settleDesiredNodeConstraint,
  type DesiredExtensionNode,
} from "./desired-state-graph.js";
import { publishedCanonicalIsInstalled } from "./observed-installed.js";
import { desiredConstraintOf } from "./test-stubs.js";
import * as nodeOs from "node:os";
import * as nodePath from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { afterEach, beforeEach } from "vitest";
import { computeMaterializedTreeIntegrity, TreeIntegritySchema } from "./materialized-tree.js";
import { exactVersion, extensionName, handle } from "../testing.js";
import { makeAbsolutePath } from "@agentxm/extension-model/unstable/path-types";
import {
  canonicalPathForAcceptedExtension,
  judgeCanonicalBeforeContent,
  observeAcceptedResolution,
  observeCanonicalExtensionCapturing,
} from "./canonical-observation.js";
import type { DesiredNodeIdentity, DesiredSourceAuthority } from "./desired-identity.js";
import type { LockEntry } from "./lock-entry.js";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import { resolveProjectWorkspaceLayout, resolveUserWorkspaceLayout } from "./layout.js";
import { loadSubagentPackage, readExtensionManifest } from "@agentxm/extension-content";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";

const identityOf = (source: string): DesiredNodeIdentity =>
  source.startsWith("workspace:")
    ? { authority: "workspace", fqn: source.slice("workspace:".length) }
    : { authority: "git", locator: source };

const desiredSkill = (source = "github:acme/tools//skills/review@main"): DesiredExtensionNode => ({
  type: "skill",
  name: "review",
  identity: identityOf(source),
  source,
  enabled: true,
  constraint: UNCONSTRAINED_DESIRED_NODE,
  origins: [{ type: "settings", source, enabled: true }],
});
const placeholderTreeIntegrity = Schema.decodeUnknownSync(TreeIntegritySchema)(
  `sha256-tree-v2:${"0".repeat(64)}`,
);
const acceptedGit = (treeIntegrity = placeholderTreeIntegrity) => ({
  source: {
    type: "git" as const,
    url: new URL("https://github.com/acme/tools.git"),
    revision: "main",
    path: "skills/review",
  },
  identity: { owner: handle("@acme"), name: extensionName("review") },
  resolved: { commit: "commit-1", tree: "tree-1" },
  treeIntegrity,
});

const desiredPackMember = (
  sourceAuthority: DesiredSourceAuthority,
  range = "*",
): DesiredExtensionNode => {
  const origins = [
    {
      type: "pack",
      pack: { authority: "path", fqn: "@acme/packs/team" },
      manifestPath: "agent_extensions/_local/project/packs/team/pack.json",
      source: "@acme/skills/review",
      sourceAuthority,
      constraint: range,
      enabled: true,
    },
  ] as const;
  return {
    type: "skill",
    name: "review",
    enabled: true,
    source: `@acme/skills/review@${range}`,
    identity: {
      authority: "registry",
      fqn: "@acme/skills/review",
      registry: { sourceName: undefined, endpoint: undefined },
    },
    origins,
    constraint: settleDesiredNodeConstraint({ type: "skill", name: "review", origins }),
  };
};

const acceptedPath = (path: string, treeIntegrity = placeholderTreeIntegrity): LockEntry => ({
  source: { type: "path", path },
  identity: { owner: handle("@acme"), name: extensionName("review") },
  resolved: { tree: treeIntegrity },
  treeIntegrity,
});

const projectLayout = (root: string) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    return yield* resolveProjectWorkspaceLayout(makeAbsolutePath(path, root), {
      owner: handle("@acme"),
    });
  });

layer(NodeServices.layer, { excludeTestServices: true })("canonical observation", (it) => {
  let root: string;

  beforeEach(() => {
    root = nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "axm-canonical-observation-"));
  });
  afterEach(() => nodeFs.rmSync(root, { recursive: true, force: true }));

  it.effect(
    "an accepted publication location requires the current named manifest and content directory",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const layout = yield* projectLayout(root);
        const accepted = acceptedGit();
        const canonical = canonicalPathForAcceptedExtension(path, layout, desiredSkill(), accepted);
        if (canonical === undefined) return yield* Effect.die("Expected the accepted Git location");
        const content = path.join(canonical, "src");
        const manifest = path.join(canonical, "skill.json");
        const valid = (name: string) =>
          JSON.stringify({ owner: "@acme", type: "skill", name, version: "1.0.0" });
        const presence = publishedCanonicalIsInstalled(layout, "skill", "review", accepted);
        expect(yield* presence).toBe(false);
        yield* fs.makeDirectory(content, { recursive: true });
        yield* fs.writeFileString(manifest, valid("review"));
        expect(yield* presence).toBe(true);
        yield* fs.writeFileString(manifest + ".next", valid("renamed"));
        yield* fs.rename(manifest + ".next", manifest);
        expect(yield* presence).toBe(false);
        yield* fs.writeFileString(manifest, valid("review"));
        yield* fs.remove(content);
        expect(yield* presence).toBe(false);
      }),
  );

  for (const { sourceRoot, range } of [
    { sourceRoot: "vendor", range: "^2.0.0" },
    { sourceRoot: "../vendor", range: "^1.0.0" },
  ])
    it.effect(`judges an accepted local Pack member beneath ${sourceRoot} against ${range}`, () =>
      Effect.gen(function* () {
        const path = yield* Path.Path;
        const layout = yield* projectLayout(root);
        const acceptedRoot = sourceRoot.startsWith("../")
          ? nodePath.resolve(root, sourceRoot)
          : sourceRoot;
        const desired = desiredPackMember({ authority: "path", root: acceptedRoot }, range);
        const accepted = acceptedPath(`${acceptedRoot}/nested/review`);
        const canonical = canonicalPathForAcceptedExtension(path, layout, desired, accepted);
        if (canonical === undefined)
          return yield* Effect.die("Expected an acquired path for the accepted member");
        nodeFs.mkdirSync(nodePath.join(canonical, "src"), { recursive: true });
        nodeFs.writeFileSync(
          nodePath.join(canonical, "skill.json"),
          JSON.stringify({ owner: "@acme", type: "skill", name: "review", version: "1.4.0" }),
        );
        nodeFs.writeFileSync(nodePath.join(canonical, "src/SKILL.md"), "# Review\n");
        const treeIntegrity = yield* computeMaterializedTreeIntegrity(canonical);
        const observed = (yield* observeCanonicalExtensionCapturing({
          layout,
          desired,
          accepted: { ...accepted, treeIntegrity },
        })).observation;
        expect(observed.status).toBe(range === "^2.0.0" ? "constraint-mismatch" : "usable");
        expect(observed.path).toBe(canonical);
        if (observed.status === "constraint-mismatch")
          expect(observed.observedVersion).toBe("1.4.0");
        nodeFs.writeFileSync(
          nodePath.join(canonical, "skill.json"),
          JSON.stringify({ owner: "@acme", type: "skill", name: "review", version: "2.1.0" }),
        );
        expect(
          (yield* observeCanonicalExtensionCapturing({
            layout,
            desired,
            accepted: { ...accepted, treeIntegrity },
          })).observation.status,
        ).toBe("materialization-mismatch");
      }),
    );

  it.effect("requires exact Pack member identity and source-view containment", () =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const desired = desiredPackMember({ authority: "path", root: "vendor" });
      for (const accepted of [
        acceptedPath("other/review"),
        acceptedPath("vendor-other/review"),
        acceptedPath("vendor/../other/review"),
        {
          ...acceptedPath("vendor/review"),
          identity: { owner: handle("@other"), name: extensionName("review") },
        },
        {
          ...acceptedPath("vendor/review"),
          identity: { owner: handle("@acme"), name: extensionName("another") },
        },
        acceptedGit(),
      ])
        expect(observeAcceptedResolution(desired, accepted, path)).toEqual(
          Option.some({ type: "skill", name: "review", status: "wrong-origin" }),
        );
      expect(observeAcceptedResolution(desired, acceptedPath("vendor/review"), path)).toEqual(
        Option.none(),
      );
      expect(observeAcceptedResolution(desired, acceptedPath("vendor/review"))).toEqual(
        Option.some({ type: "skill", name: "review", status: "wrong-origin" }),
      );
    }),
  );

  it.effect("requires the exact inherited Git repository, revision, and view root", () =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const desired = desiredPackMember({
        authority: "git",
        url: new URL("https://github.com/acme/tools.git"),
        revision: "main",
        root: Option.some("skills"),
      });
      const accepted = acceptedGit();
      expect(observeAcceptedResolution(desired, accepted, path)).toEqual(Option.none());
      for (const source of [
        { ...accepted.source, revision: "other" },
        { ...accepted.source, url: new URL("https://github.com/other/tools.git") },
        { ...accepted.source, path: "skills-other/review" },
        { ...accepted.source, path: "other/review" },
      ])
        expect(observeAcceptedResolution(desired, { ...accepted, source }, path)).toEqual(
          Option.some({ type: "skill", name: "review", status: "wrong-origin" }),
        );
    }),
  );

  it.effect("binds an authored Pack's acquired member to its configured Registry", () =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const endpoint = decodeRegistryEndpointSync("https://registry.example.com");
      const desired: DesiredExtensionNode = {
        ...desiredPackMember({ authority: "workspace", fqn: "@acme/packs/team" }),
        identity: {
          authority: "registry",
          fqn: "@acme/skills/review",
          registry: { sourceName: "test", endpoint },
        },
      };
      const accepted: LockEntry = {
        source: { type: "registry", url: endpoint },
        identity: { owner: handle("@acme"), name: extensionName("review") },
        resolved: {
          version: exactVersion("1.0.0"),
          integrity: "sha512-registry-member",
          publisherBindingId: "test-publisher",
        },
        treeIntegrity: placeholderTreeIntegrity,
      };
      expect(observeAcceptedResolution(desired, accepted, path)).toEqual(Option.none());
      for (const foreign of [
        {
          ...accepted,
          source: {
            type: "registry" as const,
            url: decodeRegistryEndpointSync("https://other.example.com"),
          },
        },
        { ...accepted, identity: { owner: handle("@other"), name: extensionName("review") } },
        { ...accepted, identity: { owner: handle("@acme"), name: extensionName("other") } },
        acceptedPath("vendor/review"),
      ]) {
        expect(observeAcceptedResolution(desired, foreign, path)).toEqual(
          Option.some({ type: "skill", name: "review", status: "wrong-origin" }),
        );
      }
      expect(
        observeAcceptedResolution(
          {
            ...desired,
            identity: {
              authority: "registry",
              fqn: "@acme/skills/review",
              registry: { sourceName: "test", endpoint: undefined },
            },
          },
          accepted,
          path,
        ),
      ).toEqual(Option.some({ type: "skill", name: "review", status: "wrong-origin" }));
    }),
  );

  it.effect("does not invent a version for constrained portable Skill content", () =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const layout = yield* projectLayout(root);
      const desired = { ...desiredSkill(), constraint: desiredConstraintOf("*") };
      const accepted = { ...acceptedGit(), identity: { name: extensionName("review") } };
      const canonical = canonicalPathForAcceptedExtension(path, layout, desired, accepted);
      if (canonical === undefined) return yield* Effect.die("Expected a portable canonical path");
      nodeFs.mkdirSync(canonical, { recursive: true });
      nodeFs.writeFileSync(
        nodePath.join(canonical, "SKILL.md"),
        "---\nname: review\ndescription: Review carefully\n---\n# Review\n",
      );
      const treeIntegrity = yield* computeMaterializedTreeIntegrity(canonical);
      expect(
        (yield* observeCanonicalExtensionCapturing({
          layout,
          desired,
          accepted: { ...accepted, treeIntegrity },
        })).observation.status,
      ).toBe("constraint-mismatch");
    }),
  );

  it.effect("judges the retained content of a disabled node with an accepted resolution", () =>
    Effect.gen(function* () {
      const layout = yield* projectLayout(root);
      const observed = (yield* observeCanonicalExtensionCapturing({
        layout,
        desired: { ...desiredSkill(), enabled: false },
        accepted: acceptedGit(),
      })).observation;
      expect(observed.status).toBe("missing");
    }),
  );

  it.effect("detects accepted source identity mismatch", () =>
    Effect.gen(function* () {
      const layout = yield* projectLayout(root);
      const observed = (yield* observeCanonicalExtensionCapturing({
        layout,
        desired: desiredSkill("github:other/tools//skills/review@main"),
        accepted: acceptedGit(),
      })).observation;
      expect(observed.status).toBe("wrong-origin");
    }),
  );

  it.effect("judges native-only subagents by declared package references", () =>
    Effect.gen(function* () {
      const layout = yield* projectLayout(root);
      const source = "workspace:@acme/subagents/review";
      const desired: DesiredExtensionNode = {
        type: "subagent",
        name: "review",
        identity: identityOf(source),
        source,
        enabled: false,
        constraint: UNCONSTRAINED_DESIRED_NODE,
        origins: [{ type: "settings", source, enabled: false }],
      };
      const canonical = nodePath.join(root, "subagents", "review");
      nodeFs.mkdirSync(nodePath.join(canonical, "native"), { recursive: true });
      nodeFs.writeFileSync(
        nodePath.join(canonical, "subagent.json"),
        JSON.stringify({
          owner: "@acme",
          type: "subagent",
          name: "review",
          version: "1.0.0",
          implementations: { codex: { kind: "native", source: "native/reviewer.toml" } },
        }),
      );
      const observe = () =>
        observeCanonicalExtensionCapturing({ layout, desired, accepted: undefined }).pipe(
          Effect.map(({ observation }) => observation),
        );
      expect((yield* observe()).status).toBe("incomplete");
      nodeFs.writeFileSync(
        nodePath.join(canonical, "native/reviewer.toml"),
        'name = "investigator"\ndescription = "Review"\ndeveloper_instructions = "Inspect evidence"\n',
      );
      expect((yield* observe()).status).toBe("usable");
      nodeFs.rmSync(nodePath.join(canonical, "native/reviewer.toml"));
      expect((yield* observe()).status).toBe("incomplete");
    }),
  );

  const authoredSkill = { owner: "@acme", type: "skill", name: "review", version: "1.0.0" };
  const authoredHook = {
    owner: "@acme",
    type: "hook",
    name: "audit",
    version: "1.0.0",
    bindings: { audit: { event: "native", effects: [], coverage: "matched", onFailure: "host" } },
    implementations: [
      {
        id: "claude",
        protocol: "claude-code",
        bindings: [
          {
            id: "audit",
            event: "Stop",
            handler: { type: "command", runtime: "bash", entrypoint: "src/hook.sh" },
          },
        ],
      },
    ],
  };
  for (const scenario of [
    {
      label: "usable",
      type: "skill",
      name: "review",
      manifest: `${JSON.stringify(authoredSkill, null, 2)}\n`,
      payload: true,
      status: "usable",
    },
    {
      label: "strict schema failure",
      type: "hook",
      name: "audit",
      manifest: JSON.stringify({ ...authoredHook, fallback: "auto" }),
      payload: true,
      status: "corrupt",
    },
    {
      label: "missing payload",
      type: "skill",
      name: "review",
      manifest: JSON.stringify(authoredSkill),
      payload: false,
      status: "incomplete",
    },
  ] as const) {
    it.effect(`hands back the manifest text it judged: ${scenario.label}`, () =>
      Effect.gen(function* () {
        const layout = yield* projectLayout(root);
        const source = `workspace:@acme/${scenario.type}s/${scenario.name}`;
        const desired: DesiredExtensionNode = {
          type: scenario.type,
          name: scenario.name,
          identity: identityOf(source),
          source,
          enabled: true,
          constraint: UNCONSTRAINED_DESIRED_NODE,
          origins: [{ type: "settings", source, enabled: true }],
        };
        const canonical = nodePath.join(root, `${scenario.type}s`, scenario.name);
        const manifestPath = nodePath.join(canonical, `${scenario.type}.json`);
        nodeFs.mkdirSync(canonical, { recursive: true });
        if (scenario.payload) {
          nodeFs.mkdirSync(nodePath.join(canonical, "src"));
          nodeFs.writeFileSync(nodePath.join(canonical, "src", "SKILL.md"), "# Authored\n");
        }
        nodeFs.writeFileSync(manifestPath, scenario.manifest);

        const args = { layout, desired, accepted: undefined };
        const capture = yield* observeCanonicalExtensionCapturing(args);
        expect(capture.observation.status).toBe(scenario.status);
        // The decode is the one the type's own manifest reader produces, and
        // only a successful one is handed back.
        const own = yield* readExtensionManifest(canonical, scenario.type).pipe(Effect.result);
        expect(Option.map(capture.manifest, ({ path, text }) => ({ path, text }))).toEqual(
          Option.some({ path: manifestPath, text: scenario.manifest }),
        );
        const decoded = Option.flatMap(capture.manifest, ({ decode }) => decode());
        expect(decoded).toEqual(Option.map(Result.getSuccess(own), ({ manifest }) => manifest));
      }),
    );
  }

  for (const scenario of [
    { label: "loadable", instructions: true, status: "usable", loaded: true },
    { label: "missing instructions", instructions: false, status: "incomplete", loaded: false },
  ] as const)
    it.effect(`hands back the Subagent package its payload check loaded: ${scenario.label}`, () =>
      Effect.gen(function* () {
        const layout = yield* projectLayout(root);
        const source = "workspace:@acme/subagents/planner";
        const desired: DesiredExtensionNode = {
          type: "subagent",
          name: "planner",
          identity: identityOf(source),
          source,
          enabled: true,
          constraint: UNCONSTRAINED_DESIRED_NODE,
          origins: [{ type: "settings", source, enabled: true }],
        };
        const canonical = nodePath.join(root, "subagents", "planner");
        nodeFs.mkdirSync(nodePath.join(canonical, "src"), { recursive: true });
        nodeFs.writeFileSync(
          nodePath.join(canonical, "subagent.json"),
          JSON.stringify({
            owner: "@acme",
            type: "subagent",
            name: "planner",
            version: "1.0.0",
            description: "Plans work",
            core: { instructions: "src/planner.md" },
          }),
        );
        if (scenario.instructions)
          nodeFs.writeFileSync(nodePath.join(canonical, "src", "planner.md"), "Plan the work.");
        const capture = yield* observeCanonicalExtensionCapturing({
          layout,
          desired,
          accepted: undefined,
        });
        expect(capture.observation.status).toBe(scenario.status);
        expect(Option.map(capture.subagentPackage, ({ root }) => root)).toEqual(
          Option.some(canonical),
        );
        const loaded = Option.flatMap(capture.subagentPackage, ({ loaded }) => loaded());
        // The capture is the contained loader's own result at that root.
        const own = yield* loadSubagentPackage(canonical).pipe(Effect.option);
        expect(loaded).toEqual(own);
        expect(Option.isSome(loaded)).toBe(scenario.loaded);
      }),
    );

  // The path an observation reports never depends on the content it reads, so
  // a caller that consumes only the path can derive it without observing.
  it.effect("derives exactly the path each observation reports, without reading content", () =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const layout = yield* projectLayout(root);
      const userLayout = yield* resolveUserWorkspaceLayout(decodeAbsolutePathSync(root));
      const endpoint = decodeRegistryEndpointSync("https://registry.example.com");
      const member: DesiredExtensionNode = {
        ...desiredPackMember({ authority: "workspace", fqn: "@acme/packs/team" }),
        identity: {
          authority: "registry",
          fqn: "@acme/skills/review",
          registry: { sourceName: "test", endpoint },
        },
      };
      const registryRow = (treeIntegrity = placeholderTreeIntegrity): LockEntry => ({
        source: { type: "registry", url: endpoint },
        identity: { owner: handle("@acme"), name: extensionName("review") },
        resolved: {
          version: exactVersion("1.0.0"),
          integrity: "sha512-registry-member",
          publisherBindingId: "test-publisher",
        },
        treeIntegrity,
      });
      const canonical = canonicalPathForAcceptedExtension(path, layout, member, registryRow());
      if (canonical === undefined) return yield* Effect.die("Expected an acquired path");
      const manifest = (owner: string) =>
        JSON.stringify({ owner, type: "skill", name: "review", version: "1.0.0" });
      // No files leaves the canonical root absent.
      const writePackage = (files: Readonly<Record<string, string>>) => {
        nodeFs.rmSync(canonical, { recursive: true, force: true });
        for (const [relative, contents] of Object.entries(files)) {
          nodeFs.mkdirSync(nodePath.dirname(nodePath.join(canonical, relative)), {
            recursive: true,
          });
          nodeFs.writeFileSync(nodePath.join(canonical, relative), contents);
        }
      };
      const complete = { "skill.json": manifest("@acme"), "src/SKILL.md": "# Review\n" };
      const inline: DesiredExtensionNode = {
        type: "mcp-server",
        name: "browser",
        authority: "inline",
        identity: { authority: "inline", name: "browser" },
        enabled: true,
        constraint: UNCONSTRAINED_DESIRED_NODE,
        origins: [{ type: "settings", authority: "inline", enabled: true }],
      };
      const rows: ReadonlyArray<{
        readonly status: string;
        readonly files?: Readonly<Record<string, string>>;
        readonly desired?: DesiredExtensionNode;
        readonly accepted?: () => Effect.Effect<
          LockEntry | undefined,
          never,
          FileSystem.FileSystem | Path.Path
        >;
        readonly user?: boolean;
      }> = [
        {
          status: "usable",
          files: complete,
          accepted: () =>
            Effect.map(Effect.orDie(computeMaterializedTreeIntegrity(canonical)), registryRow),
        },
        { status: "missing" },
        { status: "incomplete", files: { "skill.json": manifest("@acme") } },
        { status: "materialization-mismatch", files: complete },
        { status: "wrong-origin", files: { ...complete, "skill.json": manifest("@other") } },
        {
          status: "missing-resolution",
          files: complete,
          accepted: () => Effect.succeed(undefined),
        },
        {
          status: "wrong-origin",
          files: complete,
          accepted: () => Effect.succeed(acceptedPath("vendor/review")),
        },
        {
          status: "constraint-mismatch",
          files: complete,
          desired: { ...member, constraint: desiredConstraintOf("^2.0.0") },
        },
        { status: "not-applicable", desired: inline },
        {
          status: "wrong-origin",
          files: complete,
          desired: desiredSkill("workspace:@acme/skills/review"),
          user: true,
        },
      ];
      for (const row of rows) {
        writePackage(row.files ?? {});
        const desired = row.desired ?? member;
        const accepted = row.accepted === undefined ? registryRow() : yield* row.accepted();
        const args = { layout: row.user === true ? userLayout : layout, desired, accepted };
        const observed = (yield* observeCanonicalExtensionCapturing(args)).observation;
        expect(observed.status, row.status).toBe(row.status);
        expect(
          judgeCanonicalBeforeContent(path, args.layout, desired, accepted).reportedPath,
          row.status,
        ).toBe(observed.path);
      }
    }),
  );
});
