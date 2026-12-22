/**
 * Changing the version an authored manifest declares.
 *
 * A version is one field of one manifest the workspace authors, so this use
 * case decides three things: that the named extension really is authored here,
 * what the next version is, and that nothing else in the manifest moves. The
 * write runs inside the workspace transaction like every other authoring
 * change, so an interrupted or failed bump restores the manifest rather than
 * leaving a half-written file, and the operation reports the real resolution
 * the transaction settled with.
 *
 * `prepare` reads the manifest, settles `from` and `to`, and writes nothing.
 * The manifest it settles from is the text the canonical observation read;
 * the transaction re-reads the manifest fresh before writing.
 * `previewOrApply` resolves that candidate; a bump to the version the manifest
 * already carries settles as unchanged rather than rewriting the file.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import * as Ref from "effect/Ref";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Predicate from "effect/Predicate";
import * as Result from "effect/Result";
import * as semver from "semver";

import {
  extensionTypeSentenceLabels,
  extensionTypeToPlural,
  formatFqn,
  parseFqn,
  type ExtensionType,
  type FqnInvalidError,
} from "@agentxm/extension-model/unstable/extensions";
import { isWorkspaceSourceLocator } from "@agentxm/extension-model/unstable/sources/workspace";
import { VersionSchema, type Version } from "@agentxm/extension-model/unstable/version-constraints";
import {
  operationPresentation,
  type CandidateFingerprintFailed,
  type StaleExecutionCandidate,
  type JobStepArtifact,
  type JobStepResult,
  type Plan,
  type PlanExecution,
  type PlannedJobStep,
  type OperationRefused,
} from "@agentxm/workspace-kernel/operations";
import {
  prepareExecutionCandidate,
  resolveExecutionCandidate,
  type ExecutionCandidate,
} from "@agentxm/workspace-kernel/planning";
import {
  type WorkspaceOperations,
  runWorkspaceTransaction,
  prepareWorkspaceRead,
  SettingsWriter,
  acceptedCanonicalObservationCapturing,
  type AgentOutputStatusProvider,
  type DesiredStateReader,
  type LockfileReader,
  type LockfileValidationError,
  SettingsReader,
  WorkspaceLocation,
  type WorkspaceLockfileReadFailure,
  WorkspaceRecords,
  type WorkspaceSettingsReadFailure,
} from "@agentxm/workspace-kernel/workspace-state";
import { type WorkspaceTransactionScope } from "@agentxm/workspace-kernel/settlement";

import { authoredDeclaration } from "../authored-declaration.js";
import { AuthoringScopeUnsupported } from "../create/errors.js";
import { authoringStepFailure } from "../step-failure.js";
import {
  AuthoredManifestUnavailable,
  authoredManifestUnavailableCategory,
  authoredManifestUnavailableDetail,
  VersionTargetIdentityMismatch,
  VersionTargetInvalid,
  VersionTargetNotAuthored,
  type AuthoredVersionError,
} from "./errors.js";
import { manifestFilenameForType } from "@agentxm/extension-model/unstable/extensions/common";
import { authoringRefused } from "../errors.js";

// -----------------------------------------------------------------------------
// Request
// -----------------------------------------------------------------------------

/** The relative bumps a manifest version can take. */
type VersionBumpRule = "patch" | "minor" | "major" | "prerelease";

/** How the next version is decided: by rule, or stated exactly. */
export type AuthoredVersionChange =
  | { readonly _tag: "Increment"; readonly rule: VersionBumpRule }
  | { readonly _tag: "Exact"; readonly version: string };

interface ChangeAuthoredVersionRequest {
  /** Owner-qualified identity of the authored extension, as the person typed it. */
  readonly fqn: string;
  readonly change: AuthoredVersionChange;
}

// -----------------------------------------------------------------------------
// Candidate
// -----------------------------------------------------------------------------

/** What the version step requires when it runs. */
type ChangeAuthoredVersionRequirements =
  FileSystem.FileSystem | Path.Path | WorkspaceOperations | WorkspaceTransactionScope;

/** A settled version change: the manifest is read, the next version decided, nothing written. */
interface ChangeAuthoredVersionCandidate {
  readonly type: ExtensionType;
  /** Owner-qualified identity, canonically formatted. */
  readonly fqn: string;
  /** Workspace-relative path of the manifest that carries the version. */
  readonly manifestPath: string;
  readonly from: Version;
  readonly to: Version;
  /** Whether the request asks for a version the manifest already declares. */
  readonly unchanged: boolean;
  readonly execution: ExecutionCandidate<ChangeAuthoredVersionRequirements>;
}

