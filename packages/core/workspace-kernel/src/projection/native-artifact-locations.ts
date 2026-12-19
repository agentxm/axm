/** Reader and policy facts for native artifacts whose writer established ownership. */
import { UNIVERSAL_SKILLS_DIR } from "@agentxm/extension-model/unstable/extensions/universal-skills-dir";
import * as Effect from "effect/Effect";
import * as Path from "effect/Path";
import * as Option from "effect/Option";
import type { CodingAgent } from "../agent-adapters/index.js";
import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import {
  resolveNativeEntry,
  captureNativeLocationSet,
  readCopiedDirectory,
  combineNativeLocationOutcomes,
  type NativeLocationSet,
  type ResolvedNativeReadLocation,
  type NativeLocationOutcome,
} from "../locations/index.js";

interface NativeArtifactReader {
  readonly agentId: string;
  readonly kind: "skill" | "subagent";
  readonly location: ResolvedNativeReadLocation;
}

/** Capture reader recipes once; physical identity belongs to the read-phase set. */
const nativeArtifactReaders = (args: {
  readonly workspaceRoot: string;
  readonly scope: WorkspaceScope;
  readonly agents: ReadonlyArray<CodingAgent>;
  readonly kinds: ReadonlyArray<"skill" | "subagent">;
}) =>
  Effect.forEach(args.agents, (agent) =>
    Effect.forEach([...new Set(args.kinds)], (kind) =>
      agent
        .resolveNativeReadLocations({ workspaceRoot: args.workspaceRoot, scope: args.scope, kind })
        .pipe(
          Effect.map((locations) =>
            locations.map((location): NativeArtifactReader => ({
              agentId: agent.id,
              kind,
              location,
            })),
          ),
        ),
    ).pipe(Effect.map((readers) => readers.flat())),
  ).pipe(Effect.map((readers) => readers.flat()));

/** The referents a capture resolves so the readers, shared policy and sources can be located. */
const nativeArtifactReferents = (
  path: Path.Path,
  args: {
    readonly workspaceRoot: string;
    readonly sharedSkillPolicy: boolean;
    readonly readers: ReadonlyArray<NativeArtifactReader>;
    readonly sourcePaths: ReadonlyArray<string>;
  },
) => [
  ...args.readers.map((reader) => reader.location.path),
  ...(args.sharedSkillPolicy ? [path.join(args.workspaceRoot, UNIVERSAL_SKILLS_DIR)] : []),
  ...args.sourcePaths,
];

/**
 * The reader recipes for `kinds` and one location set over `entries` and those
 * readers' referents: what `nativeArtifactLocationOutcomes` captures for
 * targets at those entries. A caller that classifies its targets one call at a
 * time passes both to each call, and only while the read phase it captured in
 * holds.
 */
export const captureNativeArtifactLocations = (args: {
  readonly workspaceRoot: string;
  readonly scope: WorkspaceScope;
  readonly agents: ReadonlyArray<CodingAgent>;
  readonly kinds: ReadonlyArray<"skill" | "subagent">;
  readonly sharedSkillPolicy: boolean;
  readonly entries: ReadonlyArray<string>;
}) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const readers = Object.freeze(yield* nativeArtifactReaders(args));
    const locationSet = yield* captureNativeLocationSet({
      workspaceRoot: args.workspaceRoot,
      entries: args.entries.map((entry) => path.resolve(args.workspaceRoot, entry)),
      referents: nativeArtifactReferents(path, { ...args, readers, sourcePaths: [] }),
    });
    return { readers, locationSet };
  });

/**
 * Derive the observed locations and reader availability for a native artifact in the selected
 * scope.
 */
