import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach } from "vitest";

import { codingAgentFromDescriptor } from "@agentxm/workspace-kernel/agent-adapters";
import {
  CodingAgentRepository,
  type CodingAgentRepositoryService,
} from "@agentxm/workspace-kernel/projection";
import { makeCodingAgentRepository } from "@agentxm/workspace-kernel/projection/testing";

import { lintProject, lintProjectWithHome, lintServices } from "../../test-helpers.js";
import { makeLintWorkspace } from "../../testing.js";

const RULE_ID = "workspace/agent-content-has-settings";
const skill = (name: string) => `---\nname: ${name}\ndescription: Fixture\n---\n# Skill\n`;

// Four explicit readers exercise grouping and count formatting independently
// of which vendors happen to read a shared directory in the current catalog.
// Instruction-file discovery separately reads the canonical descriptor catalog.
const readers = (["claude-code", "cursor", "gemini-cli", "opencode"] as const).map((id) =>
  codingAgentFromDescriptor({
    id,
    name: id,
    detection: { project: { markers: [] }, user: { markers: [] } },
    skills: {
      scopes: ["project"],
      writerSupported: false,
      locations: [
        {
          scope: "project",
          root: "project",
          path: ".fixture/skills",
          shape: "directory",
          role: "primary",
          status: "canonical",
          applicability: { kind: "always" },
          provenance: { kind: "capability-sources" },
        },
      ],
    },
  }),
);
const readerRepository = {
  ...makeCodingAgentRepository([]),
  all: Effect.succeed(readers),
} satisfies CodingAgentRepositoryService;

describe("Agent content without settings", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("reports agent content only while the folder has no settings and is not home", () => {
    const project = makeLintWorkspace({
      files: { "CLAUDE.md": "# Guidance\n", ".fixture/skills/foo/SKILL.md": skill("foo") },
    });
    project.remove("axm.json");
    const home = makeLintWorkspace();
    cleanups.push(project.cleanup, home.cleanup);
    const ruleFindings = (findings: ReadonlyArray<{ readonly ruleId: string }>) =>
      findings.filter(({ ruleId }) => ruleId === RULE_ID);
    return Effect.gen(function* () {
      const before = project.snapshot();
      const { document } = yield* lintProjectWithHome(project, home.root);
      const reported = ruleFindings(document.findings);
      expect(reported).toHaveLength(2);
      expect(
        document.findings
          .filter(({ ruleId }) => ruleId === RULE_ID)
          .map(({ severity, message, location }) => ({ severity, message, file: location?.file })),
      ).toEqual(
        expect.arrayContaining([
          {
            severity: "warning",
            message:
              "Agent instruction file CLAUDE.md for claude-code exists in a folder without project workspace settings (axm.json).",
            file: "CLAUDE.md",
          },
          {
            severity: "warning",
            message:
              "Agent skills directory .fixture/skills with 1 entry for 4 agents exists in a folder without project workspace settings (axm.json).",
            file: ".fixture/skills",
          },
        ]),
      );
      expect(project.snapshot()).toEqual(before);

      const asHome = yield* lintProject(project);
      expect(ruleFindings(asHome.document.findings)).toEqual([]);

      project.writeSettings({});
      const configured = yield* lintProjectWithHome(project, home.root);
      expect(ruleFindings(configured.document.findings)).toEqual([]);
    }).pipe(
      Effect.provideService(CodingAgentRepository, readerRepository),
      Effect.provide(lintServices(project)),
    );
  });
});
