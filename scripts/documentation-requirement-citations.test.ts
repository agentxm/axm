import { execFileSync } from "node:child_process";
import { globSync } from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";

const IDENTITY_SEGMENT_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

const repoRoot = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "..");

/** Authored documentation that cites requirements; generated reports are checked separately. */
const DOCUMENTATION_ROOTS = [
  "README.md",
  "CONTRIBUTING.md",
  "contributing",
  "devops",
  "docs",
  "specs/quality",
] as const;

/** A citation the surrounding sentence already presents as no longer current. */
const FRAMED_AS_RETIRED = /\b(?:supersed\w*|retir\w*|replac\w*|former\w*|renamed|removed)\b/iu;

/**
 * Tokens shaped like a requirement identity, under a namespace requirements
 * use, that name something else. Anything not listed here that fails is a
 * stale citation to correct in the document.
 */
const NOT_REQUIREMENT_IDENTITIES: ReadonlySet<string> = new Set([
  // A lint rule identifier.
  "workspace/axm-skill-compatible",
  // A source folder the cited decision replaced.
  "knowledge/query",
]);

const INLINE_CODE = /`([^`\s]+)`/gu;

interface Citation {
  readonly file: string;
  readonly line: number;
  readonly identity: string;
  readonly framedAsRetired: boolean;
}

interface RequirementIdentities {
  readonly live: ReadonlySet<string>;
  readonly namespaces: ReadonlySet<string>;
  readonly dispositioned: ReadonlySet<string>;
}

const namespaceOf = (identity: string): string => identity.split("/")[0] ?? "";

/** The original slash-delimited identities remain valid in older prose. */
const hasIdentityShape = (text: string): boolean => {
  const segments = text.split("/");
  return (
    segments.length >= 2 && segments.every((segment) => IDENTITY_SEGMENT_PATTERN.test(segment))
  );
};

/**
 * Backticked tokens that can only be read as requirement identities: shaped
 * like one, under a namespace live identities use, and neither a repository
 * path nor the shared prefix of a family of live identities.
 */
const citationsIn = (
  file: string,
  content: string,
  identities: RequirementIdentities,
  isRepositoryPath: (candidate: string) => boolean,
): ReadonlyArray<Citation> => {
  const families = Array.from(identities.live);
  return content.split("\n").flatMap((text, index) =>
    Array.from(text.matchAll(INLINE_CODE), ([, token = ""]) => token)
      .filter(
        (token) =>
          hasIdentityShape(token) &&
          identities.namespaces.has(namespaceOf(token)) &&
          !NOT_REQUIREMENT_IDENTITIES.has(token) &&
          !isRepositoryPath(token) &&
          !families.some((identity) => identity.startsWith(`${token}/`)),
      )
      .map((identity) => ({
        file,
        line: index + 1,
        identity,
        framedAsRetired: FRAMED_AS_RETIRED.test(text),
      })),
  );
};

const unknownCitations = (
  citations: ReadonlyArray<Citation>,
  identities: RequirementIdentities,
): ReadonlyArray<string> =>
  citations
    .filter(
      (citation) =>
        !identities.live.has(citation.identity) &&
        !identities.dispositioned.has(citation.identity) &&
        !citation.framedAsRetired,
    )
    .map((citation) => `${citation.file}:${String(citation.line)}: ${citation.identity}`);

const requirementIdentities = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const live = new Set(
    globSync("**/*.requirement.spec.md", { cwd: path.join(repoRoot, "specs", "requirements") }).map(
      (file) => file.replaceAll(path.sep, "/").replace(".requirement.spec.md", ""),
    ),
  );
  const history = yield* fs.readFileString(path.join(repoRoot, "specs", "axm.system.spec.md"));
  return {
    live,
    namespaces: new Set(Array.from(live, namespaceOf)),
    dispositioned: new Set(
      Array.from(history.matchAll(/^- `([^`]+)` /gmu), ([, identity = ""]) => identity),
    ),
  } satisfies RequirementIdentities;
});

/**
 * Markdown git tracks or would track, so a document counts from the moment it
 * is written. A path listed here may already be deleted in the working tree.
 */
const documentationPaths = Effect.sync(() =>
  execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...DOCUMENTATION_ROOTS],
    { cwd: repoRoot, encoding: "utf8" },
  )
    .split("\0")
    .filter((file) => file.endsWith(".md") && !/(?:^|\/)CHANGELOG\.md$/u.test(file)),
);

describe("requirement identities cited in documentation", () => {
  it.effect("exist in the dotspec sources or the recorded retirement history", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const identities = yield* requirementIdentities;
      const files = yield* documentationPaths;
      const repositoryPaths = new Map<string, boolean>();
      const isRepositoryPath = Effect.fnUntraced(function* (candidate: string) {
        const known = repositoryPaths.get(candidate);
        if (known !== undefined) {
          return known;
        }
        const exists = yield* fs.exists(path.join(repoRoot, candidate));
        repositoryPaths.set(candidate, exists);
        return exists;
      });

      const contents = yield* Effect.forEach(
        files,
        (file) =>
          fs.readFileString(path.join(repoRoot, file)).pipe(
            Effect.map((content) => [{ file, content }]),
            Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed([])),
          ),
        { concurrency: 16 },
      );
      const documents = contents.flat();

      // Resolve path lookups up front so citation extraction stays pure.
      const candidates = new Set(
        documents.flatMap(({ content }) =>
          Array.from(content.matchAll(INLINE_CODE), ([, token = ""]) => token).filter(
            hasIdentityShape,
          ),
        ),
      );
      yield* Effect.forEach(candidates, isRepositoryPath, { concurrency: 16, discard: true });

      const citations = documents.flatMap(({ file, content }) =>
        citationsIn(
          file,
          content,
          identities,
          (candidate) => repositoryPaths.get(candidate) === true,
        ),
      );

      expect(identities.live.size).toBeGreaterThan(100);
      expect(citations.length).toBeGreaterThan(20);
      expect(unknownCitations(citations, identities)).toEqual([]);
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it("reports a retired identity unless the history or the sentence accounts for it", () => {
    const identities: RequirementIdentities = {
      live: new Set(["cli/install/realizes-direct-intent"]),
      namespaces: new Set(["cli"]),
      dispositioned: new Set(["cli/login/wait-timeout-preserves-authorization"]),
    };
    const content = [
      "Install is `cli/install/realizes-direct-intent`, under `cli/install`.",
      "It was once `cli/install/direct-intent-recorded-and-realized`.",
      "That superseded `cli/install/older-statement`.",
      "See `cli/login/wait-timeout-preserves-authorization`, `apps/cli` and `other/unrelated-token`.",
    ].join("\n");

    expect(
      unknownCitations(
        citationsIn("example.md", content, identities, (candidate) => candidate === "apps/cli"),
        identities,
      ),
    ).toEqual(["example.md:2: cli/install/direct-intent-recorded-and-realized"]);
  });
});
