/**
 * Port for writing agent-native files under the enclosing workspace
 * transaction.
 *
 * Native writers own the file format; the workspace core owns protection and
 * durable-change accounting. A writer keeps `NativeWriteAuthority` in `R` and
 * never captures it, so the core capability that runs the transaction supplies
 * the implementation at the composition boundary.
 *
 * @experimental This API is unstable and may change without notice.
 */

import type { FilePublication } from "@agentxm/host-primitives";
import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import type * as FileSystem from "effect/FileSystem";
import type * as Path from "effect/Path";
import * as Context from "effect/Context";
import * as Option from "effect/Option";
import {
  resolveNativeEntry,
  type ContainerIdentity,
  type ContainerIdentityContext,
  type NativeContainerAdmission,
  type NativeEntryAddress,
  type ContainerReceipt,
} from "../locations/index.js";

/**
 * How one native artifact fared during a write.
 *
 * Mirrors the workspace-owned artifact-change vocabulary as plain literals so
 * the integration reports facts without importing core.
 */
export type NativeArtifactChange = "created" | "updated" | "unchanged" | "removed";

export interface NativeInsertionTarget {
  readonly path: string;
  readonly unit: string;
  readonly aliases?: ReadonlyArray<string>;
}

/** Ephemeral pre-write proof. Raw text never enters the persisted receipt. */
export interface NativeInsertionCapture {
  readonly target: NativeInsertionTarget;
  readonly context: ContainerIdentityContext;
  readonly beforeRaw: Option.Option<string>;
  readonly beforeIdentity: Option.Option<ContainerIdentity>;
  readonly anchor: Option.Option<ContainerIdentity>;
  readonly physicalPath: string;
  readonly eligible: boolean;
  readonly receipts: ReadonlyArray<ContainerReceipt>;
  readonly missingDirectories: ReadonlyArray<string>;
}

/** @public Inferred projection types name it in emitted declarations. */
export interface NativeDirectoryCapture {
  readonly target: NativeInsertionTarget;
  readonly physicalPath: string;
  readonly anchor: ContainerIdentity;
  readonly missingDirectories: ReadonlyArray<string>;
  readonly eligible: boolean;
}

type NativeInsertionResolution =
  { readonly kind: "restore-text"; readonly text: string } | { readonly kind: "remove-file" };

/** The pre-mutation preimage of a native target could not be preserved. */
export class NativeWriteRefused extends Data.TaggedError("NativeWriteRefused")<{
  readonly path: string;
  readonly cause: unknown;
}> {}

/** One durable change a native write made, reported for the operation footprint. */
export interface NativeWriteRecord {
  readonly path: string;
  readonly change: "created" | "modified" | "removed";
}

/** @public A native publication selects the artifact whose parent directories may become owned. */
export interface NativeDirectoryPreparation {
  /** The caller has already selected an occupied entry at this physical spelling. */
  readonly occupied?: NativeEntryAddress;
  readonly path: string;
  readonly unit: string | ((physicalPath: string) => string);
  readonly aliases?: ReadonlyArray<string>;
  readonly eligible: boolean;
}

/** Prepare the parents now and record only the directories proved created once the caller publishes. */
export const prepareNativeParentDirectories = (
  authority: NativeWriteAuthorityService,
  args: NativeDirectoryPreparation,
) =>
  authority.prepareParentDirectories?.(args) ??
  Effect.gen(function* () {
    const unit =
      typeof args.unit === "string"
        ? args.unit
        : args.unit(
            (yield* resolveNativeEntry(args.path).pipe(
              Effect.mapError((cause) => new NativeWriteRefused({ path: args.path, cause })),
            )).entryPath,
          );
    const capture = yield* authority.captureCreatedDirectories({ ...args, unit });
    return yield* authority
      .createParentDirectories(args.path)
      .pipe(
        Effect.map((createdDirectories) =>
          authority.recordCreatedDirectories({ capture, createdDirectories }),
        ),
      );
  });

/** Journal the selected file, then let the directory creator protect each directory it creates. */
export const prepareNativeFileWrite = (
  authority: NativeWriteAuthorityService,
  target: string,
  before: Option.Option<string>,
  entry?: NativeEntryAddress,
) =>
  authority
    .protect(target, { parents: "journaled" })
    .pipe(
      Effect.andThen(() =>
        authority.createParentDirectories(
          target,
          Option.isSome(before) ? "file" : "absent",
          Option.isSome(before) ? { text: before.value, entry } : undefined,
        ),
      ),
    );

