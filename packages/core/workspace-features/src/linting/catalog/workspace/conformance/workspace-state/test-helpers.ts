import { NativeLocationError } from "@agentxm/workspace-kernel/locations";
import {
  nativeOutputLinksResolveRule,
  nativeOutputsReadableRule,
} from "../../native-output-health.js";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Result from "effect/Result";

import {
  ProjectionUnitPathSchema,
  type InstallRootInventory,
  type InstalledPackageEntry,
} from "@agentxm/workspace-kernel/workspace-state";
import {
  projectionOutputDigest,
  type AgentOutputInventory,
  type AgentOutputObservation,
  type ProjectionInvariantFact,
} from "@agentxm/workspace-kernel/projection";
import type { AgentContentEntry } from "../../../../run/agent-scopes.js";
import type { WorkspaceRuleContext } from "../../../../workspace-context.js";
import { agentContentHasSettingsRule } from "../../agent-content-has-settings.js";
import { exposedAxmSkillCompatibleRule } from "../../exposed-axm-skill-compatible.js";
import { projectOutputsNotShadowedRule } from "../../project-outputs-not-shadowed.js";
import { userOutputsHaveSettingsRule } from "../../user-outputs-have-settings.js";
import { agentsDetectedDeclaredRule } from "../../agents-detected-declared.js";
import { agentsProjectionsStaleRule } from "../../agents-projections-stale.js";
import { axmSkillDeclaredRule } from "../../axm-skill-declared.js";
import { axmSkillCompatibleRule } from "../../axm-skill-compatible.js";
import { knowledgeStateValidRule } from "../../knowledge-state-valid.js";
import { managedFileUnownedRule } from "../../managed-file-unowned.js";
import { installedButNotConfiguredRule } from "../../installed-but-not-configured.js";
import { authoredPackageDeclaredRule } from "../../authored-package-declared.js";
import { installRootEntriesRecognizedRule } from "../../install-root-entries-recognized.js";
import { projectionOwnershipValidRule } from "../../projection-ownership-valid.js";
import { projectionContributorsRenderedRule } from "../../projection-contributors-rendered.js";
import { projectionModifiedRule } from "../../projection-modified.js";
import { unknownAxmFenceRule } from "../../unknown-axm-fence.js";
import { settingsKeysRecognizedRule } from "../../settings-keys-recognized.js";
import {
  contextFor,
  validLockfile,
  validSettings,
  type WorkspaceRuleConformanceCase,
} from "../test-helpers.js";
import {
  AXM_SKILL_CLI_VERSION_METADATA_KEY,
  AXM_SKILL_CLI_VERSION_RANGE_METADATA_KEY,
  evaluateAxmSkillCompatibility,
} from "@agentxm/cli-maintenance/official-skill/domain";

export const settingsKeysRecognizedConformance: WorkspaceRuleConformanceCase = {
  rule: settingsKeysRecognizedRule,
  satisfied: () => contextFor({ settings: validSettings(), lockfile: validLockfile }),
  violated: () =>
    contextFor({ settings: validSettings({ telemetry: false }), lockfile: validLockfile }),
  expectedFindings: [
    {
      message:
        "Workspace settings has unrecognized top-level key 'telemetry'. The current settings schema does not recognize this key.",
      location: { file: "axm.json" },
    },
  ],
  inapplicable: () => contextFor({ settings: { _tag: "absent" }, lockfile: { _tag: "absent" } }),
};

const detectedAgentContext = (present: boolean) =>
  contextFor({ settings: validSettings({ agents: [] }), lockfile: validLockfile }).pipe(
    Effect.map(
      (context) =>
        ({
          ...context,
          workspace: {
            ...context.workspace,
            agents: {
              ...context.workspace.agents,
              detected: Effect.succeed(
                present
                  ? [
                      {
                        scope: "project",
                        agentId: "cursor",
                        status: "unmanaged-present",
                        present: true,
                        declared: Option.none(),
                        actual: Option.none(),
                      },
                    ]
                  : [],
              ),
            },
          },
        }) satisfies WorkspaceRuleContext,
    ),
  );

