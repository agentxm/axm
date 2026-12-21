---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/skills/acquisition/plugin-skills-respect-package-layout.requirement.spec.md#plugin-skill-discovery-retains-package-context-and-declared-layout"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Plugin skill discovery retains package context and declared layout

## Statement

AXM shall retain the package root and selected component paths for supported vendor plugins, augment Claude's default skill directory with declared paths, apply Cursor's replacement paths and Codex's recursive explicit-root discovery separately from Claude's defaults, and refuse declared skill paths that escape the package. A generic plugin.json, hooks.json or foreign MCP configuration shall neither establish a package boundary nor activate executable content. Explicit selection of an invalid MCP manifest shall fail.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `skills/acquisition/plugin-skills-respect-package-layout`.

## Evidence

Platform checks using example (per-change).

Real files and symlinks establish manifest interpretation and physical containment through public discovery.

## Verification

- [Platform checks in plugin-skills-respect-package-layout.test.ts](<../../packages/core/workspace-kernel/src/sources/plugin-skills-respect-package-layout.test.ts>)

---

[View source](<../../specs/requirements/skills/acquisition/plugin-skills-respect-package-layout.requirement.spec.md#plugin-skill-discovery-retains-package-context-and-declared-layout>)
