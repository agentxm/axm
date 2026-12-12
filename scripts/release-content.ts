import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import { EXPECTED_CONTENT_ASSETS, validateReleaseContentAssets } from "./release-checksums.js";

export const RELEASE_CONTENT_ARTIFACT_PREFIX = "axm-release-content";
const RELEASE_CONTENT_DIRECTORY = "release-content";

export const RELEASE_CONTENT_SOURCES = {
  "install.sh": "apps/cli/site-content/install.sh",
  "install.ps1": "apps/cli/site-content/install.ps1",
  "install.cmd": "apps/cli/site-content/install.cmd",
  "install.md": "apps/cli/site-content/install.md",
  "agent-catalog.json": "apps/cli/site-content/__generated__/agent-catalog/agent-catalog.json",
  "cli-reference.json": "apps/cli/site-content/__generated__/cli-reference/cli-reference.json",
  "agent-extensions.schema.json":
    "apps/cli/site-content/__generated__/schemas/agent-extensions.schema.json",
  "axm-lock.schema.json": "apps/cli/site-content/__generated__/schemas/axm-lock.schema.json",
  "hook.schema.json": "apps/cli/site-content/__generated__/schemas/hook.schema.json",
  "knowledge.schema.json": "apps/cli/site-content/__generated__/schemas/knowledge.schema.json",
  "machine-output.schema.json":
    "apps/cli/site-content/__generated__/schemas/machine-output.schema.json",
  "mcp.schema.json": "apps/cli/site-content/__generated__/schemas/mcp.schema.json",
  "pack.schema.json": "apps/cli/site-content/__generated__/schemas/pack.schema.json",
  "rule.schema.json": "apps/cli/site-content/__generated__/schemas/rule.schema.json",
  "settings.schema.json": "apps/cli/site-content/__generated__/schemas/settings.schema.json",
  "skill.schema.json": "apps/cli/site-content/__generated__/schemas/skill.schema.json",
  "subagent.schema.json": "apps/cli/site-content/__generated__/schemas/subagent.schema.json",
} satisfies Readonly<Record<(typeof EXPECTED_CONTENT_ASSETS)[number], string>>;

export const releaseContentArtifactName = (sha: string): string =>
  `${RELEASE_CONTENT_ARTIFACT_PREFIX}-${sha}`;

export const produceReleaseContent = Effect.fnUntraced(function* (
  sourceRoot: string,
  outputDirectory: string,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  yield* fs.makeDirectory(outputDirectory, { recursive: true });
  for (const name of EXPECTED_CONTENT_ASSETS)
    yield* fs.copyFile(
      path.join(sourceRoot, RELEASE_CONTENT_SOURCES[name]),
      path.join(outputDirectory, name),
    );
  yield* validateReleaseContentAssets(outputDirectory);
});

if (import.meta.main)
  NodeRuntime.runMain(
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const directory = path.resolve(RELEASE_CONTENT_DIRECTORY);
      yield* produceReleaseContent(path.resolve(import.meta.dirname, ".."), directory);
      yield* Console.log(
        `Produced ${EXPECTED_CONTENT_ASSETS.length} release content assets in ${directory}`,
      );
    }).pipe(Effect.provide(NodeServices.layer)),
  );
