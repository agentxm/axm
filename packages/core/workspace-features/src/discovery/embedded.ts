/** Resource inspection stops at a Skill document or an explicitly named manifest. */
import * as Effect from "effect/Effect";
import * as Result from "effect/Result";
import {
  readExtensionManifest,
  readSkillMetadata,
  skillDirectoryName,
} from "@agentxm/extension-content";
import {
  EXTENSION_TYPE_TABLE,
  manifestFilenameForType,
  parseExtensionFqnParts,
  toExtensionTypePlural,
  type ExtensionType,
} from "@agentxm/extension-model/unstable/extensions/common";
import { isPackageResourcePath } from "@agentxm/extension-model/unstable/sources/types";
import { printSourceParams } from "@agentxm/extension-model/unstable/sources/printer";
import { portableSkillName, type PackageContent } from "@agentxm/workspace-kernel/sources";
import {
  diagnostic,
  type DeclaredRecommendation,
  type Dependency,
  type Diagnostic,
  type DiscoverResultEntry,
} from "./discovery-model.js";

const child = (directory: string, name: string) =>
  directory === "." ? name : `${directory}/${name}`;

interface Target {
  readonly directory: string;
  readonly type: ExtensionType;
  readonly declarations: DeclaredRecommendation[];
  conventional: boolean;
}

type Inspection =
  { readonly problem: string } | { readonly nativeName: string; readonly manifestRef?: string };

const inspectTarget = Effect.fn("discover.packageTarget")(function* (
  content: PackageContent,
  target: Target,
  fallbackName: string,
) {
  const { type, directory, declarations } = target;
  const own = yield* content.inspect(directory);
  if (own === undefined || own.kind === "file") return { problem: "missing" } satisfies Inspection;
  if (own.kind !== "directory") return { problem: "unsafe" } satisfies Inspection;
  const bare = child(directory, "SKILL.md");
  const skill = type === "skill" ? yield* content.inspect(bare) : undefined;
  if (skill === undefined && declarations.length === 0)
    return { problem: "missing" } satisfies Inspection;
  if (skill !== undefined && skill.kind !== "file")
    return { problem: "unsafe" } satisfies Inspection;
  const manifest = child(directory, manifestFilenameForType(type));
  const entry = yield* content.inspect(manifest);
  if (entry === undefined) {
    if (skill === undefined) return { problem: "missing" } satisfies Inspection;
    const parsed = yield* readSkillMetadata(yield* content.readText(bare));
    const fallback = portableSkillName(
      directory === "." ? fallbackName : directory.slice(directory.lastIndexOf("/") + 1),
    );
    return { nativeName: skillDirectoryName(parsed.name, fallback) } satisfies Inspection;
  }
  if (entry.kind !== "file") return { problem: "unsafe" } satisfies Inspection;
  if (skill !== undefined) return { problem: "ambiguous-format" } satisfies Inspection;
  const text = yield* content.readText(manifest);
  const decoded = yield* Effect.result(readExtensionManifest(directory, type, { text }));
  if (Result.isFailure(decoded)) return { problem: "invalid-manifest" } satisfies Inspection;
  const { identity } = decoded.success;
  const manifestRef = `${identity.owner}/${toExtensionTypePlural(type)}/${identity.name}`;
  const src = EXTENSION_TYPE_TABLE[type].sourceDirectory;
  if (src !== null && (yield* content.inspect(child(directory, src)))?.kind !== "directory")
    return { problem: "missing-content" } satisfies Inspection;
  if (type === "skill") {
    const path = child(directory, "src/SKILL.md");
    const metadata = yield* readSkillMetadata(yield* content.readText(path));
    return {
      nativeName: skillDirectoryName(metadata.name, identity.name),
      manifestRef,
    } satisfies Inspection;
  }
  return { nativeName: identity.name, manifestRef } satisfies Inspection;
});

const unresolved = (claim: DeclaredRecommendation, reason: string): DiscoverResultEntry => ({
  ref: claim.ref,
  type: claim.type,
  source: claim.source,
  reason,
  resolved: false,
  embedded: null,
  recommended: true,
  official: false,
  attestedBy: ["package"],
  declarationIndexes: claim.indexes,
  conflicts: reason.startsWith("conflicting") ? [reason] : [],
  previews: [],
});

