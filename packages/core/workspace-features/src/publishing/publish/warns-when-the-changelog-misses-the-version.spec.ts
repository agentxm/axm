import * as fs from "node:fs";
import * as nodePath from "node:path";

import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach } from "vitest";

import { defineSpecification } from "@agentxm/specification-metadata";

import {
  makePublishWorld,
  publishDocument,
  requestFor,
  runPublish,
  type PublishWorld,
} from "../test-helpers.js";

export const specification = defineSpecification({
  requirement: "cli/publish/warns-when-the-changelog-misses-the-version",
  title: "Publish warns when the package changelog does not cover the version",
  statement:
    "When an authored package being uploaded has a root CHANGELOG.md on disk, publish shall report, under both preview and apply, exactly one non-blocking archive warning when the planned archive leaves the file out or the file has no entry for the manifest version, and shall report none for a --path publish, an already published version, or a package without a root CHANGELOG.md.",
  class: "functional",
  role: "experience",
  goals: ["trustworthy-distribution", "actionable-diagnostics"],
  boundaryRationale:
    "Production publishing reads authored packages from a native temporary workspace and prepares actual archive bytes; a file:// Registry stands in for the remote one.",
  boundary: "platform",
  methods: ["example", "decision-table"],
  derivedFrom: [
    "apps/cli/help/topics/publish.md",
    "apps/cli/help/topics/authoring.md",
    "packages/core/extension-content/src/changelog/entry-headings-lead-with-a-version.spec.ts",
  ],
  supersedes: [],
  assumptions: [
    "No lint rule reports a lagging changelog, so installing a third-party package whose changelog lags its version produces no finding.",
  ],
  openQuestions: [],
});

const missingEntry =
  "CHANGELOG.md has no entry for version 1.0.0. Add a `## 1.0.0` heading to CHANGELOG.md.";
const notSelected =
  "CHANGELOG.md is not selected for the archive, so version 1.0.0 publishes without a changelog. Add /CHANGELOG.md to publish.include.";

const changelogWarnings = (warnings: ReadonlyArray<string> | undefined) =>
  (warnings ?? []).filter((warning) => warning.includes("CHANGELOG.md"));

describe("The publish changelog warning", () => {
  const worlds: Array<PublishWorld> = [];
  afterEach(() => {
    for (const world of worlds.splice(0)) world.cleanup();
  });

  const authored = (args: {
    readonly changelog?: string;
    readonly publishInclude?: ReadonlyArray<string>;
  }) => {
    const world = makePublishWorld({ settings: { skills: { review: "workspace" } } });
    worlds.push(world);
    const packageRoot = world.write("skill", {
      name: "review",
      ...(args.publishInclude === undefined ? {} : { publishInclude: args.publishInclude }),
    });
    if (args.changelog !== undefined) {
      fs.writeFileSync(nodePath.join(packageRoot, "CHANGELOG.md"), args.changelog);
    }
    return world;
  };

  const warningsOf = (world: PublishWorld, preview: boolean) =>
    world
      .provide(runPublish(requestFor(world, { preview })))
      .pipe(
        Effect.map((outcome) =>
          changelogWarnings(publishDocument(outcome).execution.outcomes[0]?.archive?.warnings),
        ),
      );

  it.effect.each([
    [
      "a file with no entry for the version",
      { changelog: "# Changelog\n\n## 0.9.0\n" },
      [missingEntry],
    ],
    [
      "an entry only for a different version",
      { changelog: "# Changelog\n\n## 1.0.0-beta.1\n\n## 11.0.0\n" },
      [missingEntry],
    ],
    [
      "an entry only inside fenced code",
      { changelog: "# Changelog\n\n```md\n## 1.0.0\n```\n" },
      [missingEntry],
    ],
    [
      "a file the include selection leaves out",
      {
        changelog: "# Changelog\n\n## 1.0.0\n",
        publishInclude: ["/skill.json", "/src/"],
      },
      [notSelected],
    ],
    ["a dated entry for the version", { changelog: "# Changelog\n\n## 1.0.0 — 2026-11-14\n" }, []],
    [
      "a Keep a Changelog entry for the version",
      { changelog: "# Changelog\n\n## [Unreleased]\n\n## [1.0.0] - 2026-11-14\n" },
      [],
    ],
    ["no root changelog", {}, []],
  ] as const)("reports %s under preview and apply", ([, fixture, expected]) =>
    Effect.gen(function* () {
      const world = authored(fixture);
      expect(yield* warningsOf(world, true)).toEqual(expected);
      expect(yield* warningsOf(world, false)).toEqual(expected);
      expect(world.target.storedFiles()).toContain("extensions/@acme/skills/review/1.0.0.zip");
    }),
  );

  it.effect("says nothing about a version the Registry already has", () =>
    Effect.gen(function* () {
      const world = authored({ changelog: "# Changelog\n" });
      yield* world.provide(runPublish(requestFor(world, { preview: false })));
      const repeated = publishDocument(
        yield* world.provide(runPublish(requestFor(world, { preview: false }))),
      );
      expect(repeated.counts.published).toBe(0);
      expect(changelogWarnings(repeated.execution.outcomes[0]?.archive?.warnings)).toEqual([]);
    }),
  );

  it.effect("says nothing about a folder's changelog under --path", () =>
    Effect.gen(function* () {
      const world = makePublishWorld();
      worlds.push(world);
      const directory = nodePath.join(world.root, "upstream");
      fs.mkdirSync(directory, { recursive: true });
      fs.writeFileSync(nodePath.join(directory, "SKILL.md"), "# Review\n");
      fs.writeFileSync(nodePath.join(directory, "CHANGELOG.md"), "# Changelog\n\n## 0.1.0\n");
      const intent = {
        selectors: ["@acme/skills/review"],
        from: directory,
        packageVersion: "1.0.0",
      };
      for (const preview of [true, false]) {
        const document = publishDocument(
          yield* world.provide(runPublish(requestFor(world, { ...intent, preview }))),
        );
        const archive = document.execution.outcomes[0]?.archive;
        expect(archive?.included.map(({ path }) => path)).toContain("src/CHANGELOG.md");
        expect(changelogWarnings(archive?.warnings)).toEqual([]);
      }
    }),
  );
});
