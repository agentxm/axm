import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import type { SkillExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/skill";
import {
  VersionSchema,
  type VersionRange,
} from "@agentxm/extension-model/unstable/version-constraints";
import { gitHostedSkillArtifactSource, skillVersion } from "./artifact.js";

/** The change the reconciliation recipe classified for one install. */
export type InstallChange = "created" | "updated" | "unchanged";

export interface SkillInstallationInspection<NativeLocation = never> {
  readonly installed: boolean;
  readonly blocker?: string;
  /** The version the accepted resolution recorded before this install, if any. */
  readonly previousVersion: string | undefined;
  readonly scope: "project" | "user";
  readonly displayPath: string;
  readonly agents: ReadonlyArray<string>;
  readonly unknownAgents: ReadonlyArray<string>;
  readonly unavailableAgents: ReadonlyArray<{ readonly agentId: string; readonly reason: string }>;
  readonly nativeLocations?: ReadonlyArray<NativeLocation>;
  readonly targets: ReadonlyArray<{
    readonly path: string;
    readonly agentIds?: ReadonlyArray<string>;
    readonly state: "absent" | "current" | "different";
  }>;
}

/** Facts needed by skill installation; storage and native-agent formats stay outside policy. */
export interface SkillInstallationFacts<E, Preparation, Execution, NativeLocation = never> {
  readonly inspect: (
    ref: SkillExtensionRef,
    retiringEntries?: ReadonlySet<string>,
  ) => Effect.Effect<SkillInstallationInspection<NativeLocation>, E, Preparation>;
  /** Applicable shared release-age evidence, if the source can supply it. */
  readonly releaseAge: (
    ref: Extract<SkillExtensionRef, { readonly refType: "registry" }>,
  ) => Effect.Effect<
    Option.Option<{ readonly minimumAge: string; readonly mature: boolean }>,
    E,
    Preparation
  >;
  /** Read after the transition has realized the content, never during preview. */
  readonly readContent: (
    ref: SkillExtensionRef,
    skillSrcPath?: string,
  ) => Effect.Effect<{ readonly fileCount: number }, E, Execution>;
}

/**
 * Install and update share skill policy, including deferred artifact evidence.
 * Whether the install changed anything is the reconciliation recipe's
 * classification; the presenter names the paths, agents, and versions around
 * it, and reports each projection target as it stood before the install.
 */
export const prepareSkillInstallation = <E, Preparation, Execution, NativeLocation = never>(
  facts: SkillInstallationFacts<E, Preparation, Execution, NativeLocation>,
  input: {
    readonly ref: SkillExtensionRef;
    readonly versionRange: Option.Option<VersionRange>;
    readonly retiringEntries?: ReadonlySet<string>;
  },
) =>
  Effect.gen(function* () {
    const ref = input.ref;
    const before = yield* facts.inspect(ref, input.retiringEntries);
    const targets = before.targets.map(
      ({ state, ...target }) =>
        ({
          ...target,
          change: state === "absent" ? "created" : state === "current" ? "unchanged" : "updated",
        }) as const,
    );
    const warnings: Array<string> = [];
    // A first acquisition of an explicitly requested release says how young
    // it is; an already installed skill advancing through update was judged
    // by resolution, which held or exempted it before this step existed.
    if (
      !before.installed &&
      ref.refType === "registry" &&
      Option.isSome(input.versionRange) &&
      Schema.is(VersionSchema)(input.versionRange.value)
    ) {
      const age = yield* facts.releaseAge(ref);
      if (Option.isSome(age) && !age.value.mature) {
        warnings.push(
          `${ref.owner}/skills/${ref.name}@${ref.version} was published less than ${age.value.minimumAge} ago — installing it because you requested this version explicitly`,
        );
      }
    }
    const unsupported = [
      ...before.unavailableAgents.map((agent) => ({
        ...agent,
        reasonCode: "axm-capability-unavailable" as const,
      })),
      ...before.unknownAgents.map((agentId) => ({
        agentId,
        reason: "Unknown configured agent",
        reasonCode: "unknown-agent" as const,
      })),
    ].map(
      (agent) =>
        ({
          ...agent,
          extensionType: "skill",
          name: ref.skill.name,
          outcome: "unsupported",
        }) as const,
    );
    const delivery = unsupported.length === 0 ? {} : { agentOutputStatuses: unsupported };
    // Preview and apply name the same versions, so a row reads the same in both.
    const version = skillVersion(ref);
    const versions = {
      ...(version === undefined ? {} : { version }),
      ...(before.previousVersion !== undefined && before.previousVersion !== version
        ? { previousVersion: before.previousVersion }
        : {}),
    };
    return {
      warnings,
      blocker: before.blocker,
      plannedArtifact: {
        path: before.displayPath.length === 0 ? "." : before.displayPath,
        scope: before.scope,
        agents: before.agents,
        ...delivery,
        targets,
        change: before.installed ? ("updated" as const) : ("created" as const),
        ...versions,
        ...(before.nativeLocations === undefined
          ? {}
          : { nativeLocations: before.nativeLocations }),
      },
      buildArtifact: <ObservedNativeLocation>({
        change,
        nativeLocations,
        skillSrcPath,
      }: {
        readonly change: InstallChange;
        readonly skillSrcPath?: string;
        readonly nativeLocations?: ReadonlyArray<ObservedNativeLocation>;
      }) =>
        Effect.gen(function* () {
          const content = yield* facts.readContent(ref, skillSrcPath);
          const source = gitHostedSkillArtifactSource(ref);
          return {
            path: before.displayPath.length === 0 ? "." : before.displayPath,
            scope: before.scope,
            agents: before.agents,
            ...delivery,
            ...(nativeLocations === undefined ? {} : { nativeLocations }),
            ...versions,
            fileCount: content.fileCount,
            ...(targets.length === 0
              ? {}
              : {
                  targets: targets.map((target) =>
                    change === "unchanged" ? { ...target, change } : target,
                  ),
                }),
            ...(source === undefined ? {} : { source }),
          } as const;
        }),
    };
  });