const matchingEntries = (
  pkg: Dependency,
  target: Target,
  inspection: Inspection,
  diagnostics: Diagnostic[],
): DiscoverResultEntry[] => {
  const { directory, type, declarations } = target;
  if ("problem" in inspection) {
    if (inspection.problem !== "missing" || declarations.length !== 0)
      diagnostics.push(
        diagnostic(
          pkg,
          inspection.problem,
          "Check the exact extension directory and its regular entry files.",
          directory,
        ),
      );
    return declarations.map((claim) => unresolved(claim, inspection.problem));
  }
  const matches = declarations.filter((claim) =>
    inspection.manifestRef !== undefined
      ? claim.ref === inspection.manifestRef
      : parseExtensionFqnParts(claim.ref)?.name === inspection.nativeName,
  );
  const selected = matches.length === 1 ? matches[0] : undefined;
  const rejected = declarations
    .filter((claim) => claim !== selected)
    .map((claim) =>
      unresolved(claim, matches.includes(claim) ? "conflicting-claims" : "identity-mismatch"),
    );
  if (rejected.length > 0)
    diagnostics.push(
      diagnostic(
        pkg,
        "unmatched-claim",
        "Check each recommended identity against the selected content.",
        directory,
      ),
    );
  if (!target.conventional && selected === undefined) return rejected;
  const previews = pkg.keys.map((key) => [
    "axm",
    toExtensionTypePlural(type),
    "install",
    printSourceParams({ type: "package", ecosystem: pkg.purl.type, key, path: directory }),
    "--preview",
  ]);
  return [
    {
      ...(selected === undefined ? {} : { ref: selected.ref }),
      type,
      nativeName: inspection.nativeName,
      source: { type: "package", path: directory },
      resolved: true,
      embedded: true,
      recommended: selected !== undefined,
      official: false,
      attestedBy: selected === undefined ? [] : ["package"],
      declarationIndexes: selected?.indexes ?? [],
      conflicts: rejected.length > 0 ? ["conflicting-claims"] : [],
      previews,
    },
    ...rejected,
  ];
};

export const discoverEmbedded = Effect.fn("discover.embedded")(function* (
  pkg: Dependency,
  diagnostics: Diagnostic[],
) {
  const claims = pkg.recommendations.filter((r) => r.source.type === "package");
  const unsupported = (reason: string) => {
    if (pkg.content !== undefined || claims.length > 0)
      diagnostics.push(
        diagnostic(pkg, reason, "Check whether the installed package can be read by this adapter."),
      );
    return claims.map((claim) => unresolved(claim, reason));
  };
  if (!pkg.content?.open) return unsupported("unsupported");
  const opened = yield* Effect.result(pkg.content.open);
  if (Result.isFailure(opened)) return unsupported(opened.failure.reason);
  const content = opened.success;
  const targets = new Map<string, Target>();
  const add = (directory: string, type: ExtensionType, claim?: DeclaredRecommendation) => {
    const key = JSON.stringify([directory, type]);
    const target: Target = targets.get(key) ?? {
      directory,
      type,
      declarations: [],
      conventional: false,
    };
    if (claim !== undefined) target.declarations.push(claim);
    else target.conventional = true;
    targets.set(key, target);
  };
  const incomplete = new Map<string, readonly string[]>();
  add(".", "skill");
  for (const layout of ["skills", "dist/skills", ".agents/skills"]) {
    const listing = yield* Effect.result(content.list(layout));
    if (Result.isFailure(listing))
      diagnostics.push(
        diagnostic(
          pkg,
          listing.failure.reason,
          "Check the package layout and read permissions.",
          layout,
        ),
      );
    const names = Result.isSuccess(listing) ? listing.success : (listing.failure.partial ?? []);
    if (Result.isFailure(listing)) incomplete.set(layout, names);
    for (const name of names) {
      const path = child(layout, name);
      if (isPackageResourcePath(path)) add(path, "skill");
      else diagnostics.push(diagnostic(pkg, "unsafe", "Use a portable directory name.", layout));
    }
  }
  for (const claim of claims)
    if (claim.source.type === "package") add(claim.source.path, claim.type, claim);
  const candidates: DiscoverResultEntry[] = [];
  for (const target of targets.values()) {
    const uncertain = [...incomplete].some(
      ([layout, names]) =>
        target.directory.startsWith(layout + "/") &&
        !names.some(
          (name) =>
            target.directory === child(layout, name) ||
            target.directory.startsWith(child(layout, name) + "/"),
        ),
    );
    if (uncertain) {
      candidates.push(...matchingEntries(pkg, target, { problem: "incomplete" }, diagnostics));
      continue;
    }
    const observation = yield* Effect.result(
      inspectTarget(content, target, pkg.content.fallbackName),
    );
    const inspected = Result.isFailure(observation)
      ? { problem: observation.failure.reason }
      : observation.success;
    candidates.push(...matchingEntries(pkg, target, inspected, diagnostics));
  }
  return candidates;
}, Effect.scoped);
