import * as Effect from "effect/Effect";
import * as HashMap from "effect/HashMap";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import { parseExtensionFqnParts } from "@agentxm/extension-model/unstable/extensions/common";
import {
  AGENTXM_REGISTRY_URL,
  type AgentExtensionRecommendation,
} from "@agentxm/extension-model/unstable/recommendations/agent-extensions";
import { isPackageKey } from "@agentxm/extension-model/unstable/sources/types";
import { PackageContentAdapters, type PackageObservation } from "@agentxm/workspace-kernel/sources";
import { detectPackages } from "./packaging/detect.js";
import { packageDetectors, packageReaders } from "./packaging/index.js";
import { readLocalRecommendations } from "./packaging/read.js";
import { decodeAgentExtensions } from "./packaging/reader-io.js";
import {
  compare,
  encodePurl,
  type Dependency,
  type Diagnostic,
  type DeclaredRecommendation,
} from "./discovery-model.js";

const recommendations = (
  values: readonly AgentExtensionRecommendation[],
  indexes?: readonly number[],
) => {
  const result: DeclaredRecommendation[] = [];
  const occurrences = new Map<string, number[]>();
  for (const [offset, declaration] of values.entries()) {
    const parts = parseExtensionFqnParts(declaration.ref);
    if (!parts) continue;
    const source = declaration.source ?? {
      type: "registry" as const,
      url: new URL(AGENTXM_REGISTRY_URL),
    };
    const key = JSON.stringify([declaration.ref, source, declaration.versionRange]);
    const index = indexes?.[offset] ?? offset;
    const previous = occurrences.get(key);
    if (previous !== undefined) {
      previous.push(index);
      continue;
    }
    const positions = [index];
    occurrences.set(key, positions);
    result.push({
      declaration,
      ref: declaration.ref,
      type: parts.type,
      indexes: positions,
      source,
    });
  }
  return result;
};

const observedPackages = Effect.fn("discover.observations")(function* (
  observations: readonly PackageObservation[],
  diagnostics: Diagnostic[],
) {
  const groups = new Map<string, { observation: PackageObservation; keys: string[] }>();
  for (const observation of observations) {
    const key = observation.declaration.name;
    const { resolution, purl } = observation;
    // A PURL alone cannot establish that two aliases have the same resources.
    const id = JSON.stringify([
      resolution.state === "resolved" ? encodePurl(purl) : observation.type,
      resolution.state,
      resolution.state === "resolved" ? resolution.instance : key,
    ]);
    const group = groups.get(id);
    if (group === undefined) groups.set(id, { observation, keys: [key] });
    else if (!group.keys.includes(key)) group.keys.push(key);
  }
  const packages: Dependency[] = [];
  for (const {
    observation: { resolution, purl },
    keys,
  } of groups.values()) {
    keys.sort();
    const context = { ecosystem: purl.type, keys };
    if (resolution.state === "unavailable") {
      if (resolution.reason !== undefined)
        diagnostics.push({
          ...context,
          reason: resolution.reason,
          recovery: "Check the direct dependency installation and its metadata.",
        });
      continue;
    }
    let declared: DeclaredRecommendation[] = [];
    if (resolution.metadata["agentExtensions"] !== undefined) {
      const decoded = yield* decodeAgentExtensions(resolution.metadata);
      if (Result.isFailure(decoded))
        diagnostics.push({
          ...context,
          reason: "invalid-metadata",
          recovery: "Check the agentExtensions array.",
        });
      else {
        for (const index of decoded.success.invalidIndexes)
          diagnostics.push({
            ...context,
            index,
            reason: "invalid-declaration",
            recovery: "Check this agentExtensions entry against the metadata schema.",
          });
        declared = recommendations(decoded.success.agentExtensions, decoded.success.indexes);
      }
    }
    packages.push({ purl, keys, content: resolution, recommendations: declared });
  }
  return { packages, count: groups.size };
});

export const observeDependencies = Effect.fn("discover.dependencies")(function* (
  projectDir: string,
  diagnostics: Diagnostic[],
) {
  const adapters = yield* PackageContentAdapters;
  const observations: PackageObservation[] = [];
  for (const adapter of adapters) {
    if (adapters.filter((item) => item.type === adapter.type).length !== 1) {
      diagnostics.push({
        ecosystem: adapter.type,
        keys: [],
        reason: "ambiguous-provider",
        recovery: "Register one provider for this package type.",
      });
      continue;
    }
    const observed = yield* Effect.result(adapter.detect(projectDir));
    if (Result.isFailure(observed)) {
      diagnostics.push({
        ecosystem: adapter.type,
        keys: [],
        reason: observed.failure.reason,
        recovery:
          observed.failure.observations === undefined
            ? "Check the project metadata and read permissions."
            : observed.failure.detail,
      });
    }
    const detected = Result.isSuccess(observed)
      ? observed.success
      : (observed.failure.observations ?? []);
    for (const dependency of detected) {
      if (
        dependency.purl.type !== adapter.type ||
        dependency.type !== adapter.type ||
        (dependency.resolution.state === "resolved" &&
          (!dependency.purl.version ||
            !adapter.acceptsKey(dependency.declaration.name) ||
            !isPackageKey(dependency.declaration.name)))
      ) {
        diagnostics.push({
          ecosystem: adapter.type,
          keys: [dependency.declaration.name],
          reason: "invalid-identity",
          recovery: "Check the installed software identity and release.",
        });
      } else observations.push(dependency);
    }
  }
  const { packages, count } = yield* observedPackages(observations, diagnostics);
  const metadata = yield* detectPackages(
    projectDir,
    packageDetectors.filter(
      (detector) => !adapters.some((adapter) => adapter.type === detector.type),
    ),
  );
  const local = yield* readLocalRecommendations(metadata, packageReaders);
  for (const pkg of metadata) {
    const values = Option.getOrUndefined(HashMap.get(local, pkg));
    if (values === undefined) continue;
    packages.push({
      purl: pkg.purl,
      keys: [pkg.declaration?.name ?? pkg.purl.name],
      recommendations: recommendations(values),
    });
  }
  packages.sort(
    (a, b) =>
      compare(encodePurl(a.purl), encodePurl(b.purl)) ||
      compare(a.keys.join("/"), b.keys.join("/")),
  );
  return { packages, totalDetected: count + metadata.length };
});
