---
type: requirement-spec
id: cli_publication-uses-explicit-registry-target
verification:
  - name: "Platform checks in publication-uses-explicit-registry-target.test.ts"
    source: ../../../packages/core/workspace-features/src/publishing/target/publication-uses-explicit-registry-target.test.ts
---

# Publication uses the explicitly selected Registry

## Statement

When exactly one Registry target is supplied for publication — a configured Registry by name, or an absolute HTTP(S) URL without credentials, query or fragment — AXM shall direct the admitted publication to that Registry and refuse a target it cannot resolve without publishing anywhere.

## Applies to

**Targets:** [Workspace Features](../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)
- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `cli/publication-uses-explicit-registry-target`.

- [`apps/cli/src/root/publish/command.ts`](../../../apps/cli/src/root/publish/command.ts)

- [`apps/cli/src/root/publish/per-type-command.ts`](../../../apps/cli/src/root/publish/per-type-command.ts)

## Evidence

Platform checks using decision-table, example (per-change).

The publish use case resolves the target against the workspace's configured sources; real file Registries distinguish configured targets; an HTTP transport fixture observes direct URL publication.

The HTTP transport fixture exercises client selection and uploads without a live Registry; server storage and remote authentication remain separately owned. To close this gap, retain explicit target selection evidence at the deployed Registry boundary.
