---
type: requirement-spec
id: cli_skills_install_pinned-upstream-skills-complete-lifecycle
verification:
  - name: "Platform checks in pinned-upstream-skills-complete-lifecycle.test.ts"
    source: ../../../../../packages/core/workspace-features/src/lifecycle/install/skills/pinned-upstream-skills-complete-lifecycle.test.ts
---

# Pinned upstream skill layouts complete acquisition and management without conversion

## Statement

For the pinned compatibility corpus, AXM shall install each selected upstream skill directory without rewriting its contents, retain its supporting files and native metadata, restore or explicitly update the accepted payload, and remove only its managed installation while preserving upstream source bytes.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Extension adoption](../../../../axm.system.spec.md#extension-adoption)
- [Trustworthy distribution](../../../../axm.system.spec.md#trustworthy-distribution)
- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)

## Rationale

A skill can have several consumers. The author needs to keep its intended meaning across their different native surfaces.

### Origin

Established as `cli/skills/install/pinned-upstream-skills-complete-lifecycle`.

## Evidence

Platform checks using example, decision-table (per-change).

Pinned upstream payloads exercise the public lifecycle services with real directories and agent projections; source instructions are data and are never executed.
