---
type: requirement-spec
id: cli_skills_install_preserves-authored-official-skill
verification:
  - name: "Acceptance platform checks in preserves-authored-official-skill.test.ts"
    source: ../../../../../packages/core/workspace-features/src/lifecycle/install/skills/preserves-authored-official-skill.test.ts
  - name: "Additional process checks in workspace-authoring-observations.e2e.test.ts"
    source: ../../../../../apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts
---

# Bundled official-skill recovery never overwrites a workspace-authored official skill

## Statement

When the workspace authors a skill named axm, installing the bundled official AXM skill shall be blocked before any change in preview and in a forced apply, even beside another copy of the official skill, shall name the authored skill as the cause, and shall leave configuration, lock state, the authored source, and every other copy byte-for-byte intact.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A skill can have several consumers. The author needs to keep its intended meaning across their different native surfaces.

### Origin

Established as `cli/skills/install/preserves-authored-official-skill`.

- Supersedes `cli/skills/install/bundled-recovery-converges`.

## Evidence

Platform checks using example (per-change).

Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.

The public grammar creates extensions on disk, selects exact candidates in two-extension directories, and preserves authored bytes when imported, forked, or refused.
