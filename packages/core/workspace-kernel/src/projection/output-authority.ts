/** Exact native ownership facts derived from the selected workspace's authority. */
import * as Effect from "effect/Effect";
import { makeWorkspaceObservation, observationInputIdentity } from "../operations/index.js";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import { type HookNativeDeclaration } from "../agent-adapters/index.js";
import type { NativeRegionSource } from "./native-managed-region.js";
import {
  bundledSkillCanonicalRoot,
  computeExtensionPathsForLayout,
  extensionPathSourceFromLockEntry,
  DesiredStateReader,
  WorkspaceLocation,
  type DesiredStateGraph,
  type DesiredStateReaderService,
  type Lockfile,
  type Settings,
  type SkillLockEntry,
  type WorkspaceLayout,
} from "../workspace-state/index.js";

export interface AgentOutputAuthority {
  readonly expectedHooks: ReadonlyArray<HookNativeDeclaration>;
  readonly expectedRegions: Readonly<
    Record<"rule" | "knowledge", ReadonlyArray<NativeRegionSource>>
  >;
  readonly declaredMcpNames: ReadonlySet<string>;
  readonly expectedSkillSources: Readonly<Record<string, ReadonlyArray<string>>>;
  /** Subagent names the workspace declares; a native file of that name at a planned container is AXM's. */
  readonly expectedSubagentNames: ReadonlySet<string>;
}

/** A path's location beneath a store is never, by itself, ownership evidence. */
interface OutputAuthorityInputs {
  readonly path: Path.Path;
  readonly baseDir: string;
  readonly layout: WorkspaceLayout;
  readonly acceptedResolutions: Lockfile;
  readonly desired: Pick<DesiredStateGraph, "nodes">;
  readonly settings: Settings;
}

/**
 * Derive the authority for agent outputs from workspace settings, layout and accepted
 * resolutions.
 */
export const deriveAgentOutputAuthority = (args: OutputAuthorityInputs): AgentOutputAuthority => {
  const declaredMcpNames = new Set<string>();
  const expectedHooks: HookNativeDeclaration[] = [];
  const expectedRegions: Record<"rule" | "knowledge", NativeRegionSource[]> = {
    rule: [],
    knowledge: [],
  };
  const addRegion = (type: "rule" | "knowledge", name: string, ref: string, source: string) => {
    const root = args.path.relative(args.baseDir, source);
    if (
      !expectedRegions[type].some(
        (owner) => owner.name === name && owner.ref === ref && owner.root === root,
      )
    )
      expectedRegions[type].push({ name, ref, root, scope: args.layout.scope });
  };
  for (const [name, entry] of Object.entries(args.acceptedResolutions.rules ?? {})) {
    const paths = computeExtensionPathsForLayout(
      args.path.join,
      args.layout,
      extensionPathSourceFromLockEntry(entry),
      "rules",
      entry.identity.name,
    );
    addRegion(
      "rule",
      name,
      `${entry.identity.owner}/rules/${entry.identity.name}`,
      paths.canonicalPath,
    );
  }
  for (const [name, entry] of Object.entries(args.acceptedResolutions.knowledge ?? {})) {
    const paths = computeExtensionPathsForLayout(
      args.path.join,
      args.layout,
      extensionPathSourceFromLockEntry(entry),
      "knowledge",
      entry.identity.name,
    );
    addRegion(
      "knowledge",
      name,
      `${entry.identity.owner}/knowledge/${entry.identity.name}`,
      paths.canonicalPath,
    );
  }
  const addHook = (name: string, ref: string, source: string) => {
    const root = args.path.resolve(args.baseDir, source);
    if (
      !expectedHooks.some((hook) => hook.name === name && hook.ref === ref && hook.root === root)
    ) {
      expectedHooks.push({ name, ref, root, scope: args.layout.scope });
    }
  };
  for (const [name, entry] of Object.entries(args.acceptedResolutions.hooks ?? {})) {
    if (!args.desired.nodes.some((node) => node.type === "hook" && node.name === name)) continue;
    const paths = computeExtensionPathsForLayout(
      args.path.join,
      args.layout,
      extensionPathSourceFromLockEntry(entry),
      "hooks",
      entry.identity.name,
    );
    addHook(name, `${entry.identity.owner}/hooks/${entry.identity.name}`, paths.canonicalPath);
  }
  for (const node of args.desired.nodes) {
    if (
      (node.type === "rule" || node.type === "knowledge") &&
      node.identity.authority === "workspace" &&
      args.layout.scope === "project"
    ) {
      addRegion(
        node.type,
        node.name,
        node.identity.fqn,
        args.path.join(args.layout.authoredRoot(node.type), node.name),
      );
    }
    if (
      node.type === "hook" &&
      node.identity.authority === "workspace" &&
      args.layout.scope === "project"
    ) {
      addHook(
        node.name,
        node.identity.fqn,
        args.path.join(args.layout.authoredRoot("hook"), node.name),
      );
    }
    if (node.type === "mcp-server") declaredMcpNames.add(node.name);
  }
  return {
    expectedSkillSources: deriveSkillOutputSources({
      path: args.path,
      layout: args.layout,
      accepted: args.acceptedResolutions.skills,
      configured: args.settings.skills,
    }),
    expectedSubagentNames: declaredSubagentNames(args),
    declaredMcpNames,
    expectedHooks,
    expectedRegions,
  };
};