export interface NativeWriteAuthorityService {
  readonly prepareParentDirectories?: (
    args: NativeDirectoryPreparation,
  ) => Effect.Effect<Effect.Effect<void, NativeWriteRefused>, NativeWriteRefused>;
  readonly createParentDirectories: (
    target: string,
    expectedFile?: "absent" | "file",
    selected?: { readonly text: string; readonly entry?: NativeEntryAddress | undefined },
  ) => Effect.Effect<
    ReadonlyArray<ContainerIdentity>,
    NativeWriteRefused,
    FileSystem.FileSystem | Path.Path
  >;
  readonly captureCreatedDirectories: (
    args: NativeInsertionTarget & { readonly eligible: boolean },
  ) => Effect.Effect<NativeDirectoryCapture, NativeWriteRefused>;
  readonly recordCreatedDirectories: (args: {
    readonly capture: NativeDirectoryCapture;
    readonly createdDirectories: ReadonlyArray<ContainerIdentity>;
  }) => Effect.Effect<void, NativeWriteRefused>;
  readonly retireCreatedDirectories: (
    args: NativeInsertionTarget,
  ) => Effect.Effect<void, NativeWriteRefused>;
  readonly captureInsertion: (
    args: NativeInsertionTarget & {
      readonly beforeRaw: Option.Option<string>;
      readonly eligible: boolean;
    },
  ) => Effect.Effect<NativeInsertionCapture, NativeWriteRefused>;
  readonly recordInsertion: (args: {
    readonly capture: NativeInsertionCapture;
    readonly afterRaw: string;
    readonly createdDirectories: ReadonlyArray<ContainerIdentity>;
    /** Units whose receipts on this path are forgotten in the same store update. */
    readonly forgetUnits?: ReadonlyArray<string>;
  }) => Effect.Effect<void, NativeWriteRefused>;
  readonly resolveInsertion: (
    args: NativeInsertionTarget & { readonly raw: string },
  ) => Effect.Effect<Option.Option<NativeInsertionResolution>, NativeWriteRefused>;
  readonly resolveInsertions: (
    args: Omit<NativeInsertionTarget, "unit"> & {
      readonly units: ReadonlyArray<string>;
      readonly raw: string;
    },
  ) => Effect.Effect<Option.Option<NativeInsertionResolution>, NativeWriteRefused>;
  /**
   * Resolve `units` and, when `retire.renderedEmpty` or the resolution removes
   * the file, retire it, both from one live observation of `raw`.
   */
  readonly withdrawInsertions: (
    args: Omit<NativeInsertionTarget, "unit"> & {
      readonly units: ReadonlyArray<string>;
      readonly raw: string;
      readonly retire: {
        readonly unit: string;
        /** The format owner's proof that no unowned units remain. */
        readonly empty: boolean;
        readonly renderedEmpty: boolean;
      };
    },
  ) => Effect.Effect<
    {
      readonly resolution: Option.Option<NativeInsertionResolution>;
      readonly retired: boolean;
    },
    NativeWriteRefused
  >;
  readonly forgetInsertion: (
    args: NativeInsertionTarget,
  ) => Effect.Effect<void, NativeWriteRefused>;
  readonly forgetInsertions: (
    args: Omit<NativeInsertionTarget, "unit"> & { readonly units: ReadonlyArray<string> },
  ) => Effect.Effect<void, NativeWriteRefused>;
  /** `empty` is the format owner's proof that no unowned units remain. */
  readonly retireInsertion: (
    args: NativeInsertionTarget & { readonly raw: string; readonly empty: boolean },
  ) => Effect.Effect<boolean, NativeWriteRefused>;
  /** Serialize a target's complete read/modify/write within this invocation. */
  readonly withExclusiveWrite: <A, E, R>(
    absolutePath: string,
    effect:
      | Effect.Effect<A, E, R>
      | ((admitted: NativeContainerAdmission | undefined) => Effect.Effect<A, E, R>),
  ) => Effect.Effect<A, E | NativeWriteRefused, R>;
  /**
   * Preserve the pre-mutation preimage of an absolute path. Fails before the
   * write when the preimage cannot be taken, so an unprotectable path is never
   * mutated.
   */
  readonly protect: (
    absolutePath: string,
    creation?: { readonly parents: "journaled" },
  ) => Effect.Effect<void, NativeWriteRefused>;
  /** Report one durable change for the operation footprint. */
  readonly record: (
    change: NativeWriteRecord,
    publication?: FilePublication,
  ) => Effect.Effect<void, NativeWriteRefused>;
}

export class NativeWriteAuthority extends Context.Service<
  NativeWriteAuthority,
  NativeWriteAuthorityService
>()("@agentxm/workspace-kernel/agent-adapters/native-write-authority/NativeWriteAuthority") {}