/** Every failure settling a version change can surface before anything is written. */
type ChangeAuthoredVersionFailure =
  | AuthoredVersionError
  | AuthoringScopeUnsupported
  | LockfileValidationError
  | WorkspaceLockfileReadFailure
  | WorkspaceSettingsReadFailure
  | CandidateFingerprintFailed
  | StaleExecutionCandidate
  | FqnInvalidError;

/** Everything settling a version change reads before it freezes a candidate. */
type PrepareChangeAuthoredVersionRequirements =
  | WorkspaceOperations
  | FileSystem.FileSystem
  | Path.Path
  | DesiredStateReader
  | SettingsReader
  | SettingsWriter
  | WorkspaceLocation
  | AgentOutputStatusProvider
  | LockfileReader
  | WorkspaceRecords;

// -----------------------------------------------------------------------------
// Manifest access
// -----------------------------------------------------------------------------

const decodeExactVersion = (
  value: unknown,
  manifestPath: string,
): Effect.Effect<Version, AuthoredManifestUnavailable> =>
  Schema.decodeUnknownEffect(VersionSchema)(value).pipe(
    Effect.mapError(
      (cause) => new AuthoredManifestUnavailable({ manifestPath, reason: "invalid", cause }),
    ),
  );

/** Decode one authored manifest's text into its decoded object. */
const decodeManifestText = Effect.fnUntraced(function* (content: string, manifestPath: string) {
  const parsed = yield* Effect.try({
    try: (): unknown => JSON.parse(content),
    catch: (cause) =>
      new AuthoredManifestUnavailable({
        manifestPath,
        reason: "unparsable",
        cause,
      }),
  });
  if (!Predicate.isObject(parsed)) {
    return yield* new AuthoredManifestUnavailable({
      manifestPath,
      reason: "invalid",
    });
  }
  return { content, manifest: Object.fromEntries(Object.entries(parsed)) };
});

/**
 * Read one authored manifest as its raw text and its decoded object.
 *
 * The read comes first; only a read that fails for a reason other than
 * absence asks whether the file exists, so a manifest that cannot be found
 * (directly or through its directories) is missing and one that exists but
 * cannot be read is unreadable.
 */
const readManifest = Effect.fnUntraced(function* (args: {
  readonly absolutePath: string;
  readonly manifestPath: string;
  readonly createCommand: string;
}) {
  const fs = yield* FileSystem.FileSystem;
  const missing = () =>
    new AuthoredManifestUnavailable({
      manifestPath: args.manifestPath,
      reason: "missing",
      createCommand: args.createCommand,
    });
  const content = yield* fs.readFileString(args.absolutePath).pipe(
    Effect.catch((cause) =>
      cause.reason._tag === "NotFound"
        ? Effect.fail(missing())
        : fs.exists(args.absolutePath).pipe(
            Effect.orElseSucceed(() => false),
            Effect.flatMap((exists) =>
              Effect.fail(
                exists
                  ? new AuthoredManifestUnavailable({
                      manifestPath: args.manifestPath,
                      reason: "unreadable",
                      cause,
                    })
                  : missing(),
              ),
            ),
          ),
    ),
  );
  return yield* decodeManifestText(content, args.manifestPath);
});

/**
 * The next version this request asks for.
 *
 * An exact version must itself be an exact version: a range like `^2.0.0`
 * names a set of releases, and a manifest declares one.
 */
const nextVersion = (
  from: Version,
  change: AuthoredVersionChange,
  manifestPath: string,
): Effect.Effect<Version, AuthoredManifestUnavailable | VersionTargetInvalid> => {
  if (change._tag === "Exact") {
    return Schema.decodeUnknownEffect(VersionSchema)(change.version).pipe(
      Effect.mapError(
        () =>
          new VersionTargetInvalid({
            detail: `"${change.version}" is not an exact version`,
            recover: "Pass an exact semver version, for example 1.2.3.",
          }),
      ),
    );
  }
  const incremented = semver.inc(from, change.rule);
  return incremented === null
    ? Effect.fail(
        new VersionTargetInvalid({
          detail: `Version "${from}" cannot take a ${change.rule} bump`,
        }),
      )
    : decodeExactVersion(incremented, manifestPath);
};