const declaredSubagentNames = (
  args: Pick<OutputAuthorityInputs, "layout" | "settings" | "acceptedResolutions" | "desired">,
): ReadonlySet<string> => {
  const names = new Set(Object.keys(args.acceptedResolutions.subagents ?? {}));
  if (args.layout.scope === "project") {
    for (const [name, entry] of Object.entries(args.settings.subagents ?? {})) {
      if (entry.source === "workspace") names.add(name);
    }
    for (const node of args.desired.nodes) {
      if (node.type === "subagent" && node.identity.authority === "workspace") names.add(node.name);
    }
  }
  return names;
};

/**
 * Collect accepted and workspace-authored subagent names from one desired state evaluation or
 * propagate its read failure.
 */
export const captureSubagentOutputNames = () =>
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    const layout = yield* Ref.get(location.layout);
    const evaluation = yield* (yield* DesiredStateReader).evaluate();
    return declaredSubagentNames({
      layout,
      acceptedResolutions: evaluation.inputs.acceptedResolutions,
      desired: evaluation.graph,
      settings: evaluation.inputs.settings,
    });
  });

/** A Pack route can request a Skill. Its accepted row identifies the physical
 * source after install. Only a direct workspace or bundled declaration grants
 * a second source without an accepted row, including when it is disabled. */
export const skillOutputSources = (args: {
  readonly path: Path.Path;
  readonly layout: WorkspaceLayout;
  readonly name: string;
  readonly accepted: SkillLockEntry | undefined;
  readonly configured: NonNullable<Settings["skills"]>[string] | undefined;
}): ReadonlyArray<string> => {
  const { path, layout, name, accepted, configured } = args;
  const sources = new Set<string>();
  if (accepted !== undefined)
    sources.add(
      computeExtensionPathsForLayout(
        path.join,
        layout,
        extensionPathSourceFromLockEntry(accepted),
        "skills",
        accepted.identity.name,
      ).extensionSrcPath,
    );
  if (configured?.origin === "bundled") {
    sources.add(path.join(bundledSkillCanonicalRoot(path.join, layout, name), "src"));
  } else if (configured?.source === "workspace" && layout.scope === "project") {
    sources.add(path.join(layout.authoredRoot("skill"), name, "src"));
  }
  return [...sources];
};

export const deriveSkillOutputSources = (
  args: Pick<OutputAuthorityInputs, "path" | "layout"> & {
    readonly accepted: Lockfile["skills"];
    readonly configured: Settings["skills"];
  },
  selectedName?: string,
): Readonly<Record<string, ReadonlyArray<string>>> => {
  const result: Record<string, ReadonlyArray<string>> = {};
  const configured = args.configured ?? {};
  const accepted = args.accepted;
  const names =
    selectedName === undefined
      ? new Set([...Object.keys(accepted), ...Object.keys(configured)])
      : [selectedName];
  for (const name of names) {
    const sources = skillOutputSources({
      path: args.path,
      layout: args.layout,
      name,
      accepted: accepted[name],
      configured: configured[name],
    });
    if (sources.length > 0) result[name] = sources;
  }
  return result;
};

const readOutputAuthority = makeWorkspaceObservation<AgentOutputAuthority, never>("documents");

/**
 * The output authority of `evaluation`, under the workspace's layout as it is
 * read first. A caller that already holds the current evaluation derives the
 * authority it would capture without evaluating again.
 */
export const agentOutputAuthorityFrom = <E, R>(
  evaluation: Effect.Effect<
    Effect.Success<ReturnType<DesiredStateReaderService["evaluate"]>>,
    E,
    R
  >,
) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const location = yield* WorkspaceLocation;
    const layout = yield* Ref.get(location.layout);
    const evaluated = yield* evaluation;
    const key = JSON.stringify([
      location.baseDir,
      observationInputIdentity(layout),
      observationInputIdentity(evaluated.graph),
      observationInputIdentity(evaluated.inputs.acceptedResolutions),
      observationInputIdentity(evaluated.inputs.settings),
    ]);
    return yield* readOutputAuthority(
      key,
      Effect.sync(() =>
        deriveAgentOutputAuthority({
          path,
          baseDir: location.baseDir,
          layout,
          acceptedResolutions: evaluated.inputs.acceptedResolutions,
          desired: evaluated.graph,
          settings: evaluated.inputs.settings,
        }),
      ),
    ).pipe(Effect.map((authority) => structuredClone(authority)));
  });

/** Capture before publishing a transition; retirement keeps its original authority. */
export const captureAgentOutputAuthority = () =>
  agentOutputAuthorityFrom(
    Effect.gen(function* () {
      return yield* (yield* DesiredStateReader).evaluate();
    }),
  );
