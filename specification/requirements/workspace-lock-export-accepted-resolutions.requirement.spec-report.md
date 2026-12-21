---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/lock/export-accepted-resolutions.requirement.spec.md#lock-export-describes-accepted-external-resolutions-without-enrichment"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Lock export describes accepted external resolutions without enrichment

## Statement

AXM shall export strictly accepted external resolutions as deterministic CycloneDX JSON with exact source identities, recorded integrity, known Pack relationships and explicit incomplete coverage, without resolving sources or mutating workspace state.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/lock/export-accepted-resolutions`.

## Evidence

Memory checks using example (per-change).

The production serializer consumes decoded accepted resolutions without filesystem or network services; schema validation checks standard interoperability.

The packaged CLI exports recorded Registry identity with no installed content or credentials, emits directly parseable deterministic JSON in both output modes, and refuses an unsupported lock without changing workspace state.

## Verification

- [Acceptance memory checks in exports-accepted-resolutions.test.ts](<../../packages/core/workspace-features/src/inspection/exports-accepted-resolutions.test.ts>)
- [Additional process checks in lock-export.e2e.test.ts](<../../apps/cli-e2e/src/lock-export.e2e.test.ts>)

---

[View source](<../../specs/requirements/workspace/lock/export-accepted-resolutions.requirement.spec.md#lock-export-describes-accepted-external-resolutions-without-enrichment>)
