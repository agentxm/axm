/** Native Hook capability resolution shared by authoring, discovery and activation. @experimental */
import * as semver from "semver";
import { evaluateHookInstallability } from "../agent-capabilities/derive.js";
import { agentById, CONFIGURABLE_AGENTS_BY_ID } from "../agent-capabilities/catalog.js";
import { isConfigurableAgentId, type ConfigurableAgentId } from "../agent-capabilities/identity.js";
import type { HookEventMapping } from "../agent-capabilities/schema.js";
import type { WorkspaceScope } from "../workspace-scope.js";
import type { HookManifest, HookImplementation, HookBehavior } from "./manifest-schema.js";

export interface HookImplementationContext {
  readonly scope: WorkspaceScope;
  readonly platform?: string;
  readonly hostVersion?: string;
  readonly profile?: string;
  readonly availableRuntimes?: ReadonlyArray<"bash" | "node" | "python">;
  /** Explicit evaluation date keeps resolution deterministic. */
  readonly asOf?: string;
}
interface BindingDecision {
  readonly id: string;
  readonly behavior: HookBehavior;
  readonly matcher?: string;
  readonly runtime: string;
  readonly entrypoint: string;
  readonly event: HookEventMapping;
}
interface Candidate {
  readonly implementation: HookImplementation;
  readonly bindings: readonly BindingDecision[];
  readonly conditions: readonly string[];
  readonly blocked: boolean;
}
export type HookImplementationResolution =
  | (Candidate & { readonly status: "selected" | "conditional"; readonly canWrite: true })
  | {
      readonly status: "conditional";
      readonly canWrite: false;
      readonly conditions: readonly string[];
      readonly implementationIds: readonly string[];
    }
  | {
      readonly status: "unsupported";
      readonly canWrite: false;
      readonly reasons: readonly string[];
    }
  | {
      readonly status: "ambiguous";
      readonly canWrite: false;
      readonly implementationIds: readonly string[];
    };

const requiredEvidence = (
  { behavior, event }: BindingDecision,
  context: HookImplementationContext,
): string[] => {
  const missing: string[] = [];
  if (behavior.coverage === "all") {
    if (event.coverage !== "all") missing.push("complete occurrence coverage");
    if (event.participants === "unknown") missing.push("participants");
  }
  if (behavior.onFailure === "prevent") {
    for (const [key, action] of Object.entries(event.failure))
      if (action === "unknown" && (key !== "skipped" || behavior.coverage === "all"))
        missing.push(key);
  }
  if (
    behavior.coverage === "all" ||
    behavior.onFailure === "prevent" ||
    behavior.effects.includes("satisfy-permission")
  ) {
    const proof = event.verification;
    const age = Date.parse(context.asOf ?? "") - Date.parse(proof?.verifiedAt ?? "");
    if (
      !proof ||
      proof.version !== context.hostVersion ||
      proof.profile !== context.profile ||
      !(age >= 0 && age <= 90 * 86400000)
    )
      missing.push("recent host exercise for this version and profile");
    if (context.availableRuntimes === undefined) missing.push("verified interpreter availability");
  }
  return missing;
};