export const agentsDetectedDeclaredConformance: WorkspaceRuleConformanceCase = {
  rule: agentsDetectedDeclaredRule,
  satisfied: () => detectedAgentContext(false),
  violated: () => detectedAgentContext(true),
  expectedFindings: [
    {
      message: "Agent 'cursor' is present on disk but missing from `settings.agents[]`.",
      location: { file: "axm.json" },
    },
  ],
  inapplicable: () =>
    detectedAgentContext(true).pipe(
      Effect.map(
        (context) =>
          ({
            ...context,
            subject: { root: "/workspace", scope: "user" },
          }) satisfies WorkspaceRuleContext,
      ),
    ),
};

const staleAgentProjection: AgentOutputInventory["ownedResidue"][number] = {
  extensionType: "skill",
  containerPath: "/workspace/.agents/skills",
  path: "/workspace/.agents/skills/review",
  entryName: "review",
  claimantAgentIds: ["universal"],
  ownership: "owned",
  proof: "copied-directory-receipt",
  desired: false,
};

const agentProjectionContext = (ownedResidue: AgentOutputInventory["ownedResidue"]) =>
  contextFor({ settings: validSettings(), lockfile: validLockfile }).pipe(
    Effect.map(
      (context) =>
        ({
          ...context,
          agentOutputs: Effect.succeed({
            outputs: ownedResidue,
            ownedResidue,
            unownedFootprints: [],
            diagnostics: [],
          }),
        }) satisfies WorkspaceRuleContext,
    ),
  );

export const agentsProjectionsStaleConformance: WorkspaceRuleConformanceCase = {
  rule: agentsProjectionsStaleRule,
  satisfied: () => agentProjectionContext([]),
  violated: () => agentProjectionContext([staleAgentProjection]),
  expectedFindings: [
    {
      message: "AXM installed skill 'review', but the current settings no longer require it here.",
      location: { file: "/workspace/.agents/skills/review" },
    },
  ],
  inapplicable: () => contextFor({ settings: validSettings(), lockfile: validLockfile }),
};

const ownershipContext = (
  issues: ReadonlyArray<{
    readonly kind: "managed-file-unowned";
    readonly path: string;
    readonly detail: string;
  }>,
) =>
  contextFor({ settings: validSettings(), lockfile: validLockfile }).pipe(
    Effect.map(
      (context) =>
        ({ ...context, ownership: Effect.succeed(issues) }) satisfies WorkspaceRuleContext,
    ),
  );

export const managedFileUnownedConformance: WorkspaceRuleConformanceCase = {
  rule: managedFileUnownedRule,
  satisfied: () => ownershipContext([]),
  violated: () =>
    ownershipContext([
      {
        kind: "managed-file-unowned",
        path: "/workspace/.claude/agents/manual.md",
        detail: "Agent subagent file is not a declared Subagent at this path.",
      },
    ]),
  expectedFindings: [
    {
      message: "Agent subagent file is not a declared Subagent at this path.",
      location: { file: ".claude/agents/manual.md" },
    },
  ],
  inapplicable: () => contextFor({ settings: validSettings(), lockfile: validLockfile }),
};

const projectionContext = (ownershipValid: boolean) =>
  contextFor({ settings: validSettings(), lockfile: validLockfile }).pipe(
    Effect.map(
      (context) =>
        ({
          ...context,
          projections: {
            facts: Effect.succeed([
              {
                predicate: "workspace/projection-current",
                subject: {
                  unitId: "rule:instructions-region",
                  path: "AGENTS.md#rules",
                  scope: "project",
                  owner: "@agentxm/rules/instructions",
                },
                authority: {
                  source: "desired-state-graph",
                  contributors: ["@acme/rules/alpha", "@acme/rules/beta"],
                },
                observation: ownershipValid
                  ? { status: "current", contributors: ["@acme/rules/alpha", "@acme/rules/beta"] }
                  : {
                      status: "unavailable",
                      contributors: [],
                      reasonCode: "invalid-ownership",
                      message:
                        'AXM cannot safely update its section in AGENTS.md: AXM region "rules" has nested fences',
                    },
                expectation: {
                  status: "current",
                  contributors: ["@acme/rules/alpha", "@acme/rules/beta"],
                },
              } satisfies ProjectionInvariantFact,
            ]),
          },
        }) satisfies WorkspaceRuleContext,
    ),
  );

