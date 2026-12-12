import { writeFilePreservingIdentity } from "@agentxm/host-primitives";
/** One physically resolved hook container, edited only under exact selected-scope authority. */
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import {
  assertNativeMutationWithinRoots,
  readSelectedFileText,
  readNativeTextUnderWriteLock,
  nativeAuthorityRoots,
  noPhysicalOverlapWith,
  type NativeLocationOutcome,
  type NativeDirectoryInputs,
} from "../../locations/index.js";
import { HookConfigInvalid, HookIoFailed } from "../errors.js";
import { NativeWriteAuthority, prepareNativeFileWrite } from "../native-write-authority.js";
import { preflightNativeConfigReaders } from "../native-config-readers.js";
import {
  withNativeConfigObservationView,
  withNativeConfigPublicationView,
} from "../native-config-syntax.js";
import {
  declaredHookUnits,
  planHooksJson,
  selectDeclaredHookGroups,
  updateHooksJson,
  type HookNativeDeclaration,
} from "./managed-groups.js";
import { readFileStringIfPresent } from "@agentxm/host-primitives";

export interface NativeHookConfigArgs {
  readonly workspaceRoot: string;
  readonly nativeDirectoryInputs: NativeDirectoryInputs;
  readonly ownerRoot: string;
  readonly scope: "project" | "user";
  readonly path: string;
  readonly aliases: ReadonlyArray<string>;
  readonly consumers: ReadonlyArray<string>;
  readonly configuredAgentIds?: ReadonlyArray<string>;
  readonly settingsKey: string;
  readonly format: "json" | "jsonc";
  readonly configVersion?: 1;
  readonly rendered: Readonly<Record<string, unknown>>;
  readonly declarations: ReadonlyArray<HookNativeDeclaration>;
  readonly dryRun?: boolean;
}

/**
 * Reconcile a hook document under native authority and report its location outcome. Invalid
 * settings or failed native writes fail the operation.
 */
