/**
 * The content one external execution review reads over real temporary
 * packages: an acquired tree replaces the accepted canonical tree as the
 * reviewed content, and a package that cannot be fetched fails the review.
 *
 * The Registry transport is substituted at its service seam; tree hashing,
 * manifest reads and the accepted canonical layout use the real filesystem.
 */
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import {
  decodeExtensionNameSync,
  decodeHandleSync,
} from "@agentxm/extension-model/unstable/extensions";
import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import { decodeVersionSync } from "@agentxm/extension-model/unstable/version-constraints";
import {
  HooksLockMapSchema,
  SettingsSchema,
  UNCONSTRAINED_DESIRED_NODE,
  acceptedLockedCanonicalPath,
  computeMaterializedTreeIntegrity,
  type DesiredStateGraph,
  type Lockfile,
  type TreeIntegrity,
} from "../../workspace-state/index.js";
import { TEST_TREE_INTEGRITY, WorkspaceReadTest } from "../../workspace-state/testing.js";
import type { Plan } from "../../operations/index.js";
import { AcquiredContent, sourceRefContentKey } from "../../acquisition/index.js";
import { SourceNotResolvable } from "../../sources/index.js";
import { SourceHostProvidersTest } from "../../sources/testing.js";
import { executionExposureRisks } from "./execution-exposure.js";

const integrity = `sha512-${"A".repeat(86)}==`;
const endpoint = "https://registry.example.test";

const manifest = {
  owner: "@acme",
  type: "hook",
  name: "audit",
  version: "1.0.0",
  configuration: { token: { type: "string", secret: true } },
  bindings: { stop: { event: "native", effects: [], coverage: "matched", onFailure: "host" } },
  implementations: [
    {
      id: "claude",
      protocol: "claude-code",
      bindings: [
        {
          id: "stop",
          event: "Stop",
          handler: { type: "command", runtime: "bash", entrypoint: "src/hook.sh" },
        },
      ],
    },
  ],
} as const;

const writePackage = (root: string) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    yield* fs.makeDirectory(`${root}/src`, { recursive: true });
    yield* fs.writeFileString(`${root}/hook.json`, JSON.stringify(manifest));
    yield* fs.writeFileString(`${root}/src/hook.sh`, "echo audit\n");
  });

const name = decodeExtensionNameSync("audit");

const registryRef: ExtensionRef = {
  type: "hook",
  hook: { name },
  refType: "registry",
  source: {
    type: "registry",
    name: "agentxm",
    location: decodeRegistryEndpointSync(endpoint),
    owner: Option.none(),
  },
  owner: decodeHandleSync("@acme"),
  publisherBindingId: "hbnd_audit",
  name,
  version: decodeVersionSync("1.0.0"),
  integrity: Option.some(integrity),
  packages: [],
};

/** Accepted state for the Hook when `accepted`, recording `tree` as its integrity. */
const lockfileFor = (accepted: boolean, tree: TreeIntegrity): Lockfile => ({
  lockfileVersion: 1,
  skills: {},
  ...(accepted
    ? {
        hooks: Schema.decodeUnknownSync(HooksLockMapSchema)({
          audit: {
            source: { type: "registry", url: endpoint },
            identity: { owner: "@acme", name: "audit" },
            resolved: { version: "1.0.0", integrity, publisherBindingId: "hbnd_audit" },
            treeIntegrity: tree,
          },
        }),
      }
    : {}),
});

const graph: DesiredStateGraph = {
  nodes: [
    {
      type: "hook",
      name: "audit",
      identity: { authority: "path", locator: "unused" },
      source: "unused",
      enabled: true,
      constraint: UNCONSTRAINED_DESIRED_NODE,
      origins: [],
    },
  ],
  mcpSourceClosures: [],
  problems: [],
  packMembership: [],
};

interface ReviewFixture {
  /** The accepted canonical tree matches the recorded integrity. */
  readonly accepted?: boolean;
  /** The transition holds an acquired on-disk tree, with other bytes, for the Registry package. */
  readonly acquired?: boolean;
  readonly fetchFails?: boolean;
}