export const projectionOwnershipValidConformance: WorkspaceRuleConformanceCase = {
  rule: projectionOwnershipValidRule,
  satisfied: () => projectionContext(true),
  violated: () => projectionContext(false),
  expectedFindings: [
    {
      message:
        'AXM cannot safely update its section in AGENTS.md: AXM region "rules" has nested fences',
    },
  ],
  inapplicable: () => contextFor({ settings: validSettings(), lockfile: validLockfile }),
};

const projectionOutputsContext = (modified: boolean) =>
  contextFor({
    settings: validSettings({
      agents: ["claude-code"],
      instructionFiles: { fileName: "AGENTS.md" },
    }),
    lockfile: validLockfile,
  }).pipe(
    Effect.flatMap((context) =>
      Effect.gen(function* () {
        return {
          ...context,
          projectionOutputs: Effect.succeed([
            Result.succeed({
              kind: "instructions",
              path: ProjectionUnitPathSchema.make("CLAUDE.md"),
              recorded: yield* projectionOutputDigest("# Shared\n"),
              observed: yield* projectionOutputDigest(
                modified ? "# Shared, edited\n" : "# Shared\n",
              ),
            }),
          ]),
        } satisfies WorkspaceRuleContext;
      }),
    ),
  );

export const projectionModifiedConformance: WorkspaceRuleConformanceCase = {
  rule: projectionModifiedRule,
  satisfied: () => projectionOutputsContext(false),
  violated: () => projectionOutputsContext(true),
  expectedFindings: [
    {
      message:
        "`CLAUDE.md` differs from what AXM last wrote; AXM replaces it when its inputs change. Edit `AGENTS.md`; the alias is a copy of it.",
      location: { file: "CLAUDE.md" },
    },
  ],
  inapplicable: () => contextFor({ settings: validSettings(), lockfile: validLockfile }),
};

const unknownFencesContext = (present: boolean) =>
  contextFor({ settings: validSettings(), lockfile: validLockfile }).pipe(
    Effect.map(
      (context) =>
        ({
          ...context,
          unknownFences: Effect.succeed(
            present
              ? [
                  Result.succeed({
                    path: "AGENTS.md",
                    line: 4,
                    name: "future",
                    edge: "open" as const,
                  }),
                ]
              : [],
          ),
        }) satisfies WorkspaceRuleContext,
    ),
  );

export const unknownAxmFenceConformance: WorkspaceRuleConformanceCase = {
  rule: unknownAxmFenceRule,
  satisfied: () => unknownFencesContext(false),
  violated: () => unknownFencesContext(true),
  expectedFindings: [
    {
      message:
        "`AGENTS.md:5` has AXM fence `axm:future`, which is not a region AXM manages; it is left untouched.",
      location: { file: "AGENTS.md", line: 5 },
    },
  ],
  inapplicable: () => contextFor({ settings: validSettings(), lockfile: validLockfile }),
};

const exclusionContext = (excluded: boolean) =>
  contextFor({ settings: validSettings(), lockfile: validLockfile }).pipe(
    Effect.map(
      (context) =>
        ({
          ...context,
          projections: {
            facts: Effect.succeed([
              {
                predicate: "workspace/projection-current",
                subject: {
                  unitId: "knowledge:discovery-region",
                  path: "AGENTS.md#knowledge",
                  scope: "project",
                  owner: "@agentxm/knowledge/discovery",
                },
                authority: {
                  source: "desired-state-graph",
                  contributors: ["@acme/knowledge/alpha"],
                },
                observation: {
                  status: "current",
                  ...(excluded
                    ? {
                        exclusions: [
                          {
                            contributor: "@acme/other-notes",
                            reason: "package-invalid",
                            detail: "src/index.md requires okf_version: 0.2 in YAML frontmatter",
                          },
                        ],
                      }
                    : {}),
                },
                expectation: { status: "current", contributors: ["@acme/knowledge/alpha"] },
              } satisfies ProjectionInvariantFact,
            ]),
          },
        }) satisfies WorkspaceRuleContext,
    ),
  );

