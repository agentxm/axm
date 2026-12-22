/**
 * Input pattern classification for source strings.
 *
 * Classifies raw input strings into typed `InputPattern` variants
 * (URL, SCP, shorthand, file path, etc.) for downstream routing
 * by `resolveSource`.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import * as Option from "effect/Option";
import * as Result from "effect/Result";
import {
  forgeCloneUrl,
  isForgePrefix,
  parseForgeBrowserUrl,
  parseForgeCoordinate,
  type ForgeCoordinate,
  type ForgePrefix,
} from "./forge-grammar.js";
import { parsePackageSource, type PackageSource } from "./types.js";
import type { GitSource, HttpSource, LocalSource } from "./types.js";
import { httpSourceKind } from "./http-artifact.js";
import type { VersionRange } from "../version-constraints/version-constraints.js";
import type { ExtensionName, ExtensionType, ExtensionTypePlural } from "../extensions/common.js";
import type { Handle } from "../extensions/handle.js";
import { parseFqn } from "../extensions/fqn.js";
import { parseSourceQualifiedRegistrySourcePatternParts } from "../extensions/registry-source.js";

/** Matches: ./path, ../path, /path, ~/path, ~\path, or Windows paths like C:\path */
const LOCAL_PATH_PATTERN = /^(?:\.\.?\/|\/|~\/|~\\|[A-Za-z]:[\\/])/;

// -----------------------------------------------------------------------------
// Input Pattern Types
// -----------------------------------------------------------------------------

/** A simple name with no `/`, `@`, or URL scheme. */
type NameInput = { readonly pattern: "name-input"; readonly name: string };

/**
 * A namespaced registry source: `[source-name:]@owner/<plural-type>/name`.
 * `sourceName` is the configured source the input spells; an unqualified
 * input leaves it unbound for the workspace to assign.
 */
type RegistryPatternInput = {
  readonly pattern: "registry-pattern-input";
  readonly sourceName: Option.Option<string>;
  readonly type: Option.Option<ExtensionTypePlural>;
  readonly owner: Handle;
  readonly name: Option.Option<ExtensionName>;
  readonly versionRange: Option.Option<VersionRange>;
};

/** A valid URL (validated via `Schema.URL`). */
type UrlInput = { readonly pattern: "url-input"; readonly url: URL };

/** An SCP-style git address: `user@host:path` (e.g. `git@github.com:owner/repo.git`). */
type GitScpAddress = {
  readonly pattern: "git-scp-address";
  readonly user: string;
  readonly host: string;
  readonly path: string;
};

/** An `owner/repo[//path][@ref]` style pattern containing `/` (not a URL or file path). */
type SlashPattern = {
  readonly pattern: "slash-pattern";
  readonly coordinate: ForgeCoordinate;
};

/** A local filesystem path matching `LOCAL_PATH_PATTERN`. */
type FilePathPattern = { readonly pattern: "file-path-pattern"; readonly path: string };

/** A shorthand prefixed input: `<prefix>:...` where prefix is a known source provider. */
type ShorthandInput = {
  readonly pattern: "shorthand-input";
  readonly prefix: ForgePrefix;
  readonly remainingInput: string;
};

/** A glob pattern containing `*` wildcards (e.g. `effect-*`). */
type GlobInput = { readonly pattern: "glob-input"; readonly value: string };

/** An intrinsic workspace package locator. */
type WorkspacePatternInput = {
  readonly pattern: "workspace-pattern-input";
  readonly owner: Handle;
  readonly type: ExtensionType;
  readonly name: ExtensionName;
};

/** Discriminated union of all input patterns recognized by the parser. */
export type InputPattern =
  | { readonly pattern: "package-input"; readonly source: PackageSource }
  | NameInput
  | RegistryPatternInput
  | UrlInput
  | GitScpAddress
  | SlashPattern
  | FilePathPattern
  | ShorthandInput
  | GlobInput
  | WorkspacePatternInput;

/** Parse result with the classified pattern and original input. */
export type InputParseResult<T = InputPattern> = {
  readonly pattern: T;
  readonly originalInput: string;
};

/** SCP-style: `user@host:path` — no `://` scheme. */
const SCP_PATTERN = /^([^@]+)@([^:]+):(.+)$/;

/** Simple name: alphanumeric with hyphens, no leading/trailing hyphen. */
const NAME_PATTERN = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?$/;

