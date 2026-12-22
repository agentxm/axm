/** One exact native selection from an installed software package. */
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Ref from "effect/Ref";
import { extensionTypeForManifestFilename } from "@agentxm/extension-model/unstable/extensions/common";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import type { FindOptions } from "@agentxm/extension-model/unstable/sources/source-host-provider";
import {
  canonicalPackageUrl,
  type PackageSource,
} from "@agentxm/extension-model/unstable/sources/types";
import {
  computeMaterializedTreeIntegrity,
  WorkspaceLocation,
} from "../../workspace-state/index.js";
import { SourceNotResolvable } from "../errors.js";
import {
  inspectExtensionDirectory,
  readPortableSkill,
  type DiscoveredExtension,
} from "../extension-discovery.js";
import { stagePackageContent } from "../stage-package-content.js";
import { checkoutMetadata, refForCandidate } from "./convention-discovery.js";

const refused = (detail: string, cause?: unknown) =>
  new SourceNotResolvable({
    category: "conflict",
    detail,
    cause,
    recover: "Restore the selected dependency or explicitly replace the source.",
  });

const stage = Effect.fnUntraced(function* (
  project: string,
  source: PackageSource,
  snapshot?: string,
) {
  const workspace = yield* Effect.serviceOption(WorkspaceLocation);
  if (Option.isSome(workspace)) {
    const layout = yield* Ref.get(workspace.value.layout);
    if (layout.scope !== "project" || layout.projectRoot !== project)
      return yield* refused("Package sources require their declaring project workspace.");
  }
  const { directory, purl, identity, fallbackName, entries, bytes } = yield* stagePackageContent(
    project,
    source.ecosystem,
    source.key,
    source.path,
    { identity: source.identity, snapshot },
  );
  const observedTree = yield* computeMaterializedTreeIntegrity(directory).pipe(
    Effect.mapError((cause) => refused("Invalid package payload at " + source.path, cause)),
  );
  return {
    directory,
    fallbackName,
    details: {
      refType: "package" as const,
      source: { ...source, identity, ecosystem: purl.type },
      sourcePath: source.path,
      snapshot: { purl: canonicalPackageUrl(purl) },
      observedTree,
      payload: { entries, bytes },
    },
  };
});

export const findPackage = Effect.fnUntraced(function* (
  project: string,
  source: PackageSource,
  options: FindOptions,
) {
  const { directory, fallbackName, details } = yield* stage(project, source);
  const fs = yield* FileSystem.FileSystem;
  const entries = yield* fs
    .readDirectory(directory)
    .pipe(Effect.mapError((cause) => refused("Cannot read staged package", cause)));
  const types = entries.flatMap((name) => {
    const type = extensionTypeForManifestFilename(name);
    return type && (options.type === "*" || type === options.type) ? [type] : [];
  });
  const offers: Array<DiscoveredExtension> = [];
  for (const type of types)
    offers.push(yield* inspectExtensionDirectory(directory, Option.none(), type));
  if ((options.type === "skill" || options.type === "*") && entries.includes("SKILL.md")) {
    if (types.includes("skill"))
      return yield* refused("Ambiguous bare and manifest Skill at " + source.path);
    const skill = yield* readPortableSkill(directory, ".", fallbackName);
    if (Option.isNone(skill)) return yield* refused("Unreadable Skill at " + source.path);
    offers.push(skill.value);
  }
  const refs: Array<ExtensionRef> = [];
  for (const candidate of offers) {
    const found = yield* refForCandidate(
      { type: "local", path: directory },
      directory,
      candidate,
      checkoutMetadata(directory),
    );
    if (Option.isNone(found) || found.value.refType !== "local") continue;
    const ref = found.value;
    if (
      (options.names.length > 0 && !options.names.includes(ref.name)) ||
      (Option.isSome(options.owner) && ref.owner !== options.owner.value)
    )
      continue;
    refs.push({
      ...ref,
      ...details,
      portable: candidate.kind === "portable-skill",
      ...(candidate.kind === "manifest" ? { componentVersion: candidate.manifest.version } : {}),
    });
  }
  if (refs.length > 1)
    return yield* refused(
      "Multiple components at " + source.path + ". Use a typed install command.",
    );
  return refs;
});

/** Reopen the key, including on restore. Never trust the discovery location. */
export const fetchPackage = Effect.fnUntraced(function* (project: string, ref: ExtensionRef) {
  if (ref.refType !== "package") return yield* refused("Expected a package binding");
  const { directory, details } = yield* stage(project, ref.source, ref.snapshot.purl);
  if (ref.observedTree !== details.observedTree)
    return yield* refused(
      "Dependency " +
        ref.source.key +
        " no longer matches " +
        ref.snapshot.purl +
        " at " +
        ref.source.path +
        ". Restore its accepted release and contents or explicitly update.",
    );
  return { directory, scratchRoot: directory };
});