const evaluate = (
  manifest: HookManifest,
  agentId: ConfigurableAgentId,
  context: HookImplementationContext,
): { candidates: Candidate[]; reasons: string[] } => {
  const candidates: Candidate[] = [];
  const reasons: string[] = [];
  const unsupported = (reason: string) => ({ candidates, reasons: [reason] });
  if (manifest.reviewRequired)
    return unsupported(
      "Imported Hook behavior is unresolved. Declare effects for every binding and remove reviewRequired after review.",
    );
  if (context.platform !== undefined && !["linux", "darwin"].includes(context.platform))
    return unsupported(
      `Native Hook commands cannot be serialized on ${context.platform}. Use linux or darwin.`,
    );
  const agent = agentById(agentId);
  const {
    native,
    axm: { writer },
  } = agent.capabilities.hook;
  if (
    !writer ||
    !("events" in native) ||
    !native.locations.some(
      (location) => location.scope === context.scope && writer.locationIds.includes(location.id),
    )
  )
    return unsupported(`No native Hook writer supports ${agentId} at ${context.scope} scope.`);
  for (const implementation of manifest.implementations) {
    if (implementation.protocol !== native.protocol) continue;
    const bindings: BindingDecision[] = [];
    const conditions: string[] = [];
    const failures: string[] = [];
    const required = implementation.requires;
    if (required?.scopes && !required.scopes.includes(context.scope))
      failures.push(`Unsupported scope ${context.scope}.`);
    if (required?.platforms) {
      if (!context.platform)
        conditions.push(`Platform must be one of ${required.platforms.join(", ")}.`);
      else if (!required.platforms.some((p) => p === context.platform))
        failures.push(`Unsupported platform ${context.platform}.`);
    }
    if (required?.profiles) {
      if (!context.profile)
        conditions.push(`Host profile must be one of ${required.profiles.join(", ")}.`);
      else if (!required.profiles.includes(context.profile))
        failures.push(`Unsupported profile ${context.profile}.`);
    }
    if (required?.hostVersion) {
      if (context.hostVersion === undefined)
        conditions.push(`Host version must satisfy ${required.hostVersion}.`);
      else if (!semver.satisfies(context.hostVersion, required.hostVersion))
        failures.push(`Host version must satisfy ${required.hostVersion}.`);
    }
    for (const binding of implementation.bindings) {
      const behavior = manifest.bindings[binding.id];
      if (!behavior) {
        failures.push(`Undeclared binding ${binding.id}.`);
        continue;
      }
      const result = evaluateHookInstallability(agent, binding, behavior);
      if (!result.installable) {
        failures.push(`${binding.id}: ${result.reason}`);
        continue;
      }
      const decision = {
        id: binding.id,
        behavior,
        event: result.event,
        runtime: binding.handler.runtime,
        entrypoint: binding.handler.entrypoint,
        ...(binding.matcher === undefined ? {} : { matcher: binding.matcher }),
      };
      bindings.push(decision);
      const missing = requiredEvidence(decision, context);
      if (missing.length) conditions.push(`${binding.id} requires ${missing.join(", ")}.`);
    }
    const runtimes = [
      ...new Set(implementation.bindings.map((binding) => binding.handler.runtime)),
    ];
    if (context.availableRuntimes) {
      for (const runtime of runtimes)
        if (!context.availableRuntimes.includes(runtime))
          failures.push(`Missing interpreter ${runtime}.`);
    }
    if (failures.length) {
      reasons.push(...failures.map((message) => `${implementation.id}: ${message}`));
      continue;
    }
    const blocked = conditions.length > 0;
    if (!context.platform)
      conditions.push("Platform must support native commands (linux or darwin).");
    if (!context.availableRuntimes)
      conditions.push(
        `Native host environment must provide: ${runtimes.map((runtime) => (runtime === "python" ? "python3" : runtime)).join(", ")}; availability is unverified.`,
      );
    candidates.push({ implementation, bindings, blocked, conditions });
  }
  if (!candidates.length && !reasons.length)
    reasons.push(`No implementation declares the ${native.protocol} native protocol.`);
  return { candidates, reasons };
};

/**
 * Resolve a concrete target without combining native registrations from different implementations.
 * @example
 * ```ts
 * import type { HookManifest } from "@agentxm/extension-model/unstable/hooks/manifest-schema";
 * import { resolveHookImplementation } from "@agentxm/extension-model/unstable/hooks/resolution";
 * declare const manifest: HookManifest;
 * resolveHookImplementation(manifest, "claude-code", {scope:"project"});
 * ```
 */
export const resolveHookImplementation = (
  manifest: HookManifest,
  agentId: ConfigurableAgentId,
  context: HookImplementationContext,
): HookImplementationResolution => {
  const { candidates, reasons } = evaluate(manifest, agentId, context);
  const candidate = candidates[0];
  if (!candidate) return { status: "unsupported", canWrite: false, reasons };
  const complete = candidates.filter((choice) => !choice.blocked);
  if (complete.length > 1)
    return {
      status: "ambiguous",
      canWrite: false,
      implementationIds: complete.map(({ implementation }) => implementation.id),
    };
  if (candidates.length > 1 || candidate.blocked || !context.platform)
    return {
      status: "conditional",
      canWrite: false,
      implementationIds: candidates.map(({ implementation }) => implementation.id),
      conditions: candidates.flatMap(({ implementation, conditions }) =>
        conditions.map((reason) => `${implementation.id}: ${reason}`),
      ),
    };
  return {
    status: candidate.conditions.length ? "conditional" : "selected",
    canWrite: true,
    ...candidate,
  };
};