export const projectionContributorsRenderedConformance: WorkspaceRuleConformanceCase = {
  rule: projectionContributorsRenderedRule,
  satisfied: () => exclusionContext(false),
  violated: () => exclusionContext(true),
  expectedFindings: [
    {
      message:
        "@acme/other-notes was left out of AGENTS.md because its package is invalid: src/index.md requires okf_version: 0.2 in YAML frontmatter. Fix the file and run `axm sync`.",
    },
  ],
  inapplicable: () => contextFor({ settings: validSettings(), lockfile: validLockfile }),
};

const skillCompatibility = (cliVersion: string) =>
  evaluateAxmSkillCompatibility({
    cliVersion,
    skill: {
      manifestVersion: "1.1.0",
      source: "@agentxm/skills/axm@1.1.0",
      authority: "registry",
      metadata: {
        [AXM_SKILL_CLI_VERSION_METADATA_KEY]: "1.1.0",
        [AXM_SKILL_CLI_VERSION_RANGE_METADATA_KEY]: ">=1.1.0 <1.2.0",
      },
    },
  });

const OFFICIAL_SKILL_PATH = "/workspace/agent_extensions/registry.agentxm.ai/@agentxm/skills/axm";

const assessedOfficialSkill = (cliVersion: string) =>
  ({
    _tag: "assessed",
    path: OFFICIAL_SKILL_PATH,
    authority: "registry",
    compatibility: skillCompatibility(cliVersion),
  }) as const;

const axmSkillContext = (cliVersion: string) =>
  contextFor({ settings: validSettings(), lockfile: validLockfile }).pipe(
    Effect.map(
      (context) =>
        ({
          ...context,
          officialAxmSkill: Effect.succeed(assessedOfficialSkill(cliVersion)),
        }) satisfies WorkspaceRuleContext,
    ),
  );

export const axmSkillCompatibleConformance: WorkspaceRuleConformanceCase = {
  rule: axmSkillCompatibleRule,
  satisfied: () => axmSkillContext("1.1.3"),
  violated: () => axmSkillContext("1.2.3"),
  expectedFindings: [
    {
      message:
        "AXM CLI 1.2.3 is outside the official AXM skill range >=1.1.0 <1.2.0. Reason: cli-version-incompatible. Target: AXM CLI 1.2.3 + official AXM skill 1.2.3. Next: `axm skills update axm --preview`.",
      location: { file: OFFICIAL_SKILL_PATH },
    },
  ],
  inapplicable: () => contextFor({ settings: validSettings(), lockfile: validLockfile }),
};

const axmSkillDeclarationContext = (declared: boolean) =>
  contextFor({ settings: validSettings(), lockfile: validLockfile }).pipe(
    Effect.map(
      (context) =>
        ({
          ...context,
          officialAxmSkill: Effect.succeed(
            declared ? assessedOfficialSkill("1.1.3") : ({ _tag: "undeclared" } as const),
          ),
        }) satisfies WorkspaceRuleContext,
    ),
  );

export const axmSkillDeclaredConformance: WorkspaceRuleConformanceCase = {
  rule: axmSkillDeclaredRule,
  satisfied: () => axmSkillDeclarationContext(true),
  violated: () => axmSkillDeclarationContext(false),
  expectedFindings: [
    {
      message:
        "This workspace does not declare the official AXM skill. Install it with `axm skills install @agentxm/skills/axm --bundled`.",
      location: { file: "axm.json" },
    },
  ],
  inapplicable: () => contextFor({ settings: validSettings(), lockfile: validLockfile }),
};

const knowledgeFiles = {
  "agentxm/@acme/knowledge/handbook/knowledge.json": JSON.stringify({
    owner: "@acme",
    type: "knowledge",
    name: "handbook",
    version: "1.0.0",
    format: { name: "okf", version: "0.2" },
    bundleRoot: "src",
  }),
  "agentxm/@acme/knowledge/handbook/src/index.md": "# Handbook\n",
};

