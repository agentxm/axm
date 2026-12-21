---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/skills/handoff-preserves-selected-ownership.requirement.spec.md#management-handoff-transfers-only-verified-selected-installations"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Management handoff transfers only verified selected installations

## Statement

Explicit Skills-manager handoff shall transfer selected verified native installations and their source tracking into AXM, retire only their former manager records, and preserve unrelated records and unknown fields. Modified installations and stale ownership evidence shall be refused without changing either manager's state; content or folder hashes shall never be treated as historical Git commits.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A skill can have several consumers. The author needs to keep its intended meaning across their different native surfaces.

### Origin

Established as `cli/skills/handoff-preserves-selected-ownership`.

## Evidence

Platform checks using example, decision-table (per-change).

Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.

## Verification

- [Platform checks in handoff-preserves-selected-ownership.test.ts](<../../packages/core/workspace-features/src/lifecycle/handoff-preserves-selected-ownership.test.ts>)

---

[View source](<../../specs/requirements/cli/skills/handoff-preserves-selected-ownership.requirement.spec.md#management-handoff-transfers-only-verified-selected-installations>)
