/**
 * Canonical-extensions scanner: covers canonical AXM
 * (`agent_extensions/<owner>/<type-plural>/<name>/src/`) and external AXM
 * (`agent_extensions/<family>/<owner>/<plural-type>/<name>/`) materializations across
 * all extension types.
 *
 * Each occurrence carries the scanner-tier origin (`canonical-axm` |
 * `external-axm`) plus the extension type discriminator. Phase 7's per-subject
 * modules map these into subject-specific origin unions.
 */

import { expect, layer } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import {
  extensionTypes,
  manifestFilenameForType,
} from "@agentxm/extension-model/unstable/extensions/common";
import {
  buildFixture,
  resolveFixtureProjectLayout,
  type FixtureSpec,
} from "../__fixtures__/builder.js";
import { makeDiagnostics, type Warning } from "../diagnostics.js";
import { makeCanonicalExtensionsScanner } from "../scanners/canonical-extensions.js";

const WORKSPACE_ROOT = "/ws";
const USER_HOME = "/home/user";

const runScanner = (spec: FixtureSpec) =>
  Effect.gen(function* () {
    const deps = yield* buildFixture(spec);
    const ref = yield* Ref.make<ReadonlyArray<Warning>>([]);
    const diag = makeDiagnostics(ref);
    const layout = yield* resolveFixtureProjectLayout(deps);
    const occurrences = yield* makeCanonicalExtensionsScanner({
      fs: deps.fs,
      path: deps.path,
      workspaceRoot: spec.workspaceRoot,
      layout,
      diagnostics: diag,
    });
    return { occurrences, warnings: yield* Ref.get(ref) };
  });

layer(Path.layer, { excludeTestServices: true })("canonical-extensions scanner", (it) => {
  it.effect("observes every native kind co-located in one retained package", () =>
    Effect.gen(function* () {
      const manifests = Object.fromEntries(
        extensionTypes.map((type) => [
          `github.com/acme/tools/package/${manifestFilenameForType(type)}`,
          JSON.stringify({ owner: "@owner", type, name: "review", version: "1.0.0" }),
        ]),
      );
      const { occurrences } = yield* runScanner({
        workspaceRoot: WORKSPACE_ROOT,
        userHome: USER_HOME,
        project: {
          axmExtensions: {
            ...manifests,
            "github.com/acme/tools/package/src/SKILL.md": "# Review\n",
          },
        },
      });
      expect(occurrences.map((entry) => entry.type).sort()).toEqual([...extensionTypes].sort());
    }),
  );

  it.effect("observes native-only acquired packages without a src directory", () =>
    Effect.gen(function* () {
      const { occurrences } = yield* runScanner({
        workspaceRoot: WORKSPACE_ROOT,
        userHome: USER_HOME,
        project: {
          axmExtensions: {
            "registry.agentxm.ai/@owner/subagents/reviewer/subagent.json": JSON.stringify({
              owner: "@owner",
              type: "subagent",
              name: "reviewer",
              version: "1.0.0",
              implementations: { codex: { kind: "native", source: "native/research.toml" } },
            }),
            "registry.agentxm.ai/@owner/subagents/reviewer/native/research.toml":
              'name = "research"',
          },
        },
      });
      expect(occurrences).toHaveLength(1);
      expect(occurrences[0]).toMatchObject({
        type: "subagent",
        name: "reviewer",
        subjectFileExists: true,
        contentLocation: "/ws/agent_extensions/registry.agentxm.ai/@owner/subagents/reviewer",
      });
    }),
  );

  it.effect("emits a portable skill without fabricating native package identity", () =>
    Effect.gen(function* () {
      const { occurrences } = yield* runScanner({
        workspaceRoot: WORKSPACE_ROOT,
        userHome: USER_HOME,
        project: {
          axmExtensions: {
            "github/acme/toolkit/.agents/skills/external-skill/SKILL.md":
              "---\nname: external-skill\ndescription: External\n---\n# external\n",
          },
        },
      });
      expect(occurrences).toHaveLength(1);
      expect(occurrences[0]).toMatchObject({
        origin: "external-axm",
        type: "skill",
        name: "external-skill",
        owner: null,
      });
    }),
  );
});
