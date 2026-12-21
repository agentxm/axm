---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publication-uses-explicit-registry-target.requirement.spec.md#publication-uses-the-explicitly-selected-registry"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Publication uses the explicitly selected Registry

## Statement

When exactly one Registry target is supplied for publication — a configured Registry by name, or an absolute HTTP(S) URL without credentials, query or fragment — AXM shall direct the admitted publication to that Registry and refuse a target it cannot resolve without publishing anywhere.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `cli/publication-uses-explicit-registry-target`.

- [`apps/cli/src/root/publish/command.ts`](<../../apps/cli/src/root/publish/command.ts>)

- [`apps/cli/src/root/publish/per-type-command.ts`](<../../apps/cli/src/root/publish/per-type-command.ts>)

## Evidence

Platform checks using decision-table, example (per-change).

The publish use case resolves the target against the workspace's configured sources; real file Registries distinguish configured targets; an HTTP transport fixture observes direct URL publication.

The HTTP transport fixture exercises client selection and uploads without a live Registry; server storage and remote authentication remain separately owned. To close this gap, retain explicit target selection evidence at the deployed Registry boundary.

## Verification

- [Platform checks in publication-uses-explicit-registry-target.test.ts](<../../packages/core/workspace-features/src/publishing/target/publication-uses-explicit-registry-target.test.ts>)

---

[View source](<../../specs/requirements/cli/publication-uses-explicit-registry-target.requirement.spec.md#publication-uses-the-explicitly-selected-registry>)
