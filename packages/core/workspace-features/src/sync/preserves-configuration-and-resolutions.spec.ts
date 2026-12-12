import { storedLockfileFixture } from "@agentxm/workspace-kernel/workspace-state/testing";
import { gitPackagePath, fileRegistryPackagePath } from "../testing/install-world.js";
import * as Schema from "effect/Schema";
import {
  emitLockfileToml,
  LockfileSchema,
  parseLockfileToml,
} from "@agentxm/workspace-kernel/workspace-state";
import * as fs from "node:fs";
import * as nodePath from "node:path";

import * as Effect from "effect/Effect";
import * as Predicate from "effect/Predicate";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import {
  deriveOperationOutcome,
  OperationRefused,
  renderSuggestedAction,
} from "@agentxm/workspace-kernel/operations";
import { defineSpecification } from "@agentxm/specification-metadata";
import {
  SHARED_MEMBER,
  SHARED_MEMBER_PACKS,
  SHARED_MEMBER_PIN,
  publishSharedMemberScenario,
  sharedMemberBody,
  sharedMemberOutsidePinFact,
  sharedMemberSettings,
} from "@agentxm/workspace-kernel/workspace-state/testing";

import { makeGitSkillRepository } from "../testing/git-repositories.js";
import {
  applySync,
  applySyncAcceptingExecutionChanges,
  expectResolved,
  makeFileRegistry,
  makeSyncFixture,
  previewSync,
  type FileRegistry,
  type SyncFixture,
} from "../testing/sync-fixture.js";
import { writeLocalSkillPackage } from "../testing/local-packages.js";

