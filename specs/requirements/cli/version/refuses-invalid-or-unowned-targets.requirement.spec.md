---
type: requirement-spec
id: cli_version_refuses-invalid-or-unowned-targets
verification:
  - name: "Platform checks in refuses-invalid-or-unowned-targets.test.ts"
    source: ../../../../packages/core/workspace-features/src/authoring/version/refuses-invalid-or-unowned-targets.test.ts
---

# Version refuses invalid versions and extensions outside workspace authorship

## Statement

When a version request has an invalid target identity or version, or does not identify a matching workspace-authored extension, AXM shall refuse it without changing package content or workspace declarations.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Authoring and creation](../../../axm.system.spec.md#authoring-and-creation)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A version is a promise about a specific release. Authors need to know which manifest they are revising.

### Origin

Established as `cli/version/refuses-invalid-or-unowned-targets`.

- [`apps/cli/src/root/version/command.ts`](../../../../apps/cli/src/root/version/command.ts)

## Evidence

Platform checks using example, decision-table (per-change).

Every one of these refusals is settled by the version use case before its transaction opens, so a real project workspace shows the typed refusal and a byte-identical tree.
