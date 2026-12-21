/**
 * Transport checks for `axm publish`.
 *
 * Selection, preflight, source-state, settlement, and authorization rules are
 * accepted in `packages/core/workspace-features/src/publishing/**\/*.spec.ts`.
 * These cases cover what the command shell alone decides: the exit code an
 * unconfirmed or blocked publication ends with, so automation never reads one
 * as a success, and the recovery command that must replay the same registry,
 * content selection, and visibility.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import { AuthClientTest, DeviceLoginInteractionTest } from "@agentxm/registry-access/testing";
import { renderConfirmationRecoveryCommand } from "@agentxm/workspace-kernel/operations";
import { afterEach, beforeEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import { GitDirectoryComparison } from "@agentxm/workspace-kernel/sources";
import { GitDirectoryComparisonLive } from "@agentxm/workspace-kernel/sources/live";

import {
  makeWorkspaceHandlerTestContext,
  withCommandRoute,
} from "../../test-support/test-helpers.js";
import { exactVersion, extensionName, handle } from "../../test-support/test-stubs.js";
import { emitPublishResult } from "./result.js";
import { normalizePublishResult } from "@agentxm/workspace-features/publishing";
import {
  handleRootPublish,
  makeExactPublishRecovery,
  type RootPublishHandlerArgs,
} from "./command.js";

const args = (
  registry: string,
  overrides?: Partial<RootPublishHandlerArgs>,
): RootPublishHandlerArgs => ({
  selectors: [],
  owners: [],
  types: [],
  excludes: [],
  registry: Option.some(registry),
  backfill: false,
  acceptWarnings: false,
  preview: true,
  scope: "project",
  visibility: Option.none(),
  includeDependencies: false,
  ...overrides,
});

describe("root publish", () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "axm-root-publish-test-"));
    fs.mkdirSync(path.join(tempDir, ".axm"), { recursive: true });
    fs.mkdirSync(path.join(tempDir, "registry"), { recursive: true });
    fs.writeFileSync(path.join(tempDir, "axm.lock"), "version = 1\n");
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  const makeContext = (machine = false) => {
    const context = makeWorkspaceHandlerTestContext({
      machine,
      wsOptions: { projectRoot: tempDir },
    });
    return {
      ...context,
      provide: Effect.provide(
        Layer.mergeAll(
          context.fullLayer,
          AuthClientTest(),
          DeviceLoginInteractionTest().layer,
          Layer.provide(GitDirectoryComparisonLive, context.fullLayer),
        ),
      ),
    };
  };

  const writeReviewSkill = () => {
    fs.writeFileSync(
      path.join(tempDir, "axm.json"),
      JSON.stringify({
        sources: [
          {
            name: "publication",
            type: "registry",
            location: pathToFileURL(path.join(tempDir, "registry")).href,
          },
        ],
        owner: "@acme",
        agents: [],
        skills: { review: "workspace" },
      }),
    );
    const skillDir = path.join(tempDir, "skills", "review");
    fs.mkdirSync(path.join(skillDir, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(skillDir, "skill.json"),
      JSON.stringify({ owner: "@acme", type: "skill", name: "review", version: "1.0.0" }),
    );
    fs.writeFileSync(
      path.join(skillDir, "src", "SKILL.md"),
      "---\nname: review\ndescription: Review code\n---\n\n# Review\n",
    );
  };

  it.effect("blocks on a source that differs from Git HEAD and ends with its exit code", () => {
    writeReviewSkill();
    const { provide, rendererState } = makeContext();
    const differsFromHead = Effect.provideService(GitDirectoryComparison, {
      compare: ({ directory }) =>
        Effect.succeed(
          Option.some({
            repositoryRoot: path.dirname(path.dirname(directory)),
            repositoryDirectory: `skills/${path.basename(directory)}`,
            headRevision: "0123456789abcdef0123456789abcdef01234567",
            differences: [{ path: "src/SKILL.md", change: "modified" }],
          }),
        ),
    });

    return provide(
      Effect.gen(function* () {
        const exit = yield* handleRootPublish(args("publication", { preview: false })).pipe(
          differsFromHead,
          withCommandRoute("publish"),
          Effect.exit,
        );

        // The reported outcome is the whole report: the invocation ends with
        // its exit code, not with a second problem on stderr.
        expect(exit).toEqual(Exit.succeed({ _tag: "ProcessOutcome", exitCode: 2 }));
        const report = rendererState.docs.map((entry) => entry.doc).join("");
        expect(report).toContain("src/SKILL.md");
        expect(report).toContain("axm publish --registry publication --non-interactive --preview");
        expect(report).toContain("git status --short");
      }),
    );
  });

  it.effect("does not report a partly unconfirmed publication as a success", () => {
    const { provide, rendererState } = makeContext(true);

    return provide(
      Effect.gen(function* () {
        yield* emitPublishResult(
          normalizePublishResult({
            mode: "apply",
            results: [
              {
                id: "@acme/skills/review",
                owner: handle("@acme"),
                type: "skill",
                name: extensionName("review"),
                version: exactVersion("1.0.0"),
                action: "publish",
                phase: "upload_execution",
                status: "unknown",
                reason: "settlement_unresolved",
                settlement: "unresolved",
              },
              {
                id: "@acme/skills/confirmed",
                owner: handle("@acme"),
                type: "skill",
                name: extensionName("confirmed"),
                version: exactVersion("1.0.0"),
                action: "publish",
                phase: "upload_execution",
                status: "success",
                reason: "selected",
              },
            ],
          }),
          {},
        );

        expect(rendererState.results[0]).toMatchObject({
          mode: "apply",
          outcome: "partial",
        });
        expect(rendererState.results[0]?.ok).toBe(false);
      }),
    );
  });
});

describe("publish recovery", () => {
  it.effect("replays the registry, content selection, and visibility of the original run", () =>
    Effect.gen(function* () {
      const recovery = yield* makeExactPublishRecovery(
        {
          from: "/workspace/upstream",
          fileInclude: ["**", "!*.test.ts"],
          fileExclude: ["/drafts/"],
          extensionVersion: "1.2.3",
          registry: Option.some("private"),
          backfill: true,
          acceptWarnings: true,
          visibility: Option.some("private"),
        },
        ["@acme/skills/review", "@acme/packs/toolkit"],
      );
      expect(renderConfirmationRecoveryCommand(recovery, { approval: "none" })).toBe(
        "axm publish --registry private --path /workspace/upstream --extension-version 1.2.3 --include-path '**' --include-path '!*.test.ts' --exclude-path /drafts/ --backfill --accept-warnings --visibility private @acme/skills/review @acme/packs/toolkit",
      );
    }).pipe(withCommandRoute("publish")),
  );
});