export const reconcileNativeHookConfig = (args: NativeHookConfigArgs) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const authority = yield* NativeWriteAuthority;
    const path = yield* Path.Path;
    const roots = nativeAuthorityRoots(
      path,
      { workspaceRoot: args.workspaceRoot, scope: args.scope },
      args.nativeDirectoryInputs,
    );
    const { address } = yield* assertNativeMutationWithinRoots(
      roots,
      args.path,
      "content",
      args.ownerRoot,
    );
    const physical = address.referentPath ?? address.entryPath;
    const run = Effect.gen(function* () {
      // Each distinct spelling is admitted once per run. A dry run has no lock
      // between the admission above and this run, so that admission stands for
      // its own spelling; a locked apply admits it again under the lock.
      const spellings = [...new Set([args.path, ...args.aliases])].filter(
        (alias) => args.dryRun !== true || alias !== args.path,
      );
      let selectedAddress = args.dryRun === true ? address : undefined;
      for (const alias of spellings) {
        const { address: resolved } = yield* assertNativeMutationWithinRoots(
          roots,
          alias,
          "content",
          args.ownerRoot,
        );
        if ((resolved.referentPath ?? resolved.entryPath) !== physical)
          return yield* new HookConfigInvalid({ detail: "Hook alias changed after planning" });
        if (resolved.lexicalPath === physical) selectedAddress = resolved;
      }
      const assertNoOverlapWithTarget = yield* noPhysicalOverlapWith(physical, selectedAddress);
      for (const source of args.declarations) {
        if (!path.isAbsolute(source.root))
          return yield* new HookConfigInvalid({
            detail: "Hook declaration requires an absolute canonical package root",
          });
        if (source.scope !== args.scope)
          return yield* new HookConfigInvalid({
            detail: "Hook declaration scope does not match its native target",
          });
        yield* assertNoOverlapWithTarget(path.resolve(args.workspaceRoot, source.root));
      }
      const read = (readFileString: FileSystem.FileSystem["readFileString"]) =>
        readFileStringIfPresent({ readFileString }, physical).pipe(
          Effect.mapError(
            (cause) =>
              new HookIoFailed({ detail: `Cannot read hooks configuration: ${physical}`, cause }),
          ),
        );
      const before = yield* read((file) =>
        args.dryRun === true
          ? readSelectedFileText(fs, file)
          : readNativeTextUnderWriteLock(fs, file),
      );
      const raw = Option.getOrElse(before, () => "");
      // Whole-file parsing and complete desired content are validated before any unit writes.
      const { planned, registrations, needsNoEdits } = yield* planHooksJson({
        configPath: physical,
        settingsKey: args.settingsKey,
        raw,
        renderedHooks: args.rendered,
        declarations: args.declarations,
        format: args.format,
        configVersion: args.configVersion,
      });
      const readers = yield* preflightNativeConfigReaders({
        workspaceRoot: args.workspaceRoot,
        scope: args.scope,
        physicalPath: physical,
        nativeDirectoryInputs: args.nativeDirectoryInputs,
        configuredAgentIds: args.configuredAgentIds ?? args.consumers,
        writerFormat: args.format,
        raw,
        proposedRaw: planned,
      }).pipe(
        Effect.mapError(
          (cause) =>
            new HookConfigInvalid({
              detail: `Native readers cannot share Hook configuration: ${physical}`,
              cause,
            }),
        ),
      );
      const declaredNames = declaredHookUnits(registrations, args.declarations).map(
        (unit) => unit.name,
      );
      const foreignOnly = declaredNames.length === 0 && registrations !== undefined;
      const expectedNames: string[] = [];
      const observedNames: string[] = [];
      for (const owner of args.declarations) {
        const desired = selectDeclaredHookGroups(args.rendered, [owner]);
        if (Object.keys(desired).length === 0) continue;
        expectedNames.push(owner.name);
        if (args.dryRun !== true || !declaredNames.includes(owner.name)) continue;
        if (
          needsNoEdits(owner, desired) ||
          (yield* updateHooksJson({
            configPath: physical,
            settingsKey: args.settingsKey,
            raw,
            renderedHooks: desired,
            declarations: [owner],
            format: args.format,
            configVersion: args.configVersion,
          })) === raw
        ) {
          observedNames.push(owner.name);
        }
      }
      let current = before;
      if (args.dryRun !== true && planned !== raw) {
        yield* prepareNativeFileWrite(authority, physical, before);
        yield* writeFilePreservingIdentity(fs, {
          targetPath: physical,
          content: planned,
          onPublished: (publication) =>
            authority.record(
              { path: physical, change: Option.isNone(before) ? "created" : "modified" },
              publication,
            ),
          mapError: (cause) =>
            new HookIoFailed({ detail: `Cannot write hooks configuration: ${physical}`, cause }),
        });
        current = yield* read(fs.readFileString);
        if (Option.getOrElse(current, () => "") !== planned)
          return yield* new HookConfigInvalid({
            detail: `Hook configuration failed readback: ${physical}`,
          });
      }
      const changed = planned !== raw;
      const [firstRoot, ...otherRoots] = [
        ...new Set(args.declarations.map(({ root }) => root)),
      ].sort();
      const selected = firstRoot !== undefined;
      const finalPresent = args.dryRun === true ? expectedNames.length > 0 : Option.isSome(current);
      return {
        changed,
        observedNames,
        declaredNames,
        expectedNames,
        nativeLocation: {
          scope: args.scope,
          address:
            firstRoot === undefined
              ? { kind: "key-path", path: physical, keys: [args.settingsKey] }
              : {
                  kind: "hook-registrations",
                  path: physical,
                  settingsKey: args.settingsKey,
                  scriptRoots: [firstRoot, ...otherRoots],
                },
          aliases: [...new Set([...args.aliases, ...readers.map(({ alias }) => alias)])].sort(),
          configuredConsumers: [...args.consumers].sort(),
          potentialReaders: [
            ...new Set(
              readers.filter((reader) => !reader.configured).map(({ agentId }) => agentId),
            ),
          ].sort(),
          policyReasons: [],
          ownership: selected ? "declared" : foreignOnly ? "unowned" : "absent",
          ...(selected ? { proof: "effective-native-declaration" } : {}),
          state: !changed
            ? expectedNames.length > 0
              ? "unchanged"
              : foreignOnly
                ? "retained"
                : "absent"
            : expectedNames.length === 0
              ? "removed"
              : Option.isNone(before)
                ? "created"
                : "updated",
          mechanism: "structured-entry",
          availability: args.consumers.map((agentId) => ({
            agentId,
            state:
              expectedNames.length > 0 && (args.dryRun === true || finalPresent)
                ? "unverified"
                : "unavailable",
            reason:
              "Native Hook readback verifies content; running-agent configuration selection is not observed.",
          })),
        } satisfies NativeLocationOutcome,
      };
    });
    return yield* args.dryRun === true
      ? withNativeConfigObservationView(run)
      : authority.withExclusiveWrite(physical, withNativeConfigPublicationView(run));
  });
