/**
 * A repeat install naming several extensions from one source restores each
 * accepted package whose canonical tree is missing. Packages accepted from one
 * digest-pinned HTTP artifact share its retrieval within one request, yet each
 * still checks its own accepted digest.
 */
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import { zipSync } from "fflate";
import { RegistryClientFactory } from "@agentxm/registry-client";
import { decodeExtensionNameSync } from "@agentxm/extension-model/unstable/extensions";
import {
  LOCKFILE_VERSION,
  TreeIntegritySchema,
  UNCONSTRAINED_DESIRED_NODE,
  type DesiredExtensionNode,
  type LockEntry,
} from "@agentxm/workspace-kernel/workspace-state";
import { WorkspaceReadTest } from "@agentxm/workspace-kernel/workspace-state/testing";
import { CodingAgentRepositoryLive } from "@agentxm/workspace-kernel/projection/live";
import {
  ArtifactHttpClient,
  httpArtifactDigest,
  resolveSource,
} from "@agentxm/workspace-kernel/sources";
import {
  SourceHostProvidersLive,
  WorkspaceCatalogLive,
} from "@agentxm/workspace-kernel/sources/live";
import {
  AxmSkillCandidateGateLive,
  RegistryResolutionPolicyLive,
} from "@agentxm/workspace-kernel/resolution/live";
import { acceptedInstallRequestRefs } from "./accepted-request.js";

const treeIntegrity = Schema.decodeUnknownSync(TreeIntegritySchema)(
  `sha256-tree-v2:${"0".repeat(64)}`,
);

const RegistryClientFactoryUnused = Layer.succeed(RegistryClientFactory, {
  authorityContext: () => Effect.die("Unexpected Registry authority lookup"),
  withReadPhase: (effect) => effect,
  invalidateReadPhase: Effect.void,
  observeReadySelections: () => Effect.void,
  resumeReadPhase: Effect.void,
  forEndpoint: () => Effect.die("Unexpected Registry client"),
  lifecycle: () => Effect.die("Unexpected Registry lifecycle"),
  wire: () => Effect.die("Unexpected Registry authentication"),
});

/** A settings row for `name` configured from `source`, with no canonical copy. */
const desiredSkill = (name: string, source: string): DesiredExtensionNode => ({
  type: "skill",
  name,
  identity: { authority: "git", locator: source, fqn: `@acme/skills/${name}` },
  source,
  enabled: true,
  constraint: UNCONSTRAINED_DESIRED_NODE,
  origins: [{ type: "settings", source, enabled: true }],
});

/**
 * Restore `names` from `source` through the live source providers over the
 * accepted `entries`, recording the artifact requests the restoration makes.
 * Each artifact URL serves its bodies in request order, repeating the last one.
 */
const restore = (args: {
  readonly source: string;
  readonly names: ReadonlyArray<string>;
  readonly entries: Readonly<Record<string, LockEntry>>;
  readonly artifacts: Readonly<Record<string, ReadonlyArray<Uint8Array>>>;
}) =>
  Effect.gen(function* () {
    const workspaceRoot = yield* (yield* FileSystem.FileSystem).makeTempDirectoryScoped({
      prefix: "axm-accepted-request-",
    });
    const requests: Array<string> = [];
    const artifactClient = HttpClient.make((request) =>
      Effect.sync(() => {
        const served = requests.filter((url) => url === request.url).length;
        requests.push(request.url);
        const bodies = Object.entries(args.artifacts).find(([url]) => url === request.url)?.[1];
        const body = bodies?.[Math.min(served, bodies.length - 1)];
        return HttpClientResponse.fromWeb(
          request,
          body === undefined ? new Response("missing", { status: 404 }) : new Response(body),
        );
      }),
    );
    const workspace = WorkspaceCatalogLive.pipe(
      Layer.provideMerge(CodingAgentRepositoryLive),
      Layer.provideMerge(
        WorkspaceReadTest({
          baseDir: workspaceRoot,
          settings: { agents: ["claude-code"] },
          lockfile: { lockfileVersion: LOCKFILE_VERSION, skills: { ...args.entries } },
          graph: {
            nodes: args.names.map((name) => desiredSkill(name, args.source)),
            mcpSourceClosures: [],
            problems: [],
            packMembership: [],
          },
        }),
      ),
      Layer.provideMerge(RegistryClientFactoryUnused),
      Layer.provide(NodeServices.layer),
    );
    const sources = SourceHostProvidersLive.pipe(
      Layer.provide(
        Layer.mergeAll(
          workspace,
          AxmSkillCandidateGateLive,
          RegistryResolutionPolicyLive,
          Layer.succeed(ArtifactHttpClient, artifactClient),
          NodeServices.layer,
        ),
      ),
    );
    const outcome = yield* Effect.scoped(
      Effect.gen(function* () {
        const source = yield* resolveSource(args.source, { expectedType: "skill" });
        requests.length = 0;
        const refs = yield* acceptedInstallRequestRefs({
          type: "skill",
          source,
          names: args.names,
          versionRange: Option.none(),
        });
        return refs.map((ref) => ref.name);
      }),
    ).pipe(Effect.result, Effect.provide(Layer.mergeAll(workspace, sources, NodeServices.layer)));
    return { outcome, requests: [...requests] };
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer));

describe("repeat install restoring accepted packages", () => {
  const skillFile = (name: string, description = `The ${name} skill`) =>
    new TextEncoder().encode(`---\nname: ${name}\ndescription: ${description}\n---\n`);
  const artifactUrl = "https://example.test/skills.zip";
  /** A lock entry accepting `name` at its own path inside the archive with `bytes`. */
  const httpEntry = (name: string, bytes: Uint8Array): LockEntry => ({
    source: {
      type: "http",
      url: new URL(artifactUrl),
      kind: "archive",
      path: name,
      portable: true,
    },
    identity: { name: decodeExtensionNameSync(name) },
    resolved: { format: "zip", url: new URL(artifactUrl), digest: httpArtifactDigest(bytes) },
    treeIntegrity,
  });

  it.effect("refuses the package whose own accepted digest its download does not match", () =>
    Effect.gen(function* () {
      const first = zipSync({
        "alpha/SKILL.md": skillFile("alpha"),
        "beta/SKILL.md": skillFile("beta"),
      });
      const accepted = zipSync({
        "alpha/SKILL.md": skillFile("alpha"),
        "beta/SKILL.md": skillFile("beta", "Accepted beta."),
      });
      const outcome = yield* restore({
        source: artifactUrl,
        names: ["alpha", "beta"],
        entries: { alpha: httpEntry("alpha", first), beta: httpEntry("beta", accepted) },
        artifacts: { [artifactUrl]: [first] },
      });

      expect(outcome.outcome).toMatchObject({
        _tag: "Failure",
        failure: {
          detail: expect.stringContaining(
            "Cannot restore accepted skill beta: its recorded source content is unavailable",
          ),
        },
      });
      expect(outcome.requests).toStrictEqual([artifactUrl, artifactUrl]);
    }),
  );
});