export const knowledgeStateValidConformance: WorkspaceRuleConformanceCase = {
  rule: knowledgeStateValidRule,
  satisfied: () =>
    contextFor({
      settings: validSettings(),
      lockfile: {
        _tag: "valid",
        contents: {
          lockfileVersion: 1,
          skills: {},
          knowledge: {
            handbook: {
              source: { type: "path", path: "knowledge-source" },
              identity: { owner: "@acme", name: "handbook" },
              resolved: { tree: `sha256-tree-v2:${"0".repeat(64)}` },
              treeIntegrity: `sha256-tree-v2:${"0".repeat(64)}`,
            },
          },
        },
      },
      axmExtensions: knowledgeFiles,
    }),
  violated: () =>
    contextFor({
      settings: validSettings(),
      lockfile: { _tag: "absent" },
      axmExtensions: knowledgeFiles,
    }),
  expectedFindings: [
    {
      message:
        "Knowledge bundle 'handbook' is present in the install directory, but AXM could not verify that it manages the bundle.",
      location: { file: "agent_extensions" },
    },
  ],
  inapplicable: () => contextFor({ settings: validSettings(), lockfile: validLockfile }),
};

const installRootContext = (inventory: Partial<InstallRootInventory>) =>
  contextFor({ settings: validSettings(), lockfile: validLockfile }).pipe(
    Effect.map(
      (context) =>
        ({
          ...context,
          installRoot: Effect.succeed({
            root: "/workspace/agent_extensions",
            packages: [],
            leftovers: [],
            unrecognized: [],
            ...inventory,
          }),
        }) satisfies WorkspaceRuleContext,
    ),
  );

const leftoverPackage = {
  kind: "package",
  type: "skill",
  name: "review",
  owner: "@acme",
  sourceDirectory: "agentxm",
  path: "/workspace/agent_extensions/registry.agentxm.ai/@acme/skills/review",
  lockKey: "review",
  reached: false,
} as const satisfies InstalledPackageEntry;

export const installedButNotConfiguredConformance: WorkspaceRuleConformanceCase = {
  rule: installedButNotConfiguredRule,
  satisfied: () =>
    installRootContext({ packages: [{ ...leftoverPackage, reached: true }], leftovers: [] }),
  violated: () =>
    installRootContext({
      packages: [leftoverPackage],
      leftovers: [
        leftoverPackage,
        {
          ...leftoverPackage,
          lockKey: undefined,
          name: "draft",
          path: "/workspace/agent_extensions/registry.agentxm.ai/@acme/skills/draft",
        },
      ],
    }),
  expectedFindings: [
    {
      message:
        "Installed skill '@acme/skills/review' is not configured in project scope. Installed at agent_extensions/registry.agentxm.ai/@acme/skills/review (source directory agentxm, listed in the lockfile).",
      location: { file: "agent_extensions/registry.agentxm.ai/@acme/skills/review" },
    },
    {
      message:
        "Installed skill '@acme/skills/draft' is not configured in project scope. Installed at agent_extensions/registry.agentxm.ai/@acme/skills/draft (source directory agentxm, no lockfile entry).",
      location: { file: "agent_extensions/registry.agentxm.ai/@acme/skills/draft" },
    },
  ],
  inapplicable: () => contextFor({ settings: validSettings(), lockfile: validLockfile }),
};

const authoredPackagesContext = (declared: boolean) =>
  contextFor({ settings: validSettings(), lockfile: validLockfile }).pipe(
    Effect.map(
      (context) =>
        ({
          ...context,
          authoredPackages: Effect.succeed([
            {
              type: "rule",
              name: "style",
              owner: "@acme",
              version: "1.2.0",
              path: "/workspace/rules/style",
              declared,
            },
          ]),
        }) satisfies WorkspaceRuleContext,
    ),
  );

export const authoredPackageDeclaredConformance: WorkspaceRuleConformanceCase = {
  rule: authoredPackageDeclaredRule,
  satisfied: () => authoredPackagesContext(true),
  violated: () => authoredPackagesContext(false),
  expectedFindings: [
    {
      message:
        "Authored rule '@acme/rules/style' version 1.2.0 at rules/style is not declared in axm.json.",
      location: { file: "rules/style" },
    },
  ],
  inapplicable: () => contextFor({ settings: validSettings(), lockfile: validLockfile }),
};

export const installRootEntriesRecognizedConformance: WorkspaceRuleConformanceCase = {
  rule: installRootEntriesRecognizedRule,
  satisfied: () => installRootContext({ packages: [{ ...leftoverPackage, reached: true }] }),
  violated: () =>
    installRootContext({
      unrecognized: [
        { kind: "unrecognized", path: "/workspace/agent_extensions/notes.txt", entryKind: "file" },
      ],
    }),
  expectedFindings: [
    {
      message:
        "Unrecognized file agent_extensions/notes.txt in the project-scope install root is not an installed package or AXM staging.",
      location: { file: "agent_extensions/notes.txt" },
    },
  ],
  inapplicable: () => contextFor({ settings: validSettings(), lockfile: validLockfile }),
};

