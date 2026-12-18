import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as nodePath from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import { defineSpecification } from "@agentxm/specification-metadata";
import * as Schema from "effect/Schema";
import { decodeExtensionNameSync } from "@agentxm/extension-model/unstable/extensions";
import { TreeIntegritySchema, type LockEntry } from "@agentxm/workspace-kernel/workspace-state";
import { WorkspaceReadTest } from "@agentxm/workspace-kernel/workspace-state/testing";
import { serveBareRepository } from "../../testing/git-repositories.js";
import { writeLocalSkillPackage } from "../../testing/local-packages.js";
import { decodeHandleSync } from "@agentxm/extension-model/unstable/extensions/handle";
import { OfflineHttpClient, RegistryClientFactoryTest } from "@agentxm/registry-client/testing";
import type { InventoryEntry } from "../inventory-document.js";
import { assessExtensionListItems } from "./assessment.js";

export const specification = defineSpecification({
  requirement: "cli/list/assesses-advertised-git-revisions",
  title: "Git currency compares advertised branch tips without acquiring content",
  statement:
    "When checking Git currency, AXM shall report movement of the selected branch or default HEAD by comparing its advertised commit with the accepted commit, even when a package tree is unchanged. This describes a resolution change only. Tags and commits remain pinned. An unavailable or unadvertised branch shall leave currency unknown. Inspection shall not check out package content.",
  class: "functional",
  role: "interface",
  goals: ["workspace-intent-fidelity", "machine-automation"],
  boundary: "platform",
  boundaryRationale:
    "A real local Git daemon advertises distinct branches, package trees and a tag to the production Git transport.",
  methods: ["example"],
  derivedFrom: ["cli/update/advances-resolution-within-intent"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const treeIntegrity = Schema.decodeUnknownSync(TreeIntegritySchema)(
  `sha256-tree-v2:${"0".repeat(64)}`,
);

/**
 * A served repository whose `main` holds the skills `alpha`, `beta` and
 * `gamma` under `vendor/`, and whose branch `other` changes `alpha`.
 */
const serveSkillRepository = Effect.acquireRelease(
  Effect.promise(async () => {
    const root = fs.realpathSync(fs.mkdtempSync(nodePath.join(os.tmpdir(), "axm-list-git-")));
    const source = nodePath.join(root, "source");
    fs.mkdirSync(source);
    writeLocalSkillPackage(source, { name: "alpha" });
    writeLocalSkillPackage(source, { name: "beta" });
    writeLocalSkillPackage(source, { name: "gamma" });
    const git = (args: ReadonlyArray<string>): string =>
      execFileSync(
        "git",
        ["-c", "user.name=AXM Test", "-c", "user.email=test@example.invalid", ...args],
        { cwd: source, encoding: "utf8" },
      ).trim();
    git(["init", "--quiet", "--initial-branch=main"]);
    git(["add", "."]);
    git(["commit", "--quiet", "-m", "main"]);
    const revision = (ref: string) => ({
      commit: git(["rev-parse", ref]),
      tree: (name: string) => git(["rev-parse", `${ref}:vendor/${name}`]),
    });
    const main = revision("main");
    git(["tag", "v1.0.0"]);
    git(["checkout", "--quiet", "-b", "other"]);
    writeLocalSkillPackage(source, { name: "alpha", description: "Changed alpha." });
    git(["add", "."]);
    git(["commit", "--quiet", "-m", "other"]);
    const other = revision("other");
    git(["checkout", "--quiet", "main"]);
    const served = await serveBareRepository({ root, source, name: "extensions" });
    return {
      url: served.url,
      main,
      other,
      cleanup: () => {
        served.stop();
        fs.rmSync(root, { recursive: true, force: true });
      },
    };
  }),
  (repository) => Effect.sync(repository.cleanup),
);

type ServedSkillRepository = Effect.Success<typeof serveSkillRepository>;

interface AcceptedGitSkill {
  readonly name: "alpha" | "beta" | "gamma";
  readonly revision?: string;
  readonly resolvedFrom: "main" | "other";
}

const acceptedEntry = (repository: ServedSkillRepository, accepted: AcceptedGitSkill) => {
  const resolved = repository[accepted.resolvedFrom];
  return {
    source: {
      type: "git",
      url: new URL(repository.url),
      ...(accepted.revision === undefined ? {} : { revision: accepted.revision }),
      path: `vendor/${accepted.name}`,
    },
    identity: { owner: decodeHandleSync("@acme"), name: decodeExtensionNameSync(accepted.name) },
    resolved: { commit: resolved.commit, tree: resolved.tree(accepted.name) },
    treeIntegrity,
  } satisfies LockEntry;
};

/**
 * Assess the accepted Git skills against the served repository through the
 * Git transport. No acquisition provider is supplied.
 */
const assessGitSkills = (entries: Readonly<Record<string, AcceptedGitSkill>>) =>
  Effect.gen(function* () {
    const repository = yield* serveSkillRepository;
    const filesystem = yield* FileSystem.FileSystem;
    const checkouts: string[] = [];
    const measured = FileSystem.make({
      ...filesystem,
      makeTempDirectory: (options) =>
        filesystem.makeTempDirectory(options).pipe(
          Effect.tap((directory) =>
            Effect.sync(() => {
              if (options?.prefix === "axm-source-discovery-") checkouts.push(directory);
            }),
          ),
        ),
    });
    const workspace = WorkspaceReadTest({
      baseDir: "/tmp",
      runtimeDir: "/tmp/.axm",
      settings: { agents: ["claude-code"] },
    });
    const items = Object.entries(entries).map(([name, accepted]): InventoryEntry => ({
      item: {
        scope: "project",
        type: "skill",
        name,
        management: "direct",
        installed: true,
        enabled: true,
        configuredAgents: [],
        observedAgents: [],
        origins: [],
        paths: [],
        agentOutputStatuses: [],
      },
      record: acceptedEntry(repository, accepted),
    }));
    const assessed = yield* assessExtensionListItems(items, "outdated").pipe(
      Effect.provideService(FileSystem.FileSystem, measured),
      Effect.provide(Layer.mergeAll(workspace, RegistryClientFactoryTest(OfflineHttpClient))),
    );
    return {
      checkouts: checkouts.length,
      states: Object.fromEntries(
        assessed.map(({ item, assessment }) => [
          item.name,
          !("reason" in assessment)
            ? assessment.state
            : `${assessment.state}: ${assessment.reason}`,
        ]),
      ),
    };
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer));

describe("list --outdated Git revision evidence", () => {
  it.effect("compares commits without fetching trees, even when only a sibling changed", () =>
    Effect.gen(function* () {
      const outcome = yield* assessGitSkills({
        alpha: { name: "alpha", revision: "other", resolvedFrom: "main" },
        beta: { name: "beta", revision: "other", resolvedFrom: "main" },
        gamma: { name: "gamma", revision: "main", resolvedFrom: "main" },
      });
      expect(outcome.states).toEqual({ alpha: "changed", beta: "changed", gamma: "current" });
      expect(outcome.checkouts).toBe(0);
    }),
  );

  it.effect("separates an unadvertised branch from pinned and default selections", () =>
    Effect.gen(function* () {
      const outcome = yield* assessGitSkills({
        alpha: { name: "alpha", revision: "missing", resolvedFrom: "main" },
        beta: { name: "beta", revision: "v1.0.0", resolvedFrom: "main" },
        gamma: { name: "gamma", resolvedFrom: "main" },
      });
      expect(outcome.states["beta"]).toMatch(/^not-applicable:/);
      expect(outcome.states["gamma"]).toBe("current");
      expect(outcome.states["alpha"]).toMatch(/^unknown: /);
      expect(outcome.checkouts).toBe(0);
    }),
  );
});
