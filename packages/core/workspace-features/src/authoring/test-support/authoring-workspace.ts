import { PlanSources, makePlanSources } from "@agentxm/workspace-kernel/planning";
import * as Effect from "effect/Effect";
import * as HttpClient from "effect/http/HttpClient";
import { ArtifactHttpClient } from "@agentxm/workspace-kernel/sources";
/**
 * A real project workspace on a temporary directory, wired to the same
 * services an authoring command runs against.
 *
 * Specifications for this feature observe what an author observes: the files
 * a creation writes, the declarations it records, and the projections agents
 * read. Nothing here stubs the feature's own decisions — the managers, the
 * projection writers, and the workspace transaction are the production ones,
 * and only the process boundary (a temporary directory, an unreachable HTTP
 * client, an unattended plan interaction) is standing in.
 *
 * @internal Test-only. Not part of the package's public API.
 */

import * as fs from "node:fs";
import {
  snapshotPath,
  withTestRegistryDefault,
} from "@agentxm/workspace-kernel/workspace-state/testing";
import * as os from "node:os";
import * as nodePath from "node:path";

import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import * as Layer from "effect/Layer";
import { WorkspaceFileWriteLocksLive } from "@agentxm/workspace-kernel/settlement/live";
import * as FetchHttpClient from "effect/http/FetchHttpClient";

import { AgentPresenceProbeLive } from "@agentxm/workspace-kernel/agent-adapters/live";
import { CredentialStoreTest } from "@agentxm/registry-access/testing";
import { RegistryClientFactoryTest, RegistryContextTest } from "@agentxm/registry-client/testing";
import {
  AxmSkillCandidateGateLive,
  RegistryResolutionPolicyLive,
} from "@agentxm/workspace-kernel/resolution/live";
import {
  SourceHostProvidersLive,
  WorkspaceCatalogLive,
} from "@agentxm/workspace-kernel/sources/live";
import { withKindManagers } from "../../testing/workspace-world.js";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { previewPlanExecution, type PlanExecution } from "@agentxm/workspace-kernel/operations";
import {
  PlanInvocationTest,
  ResolvePlanInteractionTest,
  preapprovedPlanExecution,
} from "@agentxm/workspace-kernel/planning/testing";
import {
  CodingAgentRepositoryLive,
  NativeWriteAuthorityLive,
} from "@agentxm/workspace-kernel/projection/live";
import { layer as workspaceStateLayer } from "@agentxm/workspace-kernel/workspace-state/live";

/** Settings an authoring specification seeds its workspace with. */
export interface AuthoringWorkspaceSettings {
  readonly owner?: string;
  readonly agents?: ReadonlyArray<string>;
}

export interface AuthoringWorkspace {
  /** Absolute project root the workspace is anchored to. */
  readonly root: string;
  /** Read a workspace-relative file, or `undefined` when it is absent. */
  readonly read: (relativePath: string) => string | undefined;
  /** Write a workspace-relative file, creating parents. */
  readonly write: (relativePath: string, contents: string) => void;
  /** Whether a workspace-relative path exists. */
  readonly exists: (relativePath: string) => boolean;
  /** The decoded settings document. */
  readonly settings: () => unknown;
  /** Replace the settings document wholesale. */
  readonly writeSettings: (value: unknown) => void;
  /** The lockfile text, or an empty string when there is none. */
  readonly lockfileText: () => string;
  /** Every workspace-relative path that exists under a directory, sorted. */
  readonly tree: () => ReadonlyArray<string>;
  /**
   * Byte-exact content of a subtree: workspace-relative path mapped to
   * `"directory"` or `"file:<base64>"`. Two snapshots are equal only when
   * every path and every byte is unchanged; a missing root snapshots empty.
   */
  readonly snapshot: (relativePath?: string) => Readonly<Record<string, string>>;
  readonly cleanup: () => void;
}

const walk = (root: string, directory: string): ReadonlyArray<string> => {
  const entries = fs.existsSync(directory)
    ? fs.readdirSync(directory, { withFileTypes: true })
    : [];
  return entries.flatMap((entry) => {
    const absolute = nodePath.join(directory, entry.name);
    const relative = nodePath.relative(root, absolute);
    return entry.isDirectory() ? walk(root, absolute) : [relative];
  });
};

/**
 * Create a temporary project workspace whose settings name an owner and the
 * agents it configures.
 */