const skillOutput = (
  root: string,
  name: string,
  overrides: Partial<AgentOutputObservation> = {},
): AgentOutputObservation => ({
  extensionType: "skill",
  containerPath: `${root}/.claude/skills`,
  path: `${root}/.claude/skills/${name}`,
  entryName: name,
  claimantAgentIds: ["claude-code"],
  ownership: "unowned",
  desired: false,
  ...overrides,
});

const agentScopesContext = (args: {
  readonly project: ReadonlyArray<AgentOutputObservation>;
  readonly user: ReadonlyArray<AgentOutputObservation>;
  readonly userSettingsReadable?: boolean;
}) =>
  contextFor({ settings: validSettings(), lockfile: validLockfile }).pipe(
    Effect.map(
      (context) =>
        ({
          ...context,
          agentOutputs: Effect.succeed({
            outputs: args.project,
            ownedResidue: [],
            unownedFootprints: [],
            diagnostics: [],
          }),
          userScope: Effect.succeed({
            home: "/home/test",
            settingsPath: "/home/test/.axm/workspace/axm.json",
            settingsReadable: args.userSettingsReadable ?? true,
            outputs: args.user,
            diagnostics: [],
          }),
        }) satisfies WorkspaceRuleContext,
    ),
  );

export const projectOutputsNotShadowedConformance: WorkspaceRuleConformanceCase = {
  rule: projectOutputsNotShadowedRule,
  satisfied: () =>
    agentScopesContext({
      project: [skillOutput("/workspace", "axm")],
      user: [skillOutput("/home/test", "notes")],
    }),
  violated: () =>
    agentScopesContext({
      project: [skillOutput("/workspace", "axm")],
      user: [
        skillOutput("/home/test", "axm", { ownership: "owned", proof: "canonical-source-link" }),
      ],
    }),
  expectedFindings: [
    {
      message:
        "Project skill 'axm' at .claude/skills/axm has a same-named user-scope skill at ~/.claude/skills/axm for claude-code; both locations are read by these configured agents.",
      location: { file: ".claude/skills/axm" },
    },
  ],
  inapplicable: () =>
    agentScopesContext({
      project: [skillOutput("/workspace", "axm")],
      user: [skillOutput("/home/test", "axm", { claimantAgentIds: ["codex"] })],
    }),
};

export const nativeOutputLinksResolveConformance: WorkspaceRuleConformanceCase = {
  rule: nativeOutputLinksResolveRule,
  satisfied: () => agentScopesContext({ project: [skillOutput("/workspace", "axm")], user: [] }),
  violated: () =>
    agentScopesContext({
      project: [
        skillOutput("/workspace", "axm", {
          nativeEntry: Result.succeed({
            lexicalPath: "/workspace/.claude/skills/axm",
            entryPath: "/workspace/.claude/skills/axm",
            referentPath: undefined,
            kind: "symlink",
            linkTarget: "missing",
            device: undefined,
            inode: undefined,
            links: undefined,
          }),
        }),
      ],
      user: [],
    }),
  expectedFindings: [
    {
      message: "The link at .claude/skills/axm points to 'missing', which is missing.",
      location: { file: ".claude/skills/axm" },
    },
  ],
  inapplicable: () => agentScopesContext({ project: [], user: [] }),
};

export const nativeOutputsReadableConformance: WorkspaceRuleConformanceCase = {
  rule: nativeOutputsReadableRule,
  satisfied: () => agentScopesContext({ project: [skillOutput("/workspace", "axm")], user: [] }),
  violated: () =>
    agentScopesContext({
      project: [
        skillOutput("/workspace", "axm", {
          nativeEntry: Result.fail(
            new NativeLocationError({
              target: "/workspace/.claude/skills/axm",
              reason: "unreadable",
            }),
          ),
        }),
      ],
      user: [],
    }),
  expectedFindings: [
    {
      message: "AXM could not inspect .claude/skills/axm (unreadable).",
      location: { file: ".claude/skills/axm" },
    },
  ],
  inapplicable: () => agentScopesContext({ project: [], user: [] }),
};

