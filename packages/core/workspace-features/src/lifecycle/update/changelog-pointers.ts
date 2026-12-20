/**
 * Where an applied update's installed changelog is, and which of the versions
 * it moved across have entries there.
 *
 * The pointer carries parsed version numbers and a path, never text taken
 * from the file: coding agents read the result, and publisher prose placed
 * there would enter their context. The file itself is already on disk at the
 * path the pointer names.
 */

import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as semver from "semver";

import { parseChangelogEntries } from "@agentxm/extension-content/changelog";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import {
  acquisitionRefsForStep,
  type JobStepArtifact,
  type OperationResult,
  type Plan,
  type UnitResult,
} from "@agentxm/workspace-kernel/operations";
import {
  registrySourcePath,
  targetFromRef,
  toStepKey,
} from "@agentxm/workspace-kernel/reconciliation";
import { WorkspaceLocation } from "@agentxm/workspace-kernel/workspace-state";

/** The changelog file at an installed package's root. */
const ROOT_CHANGELOG = "CHANGELOG.md";

/** One package an update acquires, and the row that reports it. */
export interface ChangelogSubject {
  /** The unit that reports the package. */
  readonly unitId: string;
  /** The package's own row: the unit itself, or one of its members. */
  readonly memberId: string;
  readonly ref: ExtensionRef;
}

/** The acquired packages a planned update may advance, keyed by the rows that report them. */
export const collectChangelogSubjects = <R>(plan: Plan<R>): ReadonlyArray<ChangelogSubject> =>
  plan.jobs
    .flatMap((job) => job.steps)
    .flatMap((step) =>
      acquisitionRefsForStep(step)
        .filter((ref) => ref.refType !== "workspace")
        .map((ref) => ({
          unitId: step.key ?? step.label,
          memberId: toStepKey(targetFromRef(ref)),
          ref,
        })),
    );

/** The versions after `previous`, up to and including `current`, in the file's order. */
const versionsInRange = (
  markdown: string,
  previous: string,
  current: string,
): ReadonlyArray<string> => [
  ...new Set(
    parseChangelogEntries(markdown)
      .entries.map(({ version }) => version)
      .filter(
        (version) =>
          semver.valid(version) !== null &&
          semver.gt(version, previous) &&
          semver.lte(version, current),
      ),
  ),
];

/**
 * The pointer one settled row earns: only a row that moved from a known
 * version to another, for a package whose root has a CHANGELOG.md.
 */
const pointerFor = (subject: ChangelogSubject, artifact: JobStepArtifact) =>
  Effect.gen(function* () {
    const previous = artifact.previousVersion;
    const current = artifact.version;
    if (
      previous === undefined ||
      current === undefined ||
      semver.valid(previous) === null ||
      semver.valid(current) === null ||
      !semver.gt(current, previous)
    )
      return undefined;
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const location = yield* WorkspaceLocation;
    const displayPath = `${registrySourcePath(subject.ref, location.scope)}/${ROOT_CHANGELOG}`;
    const absolute = path.join(location.baseDir, displayPath);
    if (!(yield* fs.exists(absolute))) return undefined;
    const markdown = yield* fs.readFileString(absolute);
    return { path: displayPath, versions: versionsInRange(markdown, previous, current) };
  }).pipe(
    // The update already committed; an unreadable changelog costs only its pointer.
    Effect.catchTag("PlatformError", (cause) =>
      Effect.logWarning("Installed changelog could not be read", cause).pipe(Effect.as(undefined)),
    ),
  );

/** The artifact a subject's row reports, when that row committed a change. */
const settledArtifact = (
  subject: ChangelogSubject,
  unit: UnitResult<unknown>,
): JobStepArtifact | undefined => {
  if (unit.state !== "committed" || unit.artifact === undefined) return undefined;
  if (subject.unitId === subject.memberId) return unit.artifact;
  const member = unit.artifact.members?.find(({ id }) => id === subject.memberId);
  return member?.changed === true ? member.artifact : undefined;
};

/**
 * Attach the changelog pointer to every row of an applied update that moved a
 * package across versions its installed changelog can describe. A preview is
 * returned unchanged and reads nothing.
 */
export const withChangelogPointers = (
  subjects: ReadonlyArray<ChangelogSubject>,
  operationResult: OperationResult,
) =>
  Effect.gen(function* () {
    if (operationResult.mode !== "apply") return operationResult;
    const pointers = new Map<JobStepArtifact, NonNullable<JobStepArtifact["changelog"]>>();
    for (const subject of subjects) {
      const unit = operationResult.units.find(({ id }) => id === subject.unitId);
      const artifact = unit === undefined ? undefined : settledArtifact(subject, unit);
      if (artifact === undefined || pointers.has(artifact)) continue;
      const pointer = yield* pointerFor(subject, artifact);
      if (pointer !== undefined) pointers.set(artifact, pointer);
    }
    if (pointers.size === 0) return operationResult;
    const pointed = (artifact: JobStepArtifact): JobStepArtifact => {
      const changelog = pointers.get(artifact);
      const members = artifact.members?.map((member) => ({
        ...member,
        artifact: pointed(member.artifact),
      }));
      return {
        ...artifact,
        ...(members === undefined ? {} : { members }),
        ...(changelog === undefined ? {} : { changelog }),
      };
    };
    return {
      ...operationResult,
      units: operationResult.units.map((unit) =>
        unit.artifact === undefined ? unit : { ...unit, artifact: pointed(unit.artifact) },
      ),
    };
  });