export const specification = defineSpecification({
  requirement: "cli/sync/preserves-configuration-and-resolutions",
  title: "Sync never changes configuration and never advances a satisfying resolution",
  statement:
    "Sync shall preserve axm.json and authored manifests byte for byte, preserve satisfying accepted resolutions of still-desired extensions, restore missing acquired content only from the accepted identity even when newer content exists, and select every member of a configured Pack it recovers within that member's effective desired constraint so that a direct pin on a shared member holds; an incompatible accepted identity shall block until an explicit resolution transition is authorized, retiring an unreachable accepted record shall not count as advancing a resolution, and selected materializations shall report structured previous and proposed source/version, observed reason, and downgrade facts with unavailable versions and incomparable downgrades explicit rather than inferred from display labels.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "safe-repetition"],
  boundaryRationale:
    "Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.",
  boundary: "platform",
  methods: ["example"],
  derivedFrom: ["workspace/desired-state/effective-constraint-has-one-owner"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const SKILL = "code-review";
const CLAUDE_PROJECTION = `.claude/skills/${SKILL}`;
const CANONICAL = `agent_extensions/_local/project/vendor/${SKILL}`;

const gitRepository = () => makeGitSkillRepository({ name: SKILL });

describe("Sync preserves configuration and accepted resolutions", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  const fixture = (settings: Readonly<Record<string, unknown>>): SyncFixture => {
    const workspace = makeSyncFixture({ settings: { owner: "@acme", ...settings } });
    cleanups.push(workspace.cleanup);
    return workspace;
  };

  const registry = (): FileRegistry => {
    const created = makeFileRegistry();
    cleanups.push(created.cleanup);
    return created;
  };

  it.effect(
    "restores a missing accepted Pack root while its lock still supplies the member graph",
    () => {
      const published = registry();
      published.writeSkill(SKILL, [{ version: "1.0.0", body: "Accepted member." }]);
      published.writePack("toolkit", [
        { version: "1.0.0", dependencies: { [`@acme/skills/${SKILL}`]: "^1.0.0" } },
      ]);
      const workspace = fixture({
        agents: ["claude-code"],
        sources: [published.source],
        packs: { toolkit: "test:@acme/packs/toolkit@^1.0.0" },
      });
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* applySync();
            const lock = workspace.readFile("axm.lock");
            const settings = workspace.readFile("axm.json");
            workspace.remove(fileRegistryPackagePath(published, "packs", "toolkit"));
            published.writePack("toolkit", [
              { version: "1.0.0", dependencies: { [`@acme/skills/${SKILL}`]: "^1.0.0" } },
              { version: "1.1.0", dependencies: {} },
            ]);
            expect(deriveOperationOutcome(expectResolved(yield* applySync()))).toBe("applied");
            expect(
              workspace.readFile(
                `${fileRegistryPackagePath(published, "packs", "toolkit")}/pack.json`,
              ),
            ).toContain(SKILL);
            expect(workspace.readFile("axm.lock")).toBe(lock);
            expect(workspace.readFile("axm.json")).toBe(settings);
            expect((yield* applySync())._tag).toBe("AlreadyReconciled");
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect("execution approval cannot advance a missing local MCP package", () => {
    const workspace = fixture({
      agents: ["claude-code"],
      mcpServers: {
        selected: {
          source: "./vendor/selected",
          enabled: true,
          distribution: {
            kind: "remote",
            transport: "streamable-http",
            url: "https://example.test/mcp",
          },
        },
      },
    });
    const canonical = "agent_extensions/_local/project/vendor/selected";
    workspace.writeFile(
      "vendor/selected/mcp.json",
      JSON.stringify({
        owner: "@acme",
        name: "selected",
        version: "0.1.0",
        type: "mcp-server",
        description: "A local connection",
        license: "MIT",
        server: {
          name: "io.acme/selected",
          description: "Fixture",
          version: "0.1.0",
          remotes: [{ type: "streamable-http", url: "https://example.test/mcp" }],
        },
      }),
    );
    workspace.writeFile("vendor/selected/extra", "Accepted");
    return workspace
      .provide(
        Effect.gen(function* () {
          const run = applySyncAcceptingExecutionChanges();
          const first = expectResolved(yield* run);
          expect(deriveOperationOutcome(first)).toBe("applied");
          expect(workspace.readFile(canonical + "/extra")).toBe("Accepted");
          const lock = workspace.readFile("axm.lock");
          workspace.remove(canonical);
          workspace.writeFile("vendor/selected/extra", "Changed");
          const before = workspace.snapshot();
          const refused = expectResolved(yield* run);
          expect(deriveOperationOutcome(refused)).toBe("failed");
          expect(refused.failure?.category).toBe("conflict");
          expect(workspace.snapshot()).toEqual(before);
          workspace.writeFile("vendor/selected/extra", "Accepted");
          expect(deriveOperationOutcome(expectResolved(yield* run))).toBe("applied");
          expect(workspace.readFile(canonical + "/extra")).toBe("Accepted");
          expect(workspace.readFile("axm.lock")).toBe(lock);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("refuses present accepted package drift without overwriting it", () => {
    const workspace = fixture({
      agents: ["claude-code"],
      skills: { [SKILL]: `./vendor/${SKILL}` },
    });
    writeLocalSkillPackage(workspace.root, { name: SKILL });
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* applySync();
          workspace.writeFile(`${CANONICAL}/src/SKILL.md`, "Locally edited acquired content.\n");
          const before = workspace.snapshot();
          const refusal = yield* applySync().pipe(Effect.flip);
          expect(refusal).toMatchObject({ _tag: "OperationRefused", category: "conflict" });
          expect(workspace.snapshot()).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("blocks incompatible accepted authority without advancing it", () => {
    const published = registry();
    published.writeSkill(SKILL, [
      { version: "1.0.0", body: "Accepted." },
      { version: "2.0.0", body: "New." },
    ]);
    const workspace = fixture({
      agents: ["claude-code"],
      sources: [published.source],
      skills: { [SKILL]: `@acme/skills/${SKILL}@^1.0.0` },
    });
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* applySync();
          workspace.writeSettings({
            ...workspace.readSettings(),
            skills: { [SKILL]: `@acme/skills/${SKILL}@^2.0.0` },
          });
          const before = workspace.snapshot();
          const failure = yield* applySync().pipe(Effect.flip);
          expect(failure).toBeInstanceOf(OperationRefused);
          expect(workspace.snapshot()).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect(
    "blocks an accepted Pack member a later direct pin excludes, stating the fact and route install states",
    () => {
      const published = registry();
      publishSharedMemberScenario(published);
      const configured = {
        agents: ["claude-code"],
        sources: [published.source],
        packs: Object.fromEntries(SHARED_MEMBER_PACKS.map((pack) => [pack.name, pack.fqn])),
      };
      const workspace = fixture(configured);
      return workspace
        .provide(
          Effect.gen(function* () {
            // Both Packs accept the newest member version they admit, then the
            // person pins the member directly, in the form install records.
            yield* applySync();
            expect(workspace.readFile("axm.lock")).toContain('version = "1.2.0"');
            workspace.writeSettings({
              owner: "@acme",
              ...configured,
              skills: {
                [SHARED_MEMBER.name]: `${published.source.name}:${SHARED_MEMBER.fqn}@${SHARED_MEMBER_PIN.inside}`,
              },
            });
            const before = workspace.snapshot();

            const failure = yield* applySync().pipe(Effect.flip);
            if (!(failure instanceof OperationRefused))
              throw new Error(`Expected an operation refusal: ${String(failure)}`);

            expect(failure).toMatchObject({
              _tag: "OperationRefused",
              detail: sharedMemberOutsidePinFact({
                registry: published.source.name,
                pin: SHARED_MEMBER_PIN.inside,
                acceptedVersion: "1.2.0",
              }),
            });
            // The explicit resolution transition, named as install names it.
            expect(failure.suggestions?.map(renderSuggestedAction)).toEqual([
              {
                description: "Explicitly update the extension to accept a satisfying resolution.",
                cmd: `axm update ${SHARED_MEMBER.fqn}`,
              },
            ]);
            expect(workspace.snapshot()).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect(
    "restores a missing Git package from the accepted commit after the branch advances",
    () =>
      Effect.gen(function* () {
        const remote = yield* gitRepository();
        cleanups.push(remote.cleanup);
        const workspace = fixture({
          agents: ["claude-code"],
          skills: { [SKILL]: remote.url },
        });
        const canonical = gitPackagePath(remote.url, `vendor/${SKILL}`);
        yield* workspace.provide(
          Effect.gen(function* () {
            expect(deriveOperationOutcome(expectResolved(yield* applySync()))).toBe("applied");
            expect(workspace.readFile(`${canonical}/src/SKILL.md`)).toContain("Accepted guidance.");
            const settingsBefore = workspace.readFile("axm.json");
            const lockBefore = workspace.readFile("axm.lock");
            expect(lockBefore).toContain(remote.acceptedCommit);

            workspace.remove(canonical);
            remote.advance();
            const beforePreview = workspace.snapshot();
            expect(deriveOperationOutcome(expectResolved(yield* previewSync()))).toBe("previewed");
            expect(workspace.snapshot()).toEqual(beforePreview);
            const restored = expectResolved(yield* applySync());
            expect(deriveOperationOutcome(restored), JSON.stringify(restored.failure)).toBe(
              "applied",
            );
            expect(restored.units.flatMap((unit) => unit.transitions ?? [])).toEqual([
              expect.objectContaining({
                type: "skill",
                name: "code-review",
                previous: expect.objectContaining({ version: null }),
                proposed: expect.objectContaining({ version: null }),
                observedReason: "missing",
                downgrade: null,
              }),
            ]);
            expect(workspace.readFile(`${canonical}/src/SKILL.md`)).toContain("Accepted guidance.");
            expect(workspace.readFile(`${canonical}/src/SKILL.md`)).not.toContain("New guidance.");
            expect(workspace.readFile("axm.json")).toBe(settingsBefore);
            expect(workspace.readFile("axm.lock")).toBe(lockBefore);
            expect((yield* applySync())._tag).toBe("AlreadyReconciled");
          }),
        );
      }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("repairs a stale Git projection without recopying current accepted content", () =>
    Effect.gen(function* () {
      const remote = yield* gitRepository();
      cleanups.push(remote.cleanup);
      const workspace = fixture({
        agents: ["claude-code"],
        skills: { [SKILL]: remote.url },
      });
      yield* workspace.provide(
        Effect.gen(function* () {
          expect(deriveOperationOutcome(expectResolved(yield* applySync()))).toBe("applied");
          const canonicalFile = nodePath.join(
            workspace.root,
            gitPackagePath(remote.url, `vendor/${SKILL}`),
            "src/SKILL.md",
          );
          const retainedTime = new Date("2001-01-01T00:00:00.000Z");
          fs.utimesSync(canonicalFile, retainedTime, retainedTime);
          const before = fs.statSync(canonicalFile).mtimeMs;
          const settings = workspace.readFile("axm.json");
          const lock = workspace.readFile("axm.lock");

          workspace.remove(CLAUDE_PROJECTION);
          remote.replaceHistory();
          expect(deriveOperationOutcome(expectResolved(yield* applySync()))).toBe("applied");
          expect(workspace.readFile(`${CLAUDE_PROJECTION}/SKILL.md`)).toContain(
            "Accepted guidance.",
          );
          expect(fs.statSync(canonicalFile).mtimeMs).toBe(before);
          expect(workspace.readFile("axm.json")).toBe(settings);
          expect(workspace.readFile("axm.lock")).toBe(lock);
          expect((yield* applySync())._tag).toBe("AlreadyReconciled");
        }),
      );
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("refuses missing Git restoration when the accepted commit is unreachable", () =>
    Effect.gen(function* () {
      const remote = yield* gitRepository();
      cleanups.push(remote.cleanup);
      const workspace = fixture({
        agents: ["claude-code"],
        skills: { [SKILL]: remote.url },
      });
      yield* workspace.provide(
        Effect.gen(function* () {
          expect(deriveOperationOutcome(expectResolved(yield* applySync()))).toBe("applied");
          workspace.remove(gitPackagePath(remote.url, `vendor/${SKILL}`));
          remote.replaceHistory();
          const before = workspace.snapshot();
          const refusal = yield* applySync().pipe(Effect.flip);
          expect(refusal).toBeInstanceOf(OperationRefused);
          if (!(refusal instanceof OperationRefused)) {
            throw new Error(`Expected a sync refusal, got ${String(refusal)}`);
          }
          expect(refusal.category).toBe("conflict");
          expect(refusal.detail).toContain(remote.acceptedCommit);
          expect(workspace.snapshot()).toEqual(before);
        }),
      );
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect.each(["missing-subpath", "tree-mismatch"] as const)(
    "refuses Git restoration for $0 without changing accepted workspace state",
    (invalid) =>
      Effect.gen(function* () {
        const remote = yield* gitRepository();
        cleanups.push(remote.cleanup);
        const workspace = fixture({
          agents: ["claude-code"],
          skills: { [SKILL]: remote.url },
        });
        yield* workspace.provide(
          Effect.gen(function* () {
            expect(deriveOperationOutcome(expectResolved(yield* applySync()))).toBe("applied");
            const lock: unknown = Schema.decodeUnknownSync(LockfileSchema)(
              parseLockfileToml(workspace.readFile("axm.lock")).document,
            );
            if (!Predicate.isObject(lock) || !Predicate.isObject(lock["skills"])) {
              throw new Error("Expected skill lock entry");
            }
            const entry = lock["skills"][SKILL];
            if (
              !Predicate.isObject(entry) ||
              !Predicate.isObject(entry["source"]) ||
              !Predicate.isObject(entry["resolved"])
            ) {
              throw new Error("Expected Git source and resolution");
            }
            if (invalid === "missing-subpath") {
              entry["source"]["path"] = "vendor/missing";
            } else {
              entry["resolved"]["tree"] = "0".repeat(40);
            }
            workspace.writeFile("axm.lock", emitLockfileToml(storedLockfileFixture(lock)));
            workspace.remove(gitPackagePath(remote.url, `vendor/${SKILL}`));
            const before = workspace.snapshot();
            const refusal = yield* applySync().pipe(Effect.flip);
            expect(refusal).toBeInstanceOf(OperationRefused);
            if (!(refusal instanceof OperationRefused)) {
              throw new Error(`Expected a sync refusal, got ${String(refusal)}`);
            }
            expect(refusal.detail, JSON.stringify(refusal)).toContain("accepted Git commit");
            expect(workspace.snapshot()).toEqual(before);
          }),
        );
      }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("recovers never-accepted Packs within a direct pin on their shared member", () => {
    const published = registry();
    publishSharedMemberScenario(published);
    const workspace = fixture({
      agents: ["claude-code"],
      sources: [published.source],
      ...sharedMemberSettings(SHARED_MEMBER_PIN.inside),
    });
    return workspace
      .provide(
        Effect.gen(function* () {
          const settingsBefore = workspace.readFile("axm.json");

          expect(deriveOperationOutcome(expectResolved(yield* applySync()))).toBe("applied");

          // Both Packs admit 1.2.0, but the direct pin is a contributor too:
          // recovery and the direct entry settle on the one version all admit.
          const lock: unknown = Schema.decodeUnknownSync(LockfileSchema)(
            parseLockfileToml(workspace.readFile("axm.lock")).document,
          );
          if (!Predicate.isObject(lock) || !Predicate.isObject(lock["skills"])) {
            throw new Error("Expected skill lock entries");
          }
          expect(lock["skills"][SHARED_MEMBER.name]).toMatchObject({
            resolved: { version: SHARED_MEMBER_PIN.inside },
          });
          expect(workspace.readFile(`.claude/skills/${SHARED_MEMBER.name}/SKILL.md`)).toContain(
            sharedMemberBody(SHARED_MEMBER_PIN.inside),
          );
          expect(workspace.readFile("axm.json")).toBe(settingsBefore);
          // Nothing is left to downgrade: the next run has no work.
          const repeated = yield* applySync();
          expect(repeated._tag, JSON.stringify(repeated)).toBe("AlreadyReconciled");
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("preserves equivalent repository serialization and reports no work", () => {
    const workspace = fixture({
      agents: ["claude-code"],
      skills: { [SKILL]: `./vendor/${SKILL}` },
    });
    writeLocalSkillPackage(workspace.root, { name: SKILL });
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* applySync();

          // The repository re-serializes both documents equivalently: four
          // spaces in the settings, and compact key/value pairs and a comment
          // the owner added to the lockfile.
          const settingsBefore = `${JSON.stringify(workspace.readSettings(), null, 4)}\n`;
          workspace.writeFile("axm.json", settingsBefore);
          const canonicalLockfile = workspace.readFile("axm.lock");
          const lockfileBefore = `# Repository-owned TOML serialization\n${canonicalLockfile.replaceAll(" = ", "=")}`;
          expect(parseLockfileToml(lockfileBefore).document).toEqual(
            parseLockfileToml(canonicalLockfile).document,
          );
          workspace.writeFile("axm.lock", lockfileBefore);

          const outcome = yield* applySync();

          expect(workspace.readFile("axm.json")).toBe(settingsBefore);
          expect(workspace.readFile("axm.lock")).toBe(lockfileBefore);
          expect(outcome._tag).toBe("AlreadyReconciled");
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect(
    "restores realized state from the accepted resolution instead of an available newer version",
    () => {
      const published = registry();
      published.writeSkill(SKILL, [{ version: "1.0.0", body: "First guidance." }]);
      const workspace = fixture({
        agents: ["claude-code"],
        sources: [published.source],
        skills: { [SKILL]: `@acme/skills/${SKILL}` },
      });
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* applySync();
            expect(workspace.readFile(`${CLAUDE_PROJECTION}/SKILL.md`)).toContain(
              "First guidance.",
            );

            published.writeSkill(SKILL, [
              { version: "2.0.0", body: "Second guidance." },
              { version: "1.0.0", body: "First guidance." },
            ]);
            const settingsBefore = JSON.stringify(workspace.readSettings());
            const lockfileBefore = workspace.readFile("axm.lock");
            workspace.remove(CLAUDE_PROJECTION);

            const preview = expectResolved(yield* previewSync());
            const restored = expectResolved(yield* applySync());
            for (const resolution of [preview, restored]) {
              expect(resolution.units.flatMap((unit) => unit.transitions ?? [])).toEqual([
                {
                  type: "skill",
                  name: "code-review",
                  previous: {
                    source: {
                      kind: "registry",
                      identity: "@acme/skills/code-review",
                      locator: published.source.location,
                    },
                    version: "1.0.0",
                  },
                  proposed: {
                    source: {
                      kind: "registry",
                      identity: "@acme/skills/code-review",
                      locator: published.source.location,
                    },
                    version: "1.0.0",
                  },
                  observedReason: "stale-projection",
                  downgrade: false,
                },
              ]);
            }

            expect(workspace.readFile(`${CLAUDE_PROJECTION}/SKILL.md`)).toContain(
              "First guidance.",
            );
            expect(workspace.readFile("axm.lock")).toBe(lockfileBefore);
            expect(JSON.stringify(workspace.readSettings())).toBe(settingsBefore);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  // The two decisive rows are the canonical states a restoration can face —
  // edited in place, and gone entirely.
  const rows = [
    { canonicalState: "modified", changedSourceFile: "notes.txt" },
    { canonicalState: "missing", changedSourceFile: "src/SKILL.md" },
  ] as const;

  it.effect.each(rows)(
    "preserves accepted state when $canonicalState content cannot be restored after source $changedSourceFile changes",
    ({ canonicalState, changedSourceFile }) => {
      const workspace = fixture({
        agents: ["claude-code"],
        skills: { [SKILL]: `./vendor/${SKILL}` },
      });
      const source = writeLocalSkillPackage(workspace.root, { name: SKILL });
      fs.writeFileSync(nodePath.join(source, "notes.txt"), "Accepted companion content.\n");
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* applySync();

            if (canonicalState === "missing") {
              workspace.remove(CANONICAL);
            } else {
              workspace.writeFile(`${CANONICAL}/notes.txt`, "Local edits to preserve.\n");
            }
            fs.appendFileSync(
              nodePath.join(source, changedSourceFile),
              "Source content changed after acceptance.\n",
            );
            const before = workspace.snapshot();

            if (canonicalState === "modified") {
              const refusal = yield* applySync().pipe(Effect.flip);
              expect(refusal).toMatchObject({
                category: "conflict",
                detail: expect.stringContaining(
                  "present package content differs from the accepted resolution",
                ),
              });
              expect(workspace.snapshot()).toEqual(before);
              return;
            }
            const resolution = expectResolved(yield* applySync());

            // Missing content needs restoration; unavailable accepted bytes fail
            // the closure without accepting the changed source.
            // One typed outcome, not a hedge: the reconciliation settles, the
            // restoration unit fails with a conflict, and the closure restores
            // everything it touched.
            expect(deriveOperationOutcome(resolution)).toBe("failed");
            expect(resolution.failure?.category).toBe("conflict");
            expect(resolution.units).toEqual([
              expect.objectContaining({
                id: `skill:${SKILL}`,
                state: "failed",
                disposition: "restored",
              }),
            ]);
            expect(resolution.atomicity).toEqual({
              declared: "closure-atomic",
              applied: "closure-atomic",
            });
            expect(workspace.snapshot()).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );
});
