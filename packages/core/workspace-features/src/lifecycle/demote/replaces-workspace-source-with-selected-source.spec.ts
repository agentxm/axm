import { applySync } from "../../testing/sync-fixture.js";
import { fileRegistryPackagePath } from "../../testing/install-world.js";
import { extensionTypeToPlural } from "@agentxm/extension-model/unstable/extensions";
import * as fs from "node:fs";
import * as nodePath from "node:path";

import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { ReleaseAgePosture } from "@agentxm/workspace-kernel/resolution";
import {
  deriveOperationOutcome,
  OperationRefused,
  releaseAgeAdmissions,
} from "@agentxm/workspace-kernel/operations";
import { LockfileReader } from "@agentxm/workspace-kernel/workspace-state";
import { defineSpecification } from "@agentxm/specification-metadata";
import { snapshotTree } from "@agentxm/workspace-kernel/workspace-state/testing";

import { makeLifecycleFixture, type LifecycleFixture } from "../testing.js";
import { makeFileRegistry, type FileRegistry } from "@agentxm/registry-client/testing";
import { readSettings } from "../install/test-helpers.js";
import { applyInstall, installRequest } from "../../testing/install-world.js";
import {
  applyDemote,
  authoringTypes,
  extractArchive,
  writeAuthoringPackage,
  writePackageFile,
  type AuthoringType,
} from "./test-helpers.js";

export const specification = defineSpecification({
  requirement: "cli/demote/replaces-workspace-source-with-selected-source",
  title: "Demote returns an authored extension to the selected external source",
  statement:
    "When a person demotes a workspace-authored extension to a valid external source, AXM shall replace workspace source authority with that source and its content, selecting within the effective constraint the replacement's range and every Pack that requires the extension intersect, while preserving the configured activation state and reporting any release-age exception that admits the replacement, and shall refuse a workspace replacement source, a target that is not workspace authored, or a replacement whose effective constraint admits no version.",
  class: "functional",
  role: "experience",
  goals: ["authoring-and-creation", "workspace-intent-fidelity"],
  boundaryRationale:
    "Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.",
  boundary: "platform",
  methods: ["example", "decision-table"],
  derivedFrom: ["apps/cli/src/root/demote/command.test.ts"],
  supersedes: [],
  assumptions: [
    "Pack and MCP transitions use registry sources and the other types use local sources; additional registry and Git acquisition behavior is verified by its owning source requirements.",
  ],
  openQuestions: [],
});

const REVIEW = "review";
const NEIGHBOR = "test-helper";

const replacementFiles = {
  "notes.txt": "Selected external companion bytes.\n",
  "docs/purpose.md": "# Selected external behavior\nUse the replacement workflow.\n",
} as const;

/** The canonical content file each authored type carries inside its package. */
const contentFile = (row: AuthoringType, name: string): string => {
  switch (row.type) {
    case "skill":
      return "src/SKILL.md";
    case "subagent":
      return `src/${name}.md`;
    case "rule":
      return "src/RULE.md";
    case "hook":
      return "src/hook.sh";
    default:
      return "src/index.md";
  }
};

/** The unrelated neighbour's own settings declaration, whatever shape it has. */
const neighborDeclaration = (workspace: LifecycleFixture): unknown => {
  const skills = readSettings(workspace)["skills"];
  return typeof skills === "object" && skills !== null ? Reflect.get(skills, NEIGHBOR) : undefined;
};

