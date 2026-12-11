import * as nodeFs from "node:fs";
import * as nodePath from "node:path";

import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { afterEach } from "vitest";
import { FileSystemRecorder } from "@agentxm/test-support";
import {
  AcceptedResolutionWriter,
  LockfileReader,
  observePackageContentHash,
  workspaceQuery,
} from "@agentxm/workspace-kernel/workspace-state";
import { recordingAuthoringWorkspaceLayer } from "../test-support/recording-authoring-workspace.js";

import {
  seedAcceptedRegistryResolution,
  SPEC_REGISTRY_SOURCE,
} from "../test-support/accepted-resolutions.js";
import {
  applyExecution,
  authoringWorkspaceLayer,
  makeAuthoringWorkspace,
  type AuthoringWorkspace,
} from "../test-support/authoring-workspace.js";
import { authoringTypeFor, writeAuthoringPackage } from "../test-support/authoring-packages.js";
import { AdoptExtension } from "./adopt-extension.js";

const ACQUIRED = "agent_extensions/registry.example.com/@acme";

/** Each example prepares and applies against a real workspace and its agent projections. */
const TIMEOUT = 120_000;

type Mode = "move" | "in-place";

describe("Adopting a workspace package", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  const workspace = () => {
    const created = makeAuthoringWorkspace({ owner: "@acme", agents: ["claude-code"] });
    cleanups.push(created.cleanup);
    return created;
  };

  /**
   * Write an enabled rule where its mode finds it, and an unrelated accepted
   * Skill that keeps the install root non-empty.
   */
  const arrange = (created: AuthoringWorkspace, mode: Mode) =>
    Effect.gen(function* () {
      const row = authoringTypeFor("rule");
      const packageRoot = writeAuthoringPackage(created.root, row, "review", {
        parent: mode === "in-place" ? row.plural : `${ACQUIRED}/${row.plural}`,
      });
      writeAuthoringPackage(created.root, authoringTypeFor("skill"), "helper", {
        parent: `${ACQUIRED}/skills`,
      });
      created.writeSettings({
        owner: "@acme",
        agents: ["claude-code"],
        sources: [SPEC_REGISTRY_SOURCE],
        skills: { helper: "@acme/skills/helper" },
        [row.settingsKey]: {},
      });
      yield* seedAcceptedRegistryResolution({
        type: "skill",
        owner: "@acme",
        name: "helper",
        version: "2.3.4",
      });
      if (mode === "move")
        yield* seedAcceptedRegistryResolution({
          type: "rule",
          owner: "@acme",
          name: "review",
          version: "1.2.3",
        });
      return { packageRoot, fqn: `@acme/${row.plural}/review` };
    });

  it.effect.each([
    { mode: "in-place", second: false },
    { mode: "in-place", second: true },
    { mode: "move", second: false },
    { mode: "move", second: true },
  ] as const)(
    "package digest and adoption share source work ($mode, second demand $second)",
    ({ mode, second }) => {
      const created = workspace();
      return Effect.gen(function* () {
        const { packageRoot, fqn } = yield* arrange(created, mode);
        const recorder = yield* FileSystemRecorder;
        const payload = nodePath.join(packageRoot, "notes.txt");
        const manifest = nodePath.join(packageRoot, "rule.json");
        recorder.reset();
        const candidate = yield* workspaceQuery(
          Effect.gen(function* () {
            if (second) yield* observePackageContentHash(packageRoot);
            return yield* AdoptExtension.prepare({ fqn, nonInteractive: true });
          }),
        );
        // Both forms commit to the package observed by the adoption decision.
        expect(recorder.contentReads(payload)).toBe(1);
        expect(recorder.contentReads(manifest)).toBe(1);
        const settings = created.read("axm.json");
        nodeFs.writeFileSync(manifest, "{ replaced manifest");
        const resolution = yield* AdoptExtension.previewOrApply(candidate, applyExecution);
        expect(resolution.blocking ?? resolution.failure).toBeDefined();
        expect(resolution.units.filter((unit) => unit.state === "committed")).toHaveLength(0);
        expect(nodeFs.readFileSync(manifest, "utf8")).toBe("{ replaced manifest");
        expect(created.read("axm.json")).toBe(settings);
      }).pipe(Effect.provide(recordingAuthoringWorkspaceLayer(created)));
    },
  );

  it.effect("retires the acquired resolution stored under a different lock key", () => {
    const created = workspace();
    return Effect.gen(function* () {
      const { fqn } = yield* arrange(created, "move");
      const locks = yield* LockfileReader;
      const writer = yield* AcceptedResolutionWriter;
      const review = Option.getOrThrow(yield* locks.entry("rule", "review"));
      const helper = Option.getOrThrow(yield* locks.entry("skill", "helper"));
      yield* writer.setAccepted("rule", "old-key", review);
      yield* writer.removeAccepted("rule", "review");
      const before = created.snapshot(`${ACQUIRED}/rules/review`);

      const candidate = yield* AdoptExtension.prepare({ fqn, nonInteractive: true });
      const result = yield* AdoptExtension.previewOrApply(candidate, applyExecution);

      expect(result.units.some((unit) => unit.state === "committed")).toBe(true);
      expect(created.snapshot("rules/review")).toEqual(before);
      expect(yield* locks.entries("rule")).toEqual({});
      expect(yield* locks.entry("skill", "helper")).toEqual(Option.some(helper));
    }).pipe(Effect.provide(authoringWorkspaceLayer(created)));
  });

  it.effect(
    "keeps the acquired Skill and both documents when an existing native link refuses adoption",
    () => {
      const created = workspace();
      return Effect.gen(function* () {
        const acquired = writeAuthoringPackage(created.root, authoringTypeFor("skill"), "review", {
          parent: `${ACQUIRED}/skills`,
        });
        created.writeSettings({
          owner: "@acme",
          agents: ["claude-code"],
          sources: [SPEC_REGISTRY_SOURCE],
          skills: { review: "@acme/skills/review" },
        });
        yield* seedAcceptedRegistryResolution({
          type: "skill",
          owner: "@acme",
          name: "review",
          version: "1.2.3",
        });
        const native = nodePath.join(created.root, ".claude", "skills", "review");
        nodeFs.mkdirSync(nodePath.dirname(native), { recursive: true });
        nodeFs.mkdirSync(nodePath.join(created.root, "foreign"));
        nodeFs.symlinkSync("../../foreign", native);
        const original = nodeFs.lstatSync(acquired).ino;
        const contents = created.snapshot(`${ACQUIRED}/skills/review`);
        const settings = created.read("axm.json");
        const lock = created.lockfileText();
        const candidate = yield* AdoptExtension.prepare({
          fqn: "@acme/skills/review",
          nonInteractive: true,
        });
        const result = yield* AdoptExtension.previewOrApply(candidate, applyExecution);
        expect(result.units.some((unit) => unit.state === "committed")).toBe(false);
        expect(nodeFs.lstatSync(acquired).ino).toBe(original);
        expect(created.snapshot(`${ACQUIRED}/skills/review`)).toEqual(contents);
        expect(nodeFs.readlinkSync(native)).toBe("../../foreign");
        expect(created.exists("skills/review")).toBe(false);
        expect(created.read("axm.json")).toBe(settings);
        expect(created.lockfileText()).toBe(lock);
      }).pipe(Effect.provide(authoringWorkspaceLayer(created)));
    },
    TIMEOUT,
  );

  const outcomeOf = (
    created: AuthoringWorkspace,
    mode: Mode,
    beforeApply: (packageRoot: string) => void,
  ) =>
    Effect.gen(function* () {
      const { packageRoot, fqn } = yield* arrange(created, mode);
      const prepared = yield* AdoptExtension.prepare({ fqn, nonInteractive: true });
      beforeApply(packageRoot);
      return yield* AdoptExtension.previewOrApply(prepared, applyExecution);
    }).pipe(Effect.provide(authoringWorkspaceLayer(created)));

  const staleCandidate = { class: "stale-candidate", phase: "validation" } as const;

  it.effect(
    "refuses a declaration added after in-place prepare as a stale candidate",
    () =>
      Effect.gen(function* () {
        const created = workspace();
        const resolution = yield* outcomeOf(created, "in-place", () => {
          created.writeSettings({
            owner: "@acme",
            agents: ["claude-code"],
            sources: [SPEC_REGISTRY_SOURCE],
            skills: { helper: "@acme/skills/helper" },
            rules: { review: "workspace" },
          });
        });

        expect(resolution.blocking).toMatchObject(staleCandidate);
      }),
    TIMEOUT,
  );

  it.effect(
    "refuses a manifest broken after move prepare as a stale candidate",
    () =>
      Effect.gen(function* () {
        const created = workspace();
        const resolution = yield* outcomeOf(created, "move", (packageRoot) =>
          nodeFs.writeFileSync(nodePath.join(packageRoot, "rule.json"), "{ not a manifest"),
        );

        expect(resolution.blocking).toMatchObject(staleCandidate);
      }),
    TIMEOUT,
  );
});
