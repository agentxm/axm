import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as nodePath from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as HttpClient from "effect/http/HttpClient";
import { decodeExtensionNameSync } from "@agentxm/extension-model/unstable/extensions";
import {
  TreeIntegritySchema,
  LOCKFILE_VERSION,
  type LockEntry,
} from "@agentxm/workspace-kernel/workspace-state";
import { WorkspaceReadTest } from "@agentxm/workspace-kernel/workspace-state/testing";
import { CodingAgentRepositoryLive } from "@agentxm/workspace-kernel/projection/live";
import { ArtifactHttpClient } from "@agentxm/workspace-kernel/sources";
import {
  SourceHostProvidersLive,
  WorkspaceCatalogLive,
} from "@agentxm/workspace-kernel/sources/live";
import {
  AxmSkillCandidateGateLive,
  RegistryResolutionPolicyLive,
} from "@agentxm/workspace-kernel/resolution/live";
import { serveBareRepository } from "../../testing/git-repositories.js";
import { writeLocalSkillPackage } from "../../testing/local-packages.js";
import { decodeHandleSync } from "@agentxm/extension-model/unstable/extensions/handle";
import { OfflineHttpClient, RegistryClientFactoryTest } from "@agentxm/registry-client/testing";
import { assessExtensionListItems, type AssessedExtensionListItem } from "./assessment.js";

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
 * live source providers.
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
    const workspace = WorkspaceCatalogLive.pipe(
      Layer.provideMerge(CodingAgentRepositoryLive),
      Layer.provideMerge(
        WorkspaceReadTest({
          baseDir: "/tmp",
          runtimeDir: "/tmp/.axm",
          settings: { agents: ["claude-code"] },
          lockfile: {
            lockfileVersion: LOCKFILE_VERSION,
            skills: Object.fromEntries(
              Object.entries(entries).map(([installed, accepted]) => [
                installed,
                acceptedEntry(repository, accepted),
              ]),
            ),
          },
        }),
      ),
      Layer.provideMerge(RegistryClientFactoryTest(OfflineHttpClient)),
      Layer.provide(NodeServices.layer),
    );
    const sources = SourceHostProvidersLive.pipe(
      Layer.provide(
        Layer.mergeAll(
          workspace,
          AxmSkillCandidateGateLive,
          RegistryResolutionPolicyLive,
          Layer.succeed(
            ArtifactHttpClient,
            HttpClient.make(() => Effect.die("Unexpected HTTP artifact request")),
          ),
          Layer.succeed(FileSystem.FileSystem, measured),
          Layer.succeed(Path.Path, yield* Path.Path),
        ),
      ),
    );
    const items = Object.keys(entries).map((installed): AssessedExtensionListItem => ({
      ref: `skills/${installed}`,
      type: "skill",
      name: installed,
      management: "configured",
      installed: true,
      enabled: true,
      assessment: { state: "not-checked" },
    }));
    const assessed = yield* Effect.scoped(assessExtensionListItems(items, "outdated")).pipe(
      Effect.provideService(FileSystem.FileSystem, measured),
      Effect.provide(Layer.mergeAll(workspace, sources, FetchHttpClient.layer, NodeServices.layer)),
    );
    return {
      checkouts: checkouts.length,
      retained: checkouts.filter((directory) => fs.existsSync(directory)),
      states: Object.fromEntries(
        assessed.map((item) => [
          item.name,
          item.assessment.reason === undefined
            ? item.assessment.state
            : `${item.assessment.state}: ${item.assessment.reason}`,
        ]),
      ),
    };
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer));

describe("list --outdated Git checkouts", () => {
  it.effect("checks out each revision of one repository separately", () =>
    Effect.gen(function* () {
      const outcome = yield* assessGitSkills({
        alpha: { name: "alpha", revision: "other", resolvedFrom: "main" },
        beta: { name: "beta", revision: "main", resolvedFrom: "main" },
        gamma: { name: "gamma", revision: "main", resolvedFrom: "main" },
      });
      expect(outcome.states).toEqual({ alpha: "changed", beta: "current", gamma: "current" });
      expect(outcome.checkouts).toBe(2);
      expect(outcome.retained).toEqual([]);
    }),
  );

  it.effect("reports a failing checkout as unknown without affecting other entries", () =>
    Effect.gen(function* () {
      const outcome = yield* assessGitSkills({
        alpha: { name: "alpha", revision: "missing", resolvedFrom: "main" },
        gamma: { name: "gamma", resolvedFrom: "main" },
      });
      expect(outcome.states["gamma"]).toBe("current");
      expect(outcome.states["alpha"]).toMatch(/^unknown: /);
      expect(outcome.checkouts).toBe(2);
      expect(outcome.retained).toEqual([]);
    }),
  );
});
