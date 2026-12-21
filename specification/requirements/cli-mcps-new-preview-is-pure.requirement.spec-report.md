---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/new/preview-is-pure.requirement.spec.md#new-mcp-server-preview-describes-the-scaffold-without-changing-any-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# New MCP server preview describes the scaffold without changing any state

## Statement

When mcps new runs in preview mode for a name that is not yet authored, it shall report the inactive extension and settings it would create with a previewed outcome and shall not change settings, the authored source root, or agent MCP configuration.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Authoring and creation](<../goals.md#authoring-and-creation>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/mcps/new/preview-is-pure`.

- [`packages/core/workspace-features/src/authoring/create/scaffolds/mcp-server.ts`](<../../packages/core/workspace-features/src/authoring/create/scaffolds/mcp-server.ts>)

## Evidence

Platform checks using example (per-change).

Purity is a property of the creation use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write — settings, authored root, and agent MCP config — that could have happened.

## Verification

- [Platform checks in preview-is-pure.test.ts](<../../packages/core/workspace-features/src/authoring/create/mcp-connections/preview-is-pure.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/new/preview-is-pure.requirement.spec.md#new-mcp-server-preview-describes-the-scaffold-without-changing-any-state>)