export const makeAuthoringWorkspace = (
  settings: AuthoringWorkspaceSettings = {},
): AuthoringWorkspace => {
  const root = fs.realpathSync(fs.mkdtempSync(nodePath.join(os.tmpdir(), "axm-authoring-")));
  fs.writeFileSync(
    nodePath.join(root, "axm.json"),
    `${JSON.stringify(
      {
        ...(settings.owner === undefined ? {} : { owner: settings.owner }),
        agents: settings.agents ?? [],
      },
      null,
      2,
    )}\n`,
  );
  const absolute = (relativePath: string) => nodePath.join(root, relativePath);
  const snapshot = (relativePath = "."): Readonly<Record<string, string>> =>
    snapshotPath(absolute(relativePath));

  return {
    root,
    read: (relativePath) =>
      fs.existsSync(absolute(relativePath))
        ? fs.readFileSync(absolute(relativePath), "utf-8")
        : undefined,
    write: (relativePath, contents) => {
      const target = absolute(relativePath);
      fs.mkdirSync(nodePath.dirname(target), { recursive: true });
      fs.writeFileSync(target, contents);
    },
    exists: (relativePath) => fs.existsSync(absolute(relativePath)),
    settings: () => JSON.parse(fs.readFileSync(absolute("axm.json"), "utf-8")),
    writeSettings: (value) => {
      const settings =
        typeof value === "object" && value !== null ? withTestRegistryDefault(value) : value;
      fs.writeFileSync(absolute("axm.json"), `${JSON.stringify(settings, null, 2)}\n`);
    },
    lockfileText: () =>
      fs.existsSync(absolute("axm.lock")) ? fs.readFileSync(absolute("axm.lock"), "utf-8") : "",
    tree: () => [...walk(root, root)].sort(),
    snapshot,
    cleanup: () => {
      fs.rmSync(root, { recursive: true, force: true });
    },
  };
};

/**
 * Every service an authoring use case keeps in `R`, composed the way the
 * application composes them.
 */
export const authoringWorkspaceLayer = (workspace: AuthoringWorkspace) =>
  authoringWorkspaceEnvironment(workspace).layer;

/**
 * The same environment, with the plan interaction's recorded calls exposed.
 *
 * A preview must never ask a person to confirm, and an authoring use case
 * never prompts at all, so the recorded calls are evidence the specifications
 * assert on directly.
 */
export const authoringWorkspaceEnvironment = (
  workspace: AuthoringWorkspace,
  native = NativePlatformTest,
) => {
  // Nothing in a creation prompts, so the interaction records what it was
  // asked and answers without a person.
  const interaction = ResolvePlanInteractionTest();
  // Owner resolution names the signed-in handle only when it has to refuse;
  // an empty credential store and a placeholder Registry keep that lookup
  // answerable without reaching a real keychain or network.
  const identity = Layer.mergeAll(
    CredentialStoreTest(),
    RegistryContextTest("https://registry.example.com"),
  );
  const platform = Layer.provideMerge(
    WorkspaceFileWriteLocksLive,
    Layer.mergeAll(native, FetchHttpClient.layer),
  );
  const presence = Layer.provideMerge(
    AgentPresenceProbeLive,
    Layer.provideMerge(RegistryClientFactoryTest(FetchHttpClient.layer), platform),
  );
  const state = Layer.provideMerge(
    workspaceStateLayer({ scope: "project", projectRoot: decodeAbsolutePathSync(workspace.root) }),
    presence,
  );
  const agents = Layer.provideMerge(CodingAgentRepositoryLive, state);
  const projection = Layer.provideMerge(
    Layer.mergeAll(NativeWriteAuthorityLive, WorkspaceCatalogLive),
    agents,
  );
  const policy = Layer.provideMerge(
    Layer.mergeAll(
      AxmSkillCandidateGateLive,
      RegistryResolutionPolicyLive,
      Layer.succeed(
        ArtifactHttpClient,
        HttpClient.make(() => Effect.die("Unexpected HTTP artifact request")),
      ),
    ),
    projection,
  );
  const sources = Layer.provideMerge(SourceHostProvidersLive, policy);
  const managers = withKindManagers(sources);
  return {
    layer: Layer.provideMerge(
      Layer.effect(PlanSources, makePlanSources),
      Layer.mergeAll(managers, PlanInvocationTest, interaction.layer, identity),
    ),
    /** Every plan presentation and confirmation the run asked for. */
    interaction: interaction.state,
  };
};

/** An execution that previews without prompting. */
export const previewExecution: PlanExecution = previewPlanExecution;

/** An execution that applies without prompting. */
export const applyExecution: PlanExecution = preapprovedPlanExecution;