/**
 * Classify source syntax without trimming or accessing the source. Return None when the input
 * matches no supported pattern.
 *
 * @example
 * ```ts
 * import { parseInputPattern } from "@agentxm/extension-model/unstable/sources/parser";
 * parseInputPattern("workspace:@acme/skills/review");
 * ```
 */
export const parseInputPattern = (input: string): Option.Option<InputParseResult> => {
  const wrap = (pattern: InputPattern): InputParseResult => ({ pattern, originalInput: input });
  // 1. SCP-style git address (user@host:path) — must check before URL
  const scpMatch = input.includes("://") ? null : input.match(SCP_PATTERN);
  if (scpMatch && scpMatch[1] && scpMatch[2] && scpMatch[3]) {
    return Option.some(
      wrap({
        pattern: "git-scp-address",
        user: scpMatch[1],
        host: scpMatch[2],
        path: scpMatch[3],
      }),
    );
  }

  // 2. Intrinsic workspace source — must be intercepted before URL parsing,
  // because URL accepts arbitrary opaque schemes such as `workspace:`.
  if (input.startsWith("workspace:")) {
    const parsed = parseFqn(input.slice("workspace:".length));
    if (Result.isFailure(parsed)) return Option.none();
    return Option.some(
      wrap({
        pattern: "workspace-pattern-input",
        owner: parsed.success.owner,
        type: parsed.success.type,
        name: parsed.success.name,
      }),
    );
  }

  // 3. Registry source, including an explicit configured source name. This
  // must be intercepted before URL parsing because URL accepts arbitrary
  // opaque schemes such as `agentxm:`.
  const registry = parseSourceQualifiedRegistrySourcePatternParts(input);
  if (registry !== undefined) {
    return Option.some(
      wrap({
        pattern: "registry-pattern-input",
        sourceName: registry.sourceName,
        type: Option.fromUndefinedOr(registry.type),
        owner: registry.owner,
        name: Option.fromUndefinedOr(registry.name),
        versionRange: Option.fromUndefinedOr(registry.versionRange),
      }),
    );
  }

  if (input.startsWith("package:")) {
    const source = parsePackageSource(input);
    return source === undefined
      ? Option.none()
      : Option.some(wrap({ pattern: "package-input", source }));
  }
  // 4. Shorthand prefix (github:..., gitlab:..., etc.) — must check before URL
  const colonIndex = input.indexOf(":");
  const prefix = input.slice(0, colonIndex);
  if (colonIndex > 0 && isForgePrefix(prefix)) {
    return Option.some(
      wrap({
        pattern: "shorthand-input",
        prefix,
        remainingInput: input.slice(colonIndex + 1),
      }),
    );
  }

  // 5. File path — must check before URL (e.g. `C:/path` is a valid URL with scheme `c:`)
  if (LOCAL_PATH_PATTERN.test(input)) {
    return Option.some(wrap({ pattern: "file-path-pattern", path: input }));
  }

  // 6. URL
  try {
    const url = new URL(input);
    if (url.protocol === "file:") {
      return Option.some(wrap({ pattern: "file-path-pattern", path: url.pathname }));
    }
    return Option.some(wrap({ pattern: "url-input", url }));
  } catch {
    // Not a URL
  }

  // 7. Slash pattern (`owner/repo[//path][@ref]`)
  if (input.includes("/")) {
    const parsed = parseForgeCoordinate("github", input);
    if (Result.isFailure(parsed)) return Option.none();
    const coordinate = parsed.success;
    const segments = coordinate.repository.split("/");
    if (
      segments.length !== 2 ||
      !segments.every((segment) => NAME_PATTERN.test(segment)) ||
      Option.exists(coordinate.ref, (ref) => ref.includes("/"))
    ) {
      return Option.none();
    }
    return Option.some(wrap({ pattern: "slash-pattern", coordinate }));
  }

  // 8. Glob pattern (contains `*` wildcard)
  if (input.includes("*")) {
    return Option.some(wrap({ pattern: "glob-input", value: input }));
  }

  // 9. Simple name (alphanumeric with hyphens, no leading/trailing hyphen)
  if (NAME_PATTERN.test(input)) {
    return Option.some(wrap({ pattern: "name-input", name: input }));
  }

  return Option.none();
};

/** Self-describing source locators need no workspace or Registry lookup. */
export type ExternalLocatorPattern = Extract<
  InputPattern,
  {
    readonly pattern:
      | "shorthand-input"
      | "slash-pattern"
      | "git-scp-address"
      | "url-input"
      | "file-path-pattern"
      | "package-input";
  }
>;

const decodeFragment = Option.liftThrowable(decodeURIComponent);