/**
 * Inside the transaction the manifest is re-read, so its unavailability
 * becomes an authoring failure the closure reports rather than a refusal the
 * request phase settles.
 */
const manifestUnavailableInClosure = (failure: AuthoredManifestUnavailable): OperationRefused =>
  authoringRefused({
    category: authoredManifestUnavailableCategory(failure),
    detail: authoredManifestUnavailableDetail(failure),
    ...(failure.cause === undefined ? {} : { cause: failure.cause }),
  });

/** The plan a version change resolves. */
export const changeAuthoredVersionPlanName = "Update extension version";

// -----------------------------------------------------------------------------
// prepare
// -----------------------------------------------------------------------------

/** Settle a version change without writing anything. */
const prepareChangeAuthoredVersion: (
  request: ChangeAuthoredVersionRequest,
) => Effect.Effect<
  ChangeAuthoredVersionCandidate,
  ChangeAuthoredVersionFailure,
  PrepareChangeAuthoredVersionRequirements
> = Effect.fn("ChangeAuthoredVersion.prepare")(function* (request) {
  const location = yield* WorkspaceLocation;
  const layout = yield* Ref.get(location.layout);
  const settings = yield* SettingsReader;
  const settingsWriter = yield* SettingsWriter;
  const path = yield* Path.Path;

  const parsed = yield* Effect.fromResult(parseFqn(request.fqn));
  if (layout.scope !== "project") {
    return yield* new AuthoringScopeUnsupported({ subject: "version", scope: layout.scope });
  }
  const fqn = formatFqn(parsed);
  const subject = extensionTypeSentenceLabels[parsed.type];

  // Only an extension this workspace declares as its own may have its manifest
  // version changed; an acquired extension's version is the publisher's.
  const declaration = authoredDeclaration({ settings, settingsWriter }, parsed.type, parsed.name);
  const configuredSource = yield* declaration.read.pipe(Effect.map((current) => current.source));
  if (Option.isNone(configuredSource) || !isWorkspaceSourceLocator(configuredSource.value)) {
    return yield* new VersionTargetNotAuthored({
      fqn,
      subject,
      ...(Option.isNone(configuredSource) ? {} : { configuredSource: configuredSource.value }),
    });
  }

  const absolutePath = path.join(
    layout.authoredRoot(parsed.type),
    parsed.name,
    manifestFilenameForType(parsed.type),
  );
  const manifestPath = path.relative(location.baseDir, absolutePath);
  const createCommand = `axm ${extensionTypeToPlural[parsed.type]} new`;
  const readCurrentManifest = readManifest({ absolutePath, manifestPath, createCommand });

  // Whether the authored manifest is this workspace's extension is the canonical
  // observation's judgment, made once for every command that asks. The
  // manifest text it read is the text the version is settled from.
  const capture = yield* acceptedCanonicalObservationCapturing({
    type: parsed.type,
    name: parsed.name,
  }).pipe(Effect.result);
  if (Result.isFailure(capture)) {
    // A manifest that cannot be read or decoded is refused before the
    // observation's own failure.
    yield* readCurrentManifest;
    return yield* new VersionTargetInvalid({
      detail: `Unable to observe the authored extension for ${fqn}`,
    });
  }
  const { observed } = capture.success;
  const captured = Option.filter(capture.success.manifest, (read) => read.path === absolutePath);
  const decoded = Option.flatMap(captured, (read) => read.decode());
  const manifest = Option.isSome(decoded)
    ? decoded.value
    : Option.isSome(captured)
      ? (yield* decodeManifestText(captured.value.text, manifestPath)).manifest
      : (yield* readCurrentManifest).manifest;
  if (
    Option.exists(
      observed,
      ({ desired, observation }) =>
        observation.status === "wrong-origin" ||
        desired.identity.authority !== "workspace" ||
        desired.identity.fqn !== fqn,
    )
  ) {
    return yield* new VersionTargetIdentityMismatch({ fqn, manifestPath });
  }

  const from = yield* decodeExactVersion(manifest["version"], manifestPath);
  const to = yield* nextVersion(from, request.change, manifestPath);
  const unchanged = from === to;

  const artifact: JobStepArtifact = {
    path: manifestPath,
    scope: location.scope,
    version: to,
    previousVersion: from,
    change: unchanged ? "unchanged" : "updated",
    ...(unchanged ? {} : { fileCount: 1 }),
  };

  const step: PlannedJobStep<ChangeAuthoredVersionRequirements> = {
    readiness: "ready",
    label: fqn,
    message: `${from} -> ${to}`,
    artifact,
    run: runWorkspaceTransaction({
      targets: [absolutePath],
      transition: Effect.gen(function* () {
        if (unchanged) return;
        const fs = yield* FileSystem.FileSystem;
        // The candidate was settled against the manifest as it was read; a
        // manifest that moved since then is a different decision, so the
        // transaction refuses rather than overwriting the newer content.
        const current = yield* readManifest({ absolutePath, manifestPath, createCommand }).pipe(
          Effect.mapError(manifestUnavailableInClosure),
        );
        const currentVersion = yield* decodeExactVersion(
          current.manifest["version"],
          manifestPath,
        ).pipe(Effect.mapError(manifestUnavailableInClosure));
        if (currentVersion !== from) {
          return yield* authoringRefused({
            category: "conflict",
            detail: `Manifest version changed to ${currentVersion} before the bump could be applied: ${manifestPath}`,
          });
        }
        const newline = current.content.endsWith("\n") ? "\n" : "";
        yield* fs
          .writeFileString(
            absolutePath,
            `${JSON.stringify({ ...current.manifest, version: to }, null, 2)}${newline}`,
          )
          .pipe(
            Effect.mapError((cause) =>
              authoringRefused({
                category: "internal",
                detail: `Failed to write manifest: ${manifestPath}`,
                cause,
              }),
            ),
          );
      }),
      validate: () =>
        Effect.gen(function* () {
          const current = yield* readManifest({ absolutePath, manifestPath, createCommand }).pipe(
            Effect.mapError(manifestUnavailableInClosure),
          );
          const currentVersion = yield* decodeExactVersion(
            current.manifest["version"],
            manifestPath,
          ).pipe(Effect.mapError(manifestUnavailableInClosure));
          if (currentVersion !== to) {
            return yield* authoringRefused({
              category: "internal",
              detail: `Manifest ${manifestPath} declares ${currentVersion} after the bump to ${to}`,
            });
          }
        }),
    }).pipe(
      Effect.mapError(authoringStepFailure),
      Effect.as({
        result: "success",
        message: unchanged
          ? `${subject} ${fqn} is already at ${to}`
          : `Updated ${subject} ${fqn} ${from} -> ${to}`,
        artifact,
      } satisfies JobStepResult),
    ),
  };

  const plan: Plan<ChangeAuthoredVersionRequirements> = {
    _tag: "Plan",
    name: changeAuthoredVersionPlanName,
    description: Option.some(`Set ${fqn} to ${to}`),
    presentation: operationPresentation(
      { imperative: "update", past: "Updated", gerund: "Updating" },
      parsed.type,
    ),
    jobs: [{ concurrency: 1, steps: [step] }],
  };

  return {
    type: parsed.type,
    fqn,
    manifestPath,
    from,
    to,
    unchanged,
    execution: yield* prepareExecutionCandidate(plan),
  } satisfies ChangeAuthoredVersionCandidate;
}, prepareWorkspaceRead("observations"));

// -----------------------------------------------------------------------------
// previewOrApply
// -----------------------------------------------------------------------------

/** Preview or apply a settled version change, resolving to one operation outcome. */
const previewOrApplyChangeAuthoredVersion = (
  candidate: ChangeAuthoredVersionCandidate,
  execution: PlanExecution,
) => resolveExecutionCandidate(candidate.execution, execution);

/**
 * Plan an exact version or an increment for an authored manifest. Invalid versions fail
 * preparation. A changed manifest version prevents applying a stale bump.
 *
 * @example
 * ```ts
 * import { ChangeAuthoredVersion } from "@agentxm/workspace-features/authoring"
 * const plan = ChangeAuthoredVersion.prepare({
 *   fqn: "@owner/skills/review", change: { _tag: "Exact", version: "1.1.0" }
 * })
 * ```
 */
export const ChangeAuthoredVersion = {
  prepare: prepareChangeAuthoredVersion,
  previewOrApply: previewOrApplyChangeAuthoredVersion,
} as const;