export const nativeArtifactLocationOutcomes = (args: {
  readonly workspaceRoot: string;
  readonly scope: WorkspaceScope;
  readonly agents: ReadonlyArray<CodingAgent>;
  readonly configuredAgentIds: ReadonlySet<string>;
  readonly sharedSkillPolicy: boolean;
  readonly readers?: ReadonlyArray<NativeArtifactReader>;
  readonly locationSet?: NativeLocationSet;
  readonly targets: ReadonlyArray<{
    readonly path: string;
    readonly kind: "skill" | "subagent";
    readonly state: NativeLocationOutcome["state"];
    readonly sourcePath?: string;
    /**
     * Whether a copy receipt read of `directory`, made by the caller within its
     * own read-only work just before this capture, found a valid receipt. It
     * stands in for this capture's receipt read only when `directory` is the
     * entry the capture resolves; otherwise the capture reads the receipt itself.
     */
    readonly copyReceipt?: { readonly directory: string; readonly present: boolean };
    readonly ownerObservation?: Pick<
      NativeLocationOutcome,
      "ownership" | "proof" | "mechanism" | "reason"
    >;
  }>;
}) =>
  Effect.gen(function* () {
    if (args.targets.length === 0) return [];
    const path = yield* Path.Path;
    const declaredReaders =
      args.readers ??
      (yield* nativeArtifactReaders({
        ...args,
        kinds: args.targets.map((target) => target.kind),
      }));
    const locations =
      args.locationSet ??
      (yield* captureNativeLocationSet({
        workspaceRoot: args.workspaceRoot,
        entries: args.targets.map((target) => path.resolve(args.workspaceRoot, target.path)),
        referents: nativeArtifactReferents(path, {
          workspaceRoot: args.workspaceRoot,
          sharedSkillPolicy: args.sharedSkillPolicy,
          readers: declaredReaders,
          sourcePaths: args.targets.flatMap((target) =>
            target.sourcePath === undefined ? [] : [target.sourcePath],
          ),
        }),
      }));
    const shared = args.sharedSkillPolicy
      ? yield* locations.referent(path.join(args.workspaceRoot, UNIVERSAL_SKILLS_DIR))
      : undefined;
    const readers = yield* Effect.forEach(declaredReaders, (reader) =>
      locations.referent(reader.location.path).pipe(
        Effect.option,
        Effect.map((physical) => Option.map(physical, (physical) => ({ ...reader, physical }))),
      ),
    ).pipe(
      Effect.map((readers) =>
        readers.flatMap((reader) => (Option.isSome(reader) ? [reader.value] : [])),
      ),
    );
    const stateRank = (state: NativeLocationOutcome["state"]) =>
      state === "created" ? 2 : state === "updated" ? 1 : 0;
    const outcomes = yield* Effect.forEach(
      [...args.targets].sort((left, right) => stateRank(left.state) - stateRank(right.state)),
      (target) =>
        Effect.gen(function* () {
          const lexical = path.resolve(args.workspaceRoot, target.path);
          const address = yield* locations.entry(lexical);
          const physical =
            target.kind === "skill"
              ? address.entryPath
              : (address.referentPath ?? address.entryPath);
          const parent = path.dirname(physical);
          const claimants = readers.filter(
            (reader) =>
              reader.kind === target.kind &&
              (reader.location.declaration.shape === "file"
                ? reader.physical === physical
                : reader.physical === parent),
          );
          const potentialReaders = [...new Set(claimants.map((reader) => reader.agentId))].sort();
          const aliases = [
            ...new Set([
              lexical,
              ...claimants.map((reader) =>
                reader.location.declaration.shape === "file"
                  ? reader.location.path
                  : path.join(reader.location.path, path.basename(lexical)),
              ),
            ]),
          ].sort();
          const receiptPresent =
            target.ownerObservation === undefined &&
            target.kind === "skill" &&
            address.kind === "directory"
              ? target.copyReceipt !== undefined && target.copyReceipt.directory === physical
                ? target.copyReceipt.present
                : Option.isSome(yield* readCopiedDirectory(physical))
              : false;
          const source =
            target.sourcePath === undefined
              ? undefined
              : yield* locations.referent(target.sourcePath);
          const sourceCoincidence = source === address.entryPath;
          const mechanism =
            target.kind === "subagent"
              ? "generated-file"
              : address.kind === "symlink"
                ? "symlink"
                : receiptPresent
                  ? "copied-directory"
                  : undefined;
          const ownership =
            address.kind === "absent"
              ? "absent"
              : mechanism !== undefined || sourceCoincidence
                ? "owned"
                : "unverified";
          return {
            scope: args.scope,
            address: { kind: target.kind === "skill" ? "entry" : "file", path: physical },
            aliases,
            configuredConsumers: potentialReaders.filter((id) => args.configuredAgentIds.has(id)),
            potentialReaders,
            policyReasons:
              args.sharedSkillPolicy && target.kind === "skill" && parent === shared
                ? ["workspace-shared-skills"]
                : [],
            ownership,
            ...(ownership === "owned" && target.ownerObservation === undefined
              ? {
                  proof: sourceCoincidence
                    ? "canonical-source-coincidence"
                    : mechanism === "symlink"
                      ? "exact-canonical-source-link"
                      : mechanism === "copied-directory"
                        ? "bounded-copy-receipt"
                        : "declared-native-path",
                }
              : {}),
            ...(mechanism === undefined || target.ownerObservation !== undefined
              ? {}
              : { mechanism }),
            ...target.ownerObservation,
            state: target.state,
            availability: potentialReaders.map((agentId) => ({
              agentId,
              state: "unverified",
              reason:
                "The catalog declares this reader; native runtime path selection was not inspected.",
            })),
          } satisfies NativeLocationOutcome;
        }),
    );
    return combineNativeLocationOutcomes(outcomes);
  });

/** Recheck withdrawn artifacts: bounded retirement can leave user-owned contents. */
export const retiredNativeArtifactLocationOutcomes = (
  previous: ReadonlyArray<NativeLocationOutcome>,
) =>
  Effect.forEach(previous, (before) =>
    Effect.gen(function* () {
      const current = yield* resolveNativeEntry(before.address.path);
      const { proof: _proof, ...facts } = before;
      if (current.kind === "absent")
        return {
          ...facts,
          ownership: "absent",
          state: "removed",
        } satisfies NativeLocationOutcome;
      const receipt =
        before.mechanism === "copied-directory" && current.kind === "directory"
          ? yield* readCopiedDirectory(before.address.path)
          : Option.none();
      if (Option.isSome(receipt))
        return {
          ...facts,
          ownership: "unverified",
          state: "retained",
          reason: "A copied projection remains; its accepted ownership must be checked again.",
        } satisfies NativeLocationOutcome;
      return {
        ...facts,
        ownership:
          before.mechanism === "copied-directory" && current.kind === "directory"
            ? "unowned"
            : "unverified",
        state: "retained",
        reason:
          before.mechanism === "copied-directory" && current.kind === "directory"
            ? "Owned copied contents were withdrawn; user additions or modified entries remain."
            : "The native entry remains and its current ownership was not verified.",
      } satisfies NativeLocationOutcome;
    }),
  );