export const userOutputsHaveSettingsConformance: WorkspaceRuleConformanceCase = {
  rule: userOutputsHaveSettingsRule,
  satisfied: () =>
    agentScopesContext({
      project: [],
      user: [
        skillOutput("/home/test", "axm", { ownership: "owned", proof: "canonical-source-link" }),
      ],
    }),
  violated: () =>
    agentScopesContext({
      project: [],
      user: [
        skillOutput("/home/test", "axm", { ownership: "owned", proof: "canonical-source-link" }),
        skillOutput("/home/test", "notes"),
      ],
      userSettingsReadable: false,
    }),
  expectedFindings: [
    {
      message:
        "User-level skill ~/.claude/skills/axm links to the source recorded by AXM, but the user workspace has no readable settings at ~/.axm/workspace/axm.json.",
      location: { file: "~/.claude/skills/axm" },
    },
  ],
  inapplicable: () => contextFor({ settings: validSettings(), lockfile: validLockfile }),
};

const agentContentContext = (args: {
  readonly settings: boolean;
  readonly entries: ReadonlyArray<AgentContentEntry>;
}) =>
  contextFor(
    args.settings
      ? { settings: validSettings(), lockfile: validLockfile }
      : { settings: { _tag: "absent" }, lockfile: { _tag: "absent" } },
  ).pipe(
    Effect.map(
      (context) =>
        ({ ...context, agentContent: Effect.succeed(args.entries) }) satisfies WorkspaceRuleContext,
    ),
  );

const unmanagedAgentContent: ReadonlyArray<AgentContentEntry> = [
  { kind: "instructions", path: "/workspace/CLAUDE.md", agentIds: ["claude-code"] },
  { kind: "skill", path: "/workspace/.claude/skills", entryCount: 2, agentIds: ["claude-code"] },
];

export const agentContentHasSettingsConformance: WorkspaceRuleConformanceCase = {
  rule: agentContentHasSettingsRule,
  satisfied: () => agentContentContext({ settings: false, entries: [] }),
  violated: () => agentContentContext({ settings: false, entries: unmanagedAgentContent }),
  expectedFindings: [
    {
      message:
        "Agent instruction file CLAUDE.md for claude-code exists in a folder without project workspace settings (axm.json).",
      location: { file: "CLAUDE.md" },
    },
    {
      message:
        "Agent skills directory .claude/skills with 2 entries for claude-code exists in a folder without project workspace settings (axm.json).",
      location: { file: ".claude/skills" },
    },
  ],
  inapplicable: () => agentContentContext({ settings: true, entries: unmanagedAgentContent }),
};

export const exposedAxmSkillCompatibleConformance: WorkspaceRuleConformanceCase = {
  rule: exposedAxmSkillCompatibleRule,
  satisfied: () =>
    contextFor({ settings: validSettings(), lockfile: validLockfile }).pipe(
      Effect.map((context) => ({ ...context, exposedOfficialSkills: [] })),
    ),
  violated: () =>
    contextFor({ settings: validSettings(), lockfile: validLockfile }).pipe(
      Effect.map(
        (context) =>
          ({
            ...context,
            exposedOfficialSkills: [
              {
                source: "/home/test/legacy",
                paths: ["/home/test/.claude/skills/axm"],
                agents: ["claude-code"],
                ownership: ["unowned"],
                compatibility: skillCompatibility("1.2.3"),
              },
            ],
          }) satisfies WorkspaceRuleContext,
      ),
    ),
  expectedFindings: [
    {
      message:
        "Exposed official AXM skill 1.1.0 at /home/test/legacy: AXM CLI 1.2.3 is outside the official AXM skill range >=1.1.0 <1.2.0. Read by claude-code through /home/test/.claude/skills/axm; ownership: unowned. This exposure does not establish declared-skill compatibility or AXM ownership. Preserve the content and review these discovery entries with their owner before retiring stale links and previewing axm skills install @agentxm/skills/axm --bundled in the appropriate scope.",
      location: { file: "/home/test/legacy" },
    },
  ],
  inapplicable: () => contextFor({ settings: validSettings(), lockfile: validLockfile }),
};
