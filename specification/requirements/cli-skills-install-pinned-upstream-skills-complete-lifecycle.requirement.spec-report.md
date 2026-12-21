---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/skills/install/pinned-upstream-skills-complete-lifecycle.requirement.spec.md#pinned-upstream-skill-layouts-complete-acquisition-and-management-without-conversion"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Pinned upstream skill layouts complete acquisition and management without conversion

## Statement

For the pinned compatibility corpus, AXM shall install each selected upstream skill directory without rewriting its contents, retain its supporting files and native metadata, restore or explicitly update the accepted payload, and remove only its managed installation while preserving upstream source bytes.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A skill can have several consumers. The author needs to keep its intended meaning across their different native surfaces.

### Origin

Established as `cli/skills/install/pinned-upstream-skills-complete-lifecycle`.

## Evidence

Platform checks using example, decision-table (per-change).

Pinned upstream payloads exercise the public lifecycle services with real directories and agent projections; source instructions are data and are never executed.

## Verification

- [Platform checks in pinned-upstream-skills-complete-lifecycle.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/skills/pinned-upstream-skills-complete-lifecycle.test.ts>)

---

[View source](<../../specs/requirements/cli/skills/install/pinned-upstream-skills-complete-lifecycle.requirement.spec.md#pinned-upstream-skill-layouts-complete-acquisition-and-management-without-conversion>)