/** Review one plan exposing the Registry Hook with a changed secret reference. */
const review = (fixture: ReviewFixture) =>
  Effect.gen(function* () {
    const native = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const directory = yield* native.makeTempDirectoryScoped({ prefix: "axm-exposure-work-" });
    const fetched = path.join(directory, "fetched");
    yield* writePackage(fetched);
    const acquiredRoot = path.join(directory, "acquired");
    yield* writePackage(acquiredRoot);
    yield* native.writeFileString(`${acquiredRoot}/src/hook.sh`, "echo acquired\n");
    const acquiredTree = yield* computeMaterializedTreeIntegrity(acquiredRoot);
    const canonicalRoot = Option.getOrThrow(
      yield* acceptedLockedCanonicalPath({ type: "hook", name: "audit" }).pipe(
        Effect.provide(
          WorkspaceReadTest({
            baseDir: directory,
            lockfile: lockfileFor(true, TEST_TREE_INTEGRITY),
            graph,
          }),
        ),
      ),
    );
    yield* writePackage(canonicalRoot);
    const canonicalTree = yield* computeMaterializedTreeIntegrity(canonicalRoot);
    const settings = Schema.decodeUnknownSync(SettingsSchema)({
      agents: ["claude-code"],
      hooks: {
        audit: { source: "@acme/hooks/audit", configuration: { token: { env: "OLD_TOKEN" } } },
      },
    });
    const plan: Plan = {
      _tag: "Plan",
      name: "Expose",
      description: Option.none(),
      jobs: [
        {
          concurrency: 1,
          steps: [
            {
              readiness: "ready",
              label: "audit",
              exposureRefs: [registryRef],
              executionPreferences: [
                { type: "hook", name: "audit", configuration: { token: { env: "NEW_TOKEN" } } },
              ],
              artifact: {
                path: path.join(directory, ".claude/settings.json"),
                change: "updated",
                scope: "project",
                agents: ["claude-code"],
              },
              run: Effect.succeed({
                disposition: "committed" as const,
                result: "success",
                message: "unused",
              }),
            },
          ],
        },
      ],
    };
    const key = sourceRefContentKey(registryRef);
    const risks = yield* executionExposureRisks(plan).pipe(
      Effect.provide(
        Layer.mergeAll(
          WorkspaceReadTest({
            baseDir: directory,
            lockfile: lockfileFor(fixture.accepted === true, canonicalTree),
            settings,
            graph,
          }),
          SourceHostProvidersTest({
            fetch: () =>
              fixture.fetchFails === true
                ? Effect.fail(
                    new SourceNotResolvable({
                      category: "not_found",
                      detail: "The package is unavailable.",
                    }),
                  )
                : Effect.succeed({ directory: fetched }),
          }),
          fixture.acquired === true
            ? Layer.succeed(AcquiredContent, {
                requestedKeys: new Set([key]),
                filesByKey: new Map([[key, { directory: acquiredRoot }]]),
                failuresByKey: new Map(),
              })
            : Layer.empty,
        ),
      ),
      Effect.result,
    );
    return {
      risks,
      changes: risks._tag === "Success" ? (risks.success[0]?.executionChanges ?? []) : [],
      canonicalTree,
      acquiredTree,
    };
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer));

describe("Reviewed external execution content", () => {
  it.effect("an acquired tree for the ref is reviewed instead of the accepted canonical tree", () =>
    Effect.gen(function* () {
      const result = yield* review({ accepted: true, acquired: true });
      expect(result.acquiredTree).not.toBe(result.canonicalTree);
      expect(result.changes).toHaveLength(1);
      expect(result.changes[0]?.contentIdentity).toContain(result.acquiredTree);
    }),
  );

  it.effect("a package that cannot be fetched fails the review", () =>
    Effect.gen(function* () {
      const result = yield* review({ fetchFails: true });
      expect(result.risks).toMatchObject({ _tag: "Failure", failure: { _tag: "StepFailure" } });
    }),
  );
});
