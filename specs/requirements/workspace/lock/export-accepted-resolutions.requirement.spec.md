---
type: requirement-spec
id: workspace_lock_export-accepted-resolutions
verification:
  - name: "Acceptance memory checks in exports-accepted-resolutions.test.ts"
    source: ../../../../packages/core/workspace-features/src/inspection/exports-accepted-resolutions.test.ts
  - name: "Additional process checks in lock-export.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/lock-export.e2e.test.ts
---

# Lock export describes accepted external resolutions without enrichment

## Statement

AXM shall export strictly accepted external resolutions as deterministic CycloneDX JSON with exact source identities, recorded integrity, known Pack relationships and explicit incomplete coverage, without resolving sources or mutating workspace state.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/lock/export-accepted-resolutions`.

## Evidence

Memory checks using example (per-change).

The production serializer consumes decoded accepted resolutions without filesystem or network services; schema validation checks standard interoperability.

The packaged CLI exports recorded Registry identity with no installed content or credentials, emits directly parseable deterministic JSON in both output modes, and refuses an unsupported lock without changing workspace state.