// A range can be covered by several adjacent alternatives even when it is
// not a subset of any single one. Test each point where membership can
// change. Normalized semver comparators include the edges of ^, ~ and OR
// ranges. A prerelease can only match within an explicitly named tuple.
const hasExclusiveVersion = (required: string | undefined, competitors: readonly Candidate[]) => {
  const subject = new semver.Range(required ?? "*");
  const others: semver.Range[] = [];
  for (const { implementation } of competitors) {
    const range = implementation.requires?.hostVersion;
    if (!range) return false;
    others.push(new semver.Range(range));
  }
  const points = new Set(["0.0.0"]);
  for (const range of [subject, ...others]) {
    for (const comparator of range.set.flat()) {
      if (!comparator.value) continue;
      const version = comparator.semver;
      points.add(version.version);
      if (version.prerelease.length > 0) {
        const base = `${version.major}.${version.minor}.${version.patch}`;
        points.add(`${base}-0`);
        points.add(`${version.version}.0`);
        points.add(base);
      } else {
        const next = semver.inc(version, "patch");
        if (next) points.add(next);
      }
    }
  }
  for (const point of points)
    if (subject.test(point) && !others.some((range) => range.test(point))) return true;
  return false;
};

export interface HookTarget {
  readonly agentId: ConfigurableAgentId;
  readonly scope: WorkspaceScope;
  readonly implementationId: string;
  readonly bindings: readonly BindingDecision[];
  readonly conditions: readonly string[];
}
/**
 * List prospective native routes without assuming a consumer platform or execution evidence.
 * @example
 * ```ts
 * import type { HookManifest } from "@agentxm/extension-model/unstable/hooks/manifest-schema";
 * import { resolveHookTargets } from "@agentxm/extension-model/unstable/hooks/resolution";
 * declare const manifest: HookManifest;
 * resolveHookTargets(manifest);
 * ```
 */
export const resolveHookTargets = (manifest: HookManifest): readonly HookTarget[] => {
  const targets: HookTarget[] = [];
  for (const agentId of Object.keys(CONFIGURABLE_AGENTS_BY_ID)) {
    if (!isConfigurableAgentId(agentId)) continue;
    for (const scope of ["project", "user"] as const) {
      const possible = new Map<string, { candidate: Candidate; platforms: string[] }>();
      for (const platform of ["linux", "darwin"]) {
        const { candidates } = evaluate(manifest, agentId, { scope, platform });
        for (const candidate of candidates) {
          // A profile is permanently ambiguous if other variants cover its
          // version range even when only the required interpreters are present.
          const required = candidate.implementation.requires;
          const runtimes = new Set(candidate.bindings.map(({ runtime }) => runtime));
          const shadowed = (required?.profiles ?? [undefined]).every((profile) => {
            const competitors = candidates.filter((other) => {
              if (
                other === candidate ||
                other.bindings.some(({ runtime }) => !runtimes.has(runtime))
              )
                return false;
              const profiles = other.implementation.requires?.profiles;
              return !profiles || (profile !== undefined && profiles.includes(profile));
            });
            return !hasExclusiveVersion(required?.hostVersion, competitors);
          });
          if (shadowed) continue;
          const route = possible.get(candidate.implementation.id) ?? { candidate, platforms: [] };
          route.platforms.push(platform);
          possible.set(candidate.implementation.id, route);
        }
      }
      for (const {
        candidate: { implementation, bindings, conditions },
        platforms,
      } of possible.values())
        targets.push({
          agentId,
          scope,
          implementationId: implementation.id,
          bindings,
          conditions: [...conditions, `Platform must be one of ${platforms.join(", ")}.`],
        });
    }
  }
  return targets;
};