describe("Demoting workspace authorship", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  const workspaceFor = (
    settings: Readonly<Record<string, unknown>>,
    registry?: FileRegistry,
  ): LifecycleFixture => {
    const workspace = makeLifecycleFixture({
      sources: "live",
      settings: {
        owner: "@acme",
        ...(registry === undefined ? {} : { sources: [registry.source] }),
        ...settings,
      },
    });
    cleanups.push(workspace.cleanup);
    return workspace;
  };

  // Every type has its own resolver and manager, so each keeps a row; a
  // disabled declaration shows activation survives the replacement. Enabled
  // rows remain where the rewritten declaration takes a distinct shape: the
  // compact source string of a Skill and the object form of an MCP server.
  for (const row of authoringTypes)
    for (const enabled of row.type === "skill" || row.type === "mcp-server"
      ? [true, false]
      : [false])
      it.effect(
        `preserves ${row.type} enabled=${enabled} while replacing the workspace source`,
        () => {
          const registry =
            row.type === "pack" || row.type === "mcp-server" ? makeFileRegistry() : undefined;
          if (registry !== undefined) {
            cleanups.push(registry.cleanup);
            if (row.type === "pack") {
              registry.writePack(REVIEW, [
                { version: "2.0.0", dependencies: {}, files: replacementFiles },
              ]);
            } else {
              registry.writeMcp(REVIEW, [{ version: "2.0.0", files: replacementFiles }]);
            }
          }
          const workspace = workspaceFor(
            { agents: [], [row.settingsKey]: { [REVIEW]: { source: "workspace", enabled } } },
            registry,
          );
          const authored = writeAuthoringPackage(workspace.root, row, REVIEW, {
            parent: row.plural,
          });
          writePackageFile(authored, "notes.txt", "Previous authored companion bytes.\n");
          writePackageFile(
            authored,
            "docs/purpose.md",
            "# Previous authored behavior\nUse the old workflow.\n",
          );
          writePackageFile(authored, "old-only.txt", "Remove this obsolete authored file.\n");
          const replacement =
            registry !== undefined
              ? `@acme/${row.plural}/${REVIEW}`
              : writeAuthoringPackage(workspace.root, row, REVIEW, { version: "2.0.0" });
          const expectedPackage = nodePath.join(workspace.root, "expected-replacement");
          if (registry !== undefined) {
            extractArchive(
              nodePath.join(registry.root, "extensions", "@acme", row.plural, REVIEW, "2.0.0.zip"),
              expectedPackage,
            );
          } else {
            for (const [relative, content] of Object.entries(replacementFiles)) {
              writePackageFile(replacement, relative, content);
            }
            fs.appendFileSync(
              nodePath.join(authored, contentFile(row, REVIEW)),
              "\n# Previous authored behavior\n",
            );
            fs.appendFileSync(
              nodePath.join(replacement, contentFile(row, REVIEW)),
              "\n# Selected external behavior\n",
            );
            fs.cpSync(replacement, expectedPackage, { recursive: true });
          }
          const expectedContent = snapshotTree(expectedPackage);
          const sourceBefore = snapshotTree(registry?.root ?? replacement);
          const neighborSource = writeAuthoringPackage(workspace.root, authoringTypes[0], NEIGHBOR);
          const neighborSourceBefore = snapshotTree(neighborSource);

          return workspace
            .provide(
              Effect.gen(function* () {
                const lockfile = yield* LockfileReader;
                yield* applyInstall(
                  installRequest({ subject: { kind: "source", source: neighborSource } }),
                );
                const neighborCanonical = nodePath.join(
                  workspace.root,
                  `agent_extensions/_local/project/vendor/${NEIGHBOR}`,
                );
                const neighborContentBefore = snapshotTree(neighborCanonical);
                const neighborLockBefore = yield* lockfile.entry("skill", NEIGHBOR);
                expect(neighborLockBefore).toBeDefined();
                const neighborSettingsBefore = neighborDeclaration(workspace);

                const resolution = yield* applyDemote({
                  fqn: `@acme/${row.plural}/${REVIEW}`,
                  source: replacement,
                });

                expect(resolution.name).toBe("Demote workspace extension");
                expect(deriveOperationOutcome(resolution)).toBe("applied");

                // Workspace authority is gone: the declaration names the
                // selected source, keeps its activation, and the authored
                // package no longer exists.
                const expectedSource =
                  registry !== undefined
                    ? `test:@acme/${row.plural}/${REVIEW}`
                    : `./vendor/${REVIEW}`;
                expect(readSettings(workspace)).toMatchObject({
                  [row.settingsKey]: {
                    [REVIEW]: enabled
                      ? row.type === "mcp-server"
                        ? { source: expectedSource }
                        : expectedSource
                      : expect.objectContaining({ source: expectedSource, enabled: false }),
                  },
                });
                expect(workspace.exists(`${row.plural}/${REVIEW}`)).toBe(false);

                // Content is replaced wholesale, so the obsolete authored file
                // is gone rather than merged with the replacement.
                const canonical =
                  registry !== undefined
                    ? `${fileRegistryPackagePath(registry, extensionTypeToPlural[row.type], REVIEW)}/${row.manifest}`
                    : `agent_extensions/_local/project/vendor/${REVIEW}/${row.manifest}`;
                expect(
                  snapshotTree(nodePath.dirname(nodePath.join(workspace.root, canonical))),
                ).toEqual(expectedContent);

                // The selected source itself, and the unrelated installed
                // package, are untouched.
                expect(snapshotTree(expectedPackage)).toEqual(expectedContent);
                expect(snapshotTree(registry?.root ?? replacement)).toEqual(sourceBefore);
                expect(snapshotTree(neighborSource)).toEqual(neighborSourceBefore);
                expect(snapshotTree(neighborCanonical)).toEqual(neighborContentBefore);
                expect(yield* lockfile.entry("skill", NEIGHBOR)).toEqual(neighborLockBefore);
                expect(neighborDeclaration(workspace)).toEqual(neighborSettingsBefore);

                expect(workspace.readFile("axm.lock")).toContain(
                  registry !== undefined ? 'version = "2.0.0"' : `${REVIEW} = `,
                );
              }),
            )
            .pipe(Effect.provide(NodeServices.layer));
        },
      );

  describe("an authored skill a Pack also requires", () => {
    /**
     * The Pack accepted its member at 1.1.0 from the Registry; the workspace
     * then authored the member itself, and the Registry published a later
     * minor inside the Pack range and a major outside it.
     */
    const authoredPackMember = (registry: FileRegistry, workspace: LifecycleFixture) =>
      Effect.gen(function* () {
        registry.writeSkill(REVIEW, [
          { version: "1.0.0", body: "First." },
          { version: "1.1.0", body: "Accepted." },
        ]);
        registry.writePack("tools", [
          { version: "1.0.0", dependencies: { [`@acme/skills/${REVIEW}`]: "^1.0.0" } },
        ]);
        yield* applySync();
        registry.writeSkill(REVIEW, [
          { version: "1.0.0", body: "First." },
          { version: "1.1.0", body: "Accepted." },
          {
            version: "1.2.0",
            body: "Within the Pack.",
            published: DateTime.formatIso(yield* DateTime.now),
          },
          { version: "2.0.0", body: "Outside the Pack." },
        ]);
        writeAuthoringPackage(workspace.root, authoringTypes[0], REVIEW, { parent: "skills" });
        const settings = readSettings(workspace);
        workspace.writeFile(
          "axm.json",
          `${JSON.stringify({ ...settings, skills: { [REVIEW]: "workspace" } }, null, 2)}\n`,
        );
      });

    const packWorkspace = () => {
      const registry = makeFileRegistry();
      cleanups.push(registry.cleanup);
      return {
        registry,
        workspace: workspaceFor({ agents: [], packs: { tools: "@acme/packs/tools" } }, registry),
      };
    };

    it.effect("selects the replacement within the Pack's range", () => {
      const { registry, workspace } = packWorkspace();
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* authoredPackMember(registry, workspace);

            const resolution = yield* applyDemote({
              fqn: `@acme/skills/${REVIEW}`,
              source: `@acme/skills/${REVIEW}`,
            }).pipe(Effect.provideService(ReleaseAgePosture, "ignore"));

            expect(deriveOperationOutcome(resolution)).toBe("applied");
            expect(releaseAgeAdmissions(resolution)).toMatchObject([
              {
                target: `@acme/skills/${REVIEW}`,
                admission: "admitted",
                candidateVersion: "1.2.0",
              },
            ]);
            const lockfile = workspace.readFile("axm.lock");
            expect(lockfile).toContain('version = "1.2.0"');
            expect(lockfile).not.toContain('version = "2.0.0"');
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    });

    it.effect("refuses a replacement range the Pack's range excludes", () => {
      const { registry, workspace } = packWorkspace();
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* authoredPackMember(registry, workspace);
            const before = snapshotTree(workspace.root);

            const failure = yield* applyDemote({
              fqn: `@acme/skills/${REVIEW}`,
              source: `@acme/skills/${REVIEW}@^2.0.0`,
            }).pipe(Effect.flip);

            expect(failure).toBeInstanceOf(OperationRefused);
            if (failure instanceof OperationRefused) {
              expect(failure.category).toBe("conflict");
              expect(failure.detail).toContain("unsatisfiable");
            }
            expect(snapshotTree(workspace.root)).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    });
  });

  for (const fault of ["workspace-source", "external-target"] as const)
    it.effect(`refuses ${fault} without changing authority or content`, () => {
      const workspace = workspaceFor({
        agents: [],
        skills: { [REVIEW]: fault === "external-target" ? `./vendor/${REVIEW}` : "workspace" },
      });
      writeAuthoringPackage(workspace.root, authoringTypes[0], REVIEW, { parent: "skills" });
      const replacement = writeAuthoringPackage(workspace.root, authoringTypes[0], REVIEW);
      const before = snapshotTree(workspace.root);
      return workspace
        .provide(
          Effect.gen(function* () {
            const failure = yield* applyDemote({
              fqn: `@acme/skills/${REVIEW}`,
              source: fault === "workspace-source" ? "workspace" : replacement,
            }).pipe(Effect.flip);

            expect(failure).toBeInstanceOf(OperationRefused);
            if (failure instanceof OperationRefused) {
              expect(failure.category).toBe(fault === "workspace-source" ? "usage" : "conflict");
            }
            expect(snapshotTree(workspace.root)).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    });
});