const fragmentRef = (fragment: string): Option.Option<string> => {
  const raw = fragment.startsWith("#") ? fragment.slice(1) : fragment;
  return raw === "" ? Option.none() : Option.orElseSome(decodeFragment(raw), () => raw);
};

const forgeSource = (coordinate: ForgeCoordinate): GitSource => ({
  type: "git",
  url: forgeCloneUrl(coordinate),
  ref: coordinate.ref,
  subPath: coordinate.subPath,
});

const parseUrl = Option.liftThrowable((href: string) => new URL(href));

const urlSource = (url: URL): Result.Result<GitSource | HttpSource, string> => {
  if (!url.hostname || !["https:", "ssh:", "git:"].includes(url.protocol))
    return Result.fail(`Unsupported Git clone URL "${url.href}": expected https, ssh, or git`);
  const bare = new URL(url.href);
  bare.hash = "";
  const kind = httpSourceKind(url);
  if (kind !== undefined) {
    const fragment = url.hash.slice(1);
    if (fragment === "") return Result.succeed({ type: "http", url: bare, kind });
    if (
      !fragment.startsWith("skill=") &&
      !(kind === "archive" && fragment.startsWith("extension="))
    )
      return Result.fail(
        kind === "archive"
          ? "HTTP archive fragments must select extension=<name-or-path>"
          : "HTTP source fragments must select skill=<name>",
      );
    const entry = decodeFragment(fragment.slice(fragment.indexOf("=") + 1));
    if (Option.isNone(entry)) return Result.fail("Invalid HTTP extension selector");
    if (entry.value === "") return Result.fail("HTTP extension selector cannot be empty");
    return Result.succeed({ type: "http", url: bare, kind, entry: entry.value });
  }
  if (url.hash.startsWith("#axm:")) {
    const selection = new URLSearchParams(url.hash.slice("#axm:".length));
    const path = selection.get("path");
    const ref = selection.get("ref");
    if (
      path === null ||
      /^[A-Za-z]:/u.test(path) ||
      path.includes("\\") ||
      path.split("/").some((part) => part === "" || part === "." || part === "..") ||
      selection.getAll("path").length !== 1 ||
      selection.getAll("ref").length > 1 ||
      ref === "" ||
      [...selection.keys()].some((key) => key !== "path" && key !== "ref")
    )
      return Result.fail("Invalid repository-relative Git package selector");
    return Result.succeed({
      type: "git",
      url: bare,
      subPath: Option.some(path),
      ref: Option.fromNullishOr(ref),
    });
  }
  const parsed = parseForgeBrowserUrl(url);
  return Result.succeed(
    Option.isSome(parsed)
      ? {
          ...forgeSource(parsed.value),
          ref: Option.orElse(parsed.value.ref, () => fragmentRef(url.hash)),
        }
      : { type: "git", url: bare, ref: fragmentRef(url.hash), subPath: Option.none() },
  );
};

/**
 * Decode a self-describing locator once, retaining all fields that narrow
 * package selection. Transport access checks belong to the acquiring host.
 */
export const parseExternalLocator = (
  pattern: ExternalLocatorPattern,
): Result.Result<GitSource | HttpSource | LocalSource | PackageSource, string> => {
  switch (pattern.pattern) {
    case "package-input":
      return Result.succeed(pattern.source);
    case "shorthand-input": {
      const parsed = parseForgeCoordinate(pattern.prefix, pattern.remainingInput);
      return Result.isSuccess(parsed)
        ? Result.succeed(forgeSource(parsed.success))
        : Result.fail(
            `Invalid provider shorthand "${pattern.prefix}:${pattern.remainingInput}": ${parsed.failure.reason}`,
          );
    }
    case "slash-pattern":
      return Result.succeed(forgeSource(pattern.coordinate));
    case "git-scp-address": {
      const index = pattern.path.lastIndexOf("#");
      const path = index < 0 ? pattern.path : pattern.path.slice(0, index);
      const url = parseUrl(`ssh://${pattern.user}@${pattern.host}/${path}`);
      return Option.isNone(url)
        ? Result.fail("Invalid SCP-style Git address")
        : Result.succeed({
            type: "git",
            url: url.value,
            ref: index < 0 ? Option.none() : fragmentRef(pattern.path.slice(index + 1)),
            subPath: Option.none(),
          });
    }
    case "url-input":
      return urlSource(pattern.url);
    case "file-path-pattern":
      return Result.succeed({ type: "local", path: pattern.path });
  }
};
