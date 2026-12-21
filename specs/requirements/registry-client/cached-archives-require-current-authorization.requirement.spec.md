---
type: requirement-spec
id: registry-client_cached-archives-require-current-authorization
verification:
  - name: "Acceptance platform checks in cached-archives-require-current-authorization.test.ts"
    source: ../../../packages/supporting/registry-client/src/cached-archives-require-current-authorization.test.ts
  - name: "Additional process checks in published-hook-access.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/published-hook-access.e2e.test.ts
  - name: "Additional platform checks in official-skill-cache-access.test.ts"
    source: ../../../packages/core/workspace-kernel/src/sources/providers/registry/official-skill-cache-access.test.ts
---

# Cached archives retain current Registry content authorization

## Statement

When reusing a Registry archive from its cache, AXM shall validate current archive download authorization and matching integrity before returning the bytes, retaining exact-version publisher binding evidence and applying the same checks to verification-purpose acquisitions.

## Applies to

**Targets:** [Registry Client](../../../packages/supporting/registry-client/specs/registry-client.component.spec.md)

## Supports

- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `registry-client/cached-archives-require-current-authorization`.

- [`packages/supporting/registry-client/specs/registry-openapi.json`](../../../packages/supporting/registry-client/specs/registry-openapi.json)

## Evidence

Platform checks using contract, decision-table (per-change).

A real temporary archive cache and controlled Registry responses expose whether a later acquisition returns bytes after access is withdrawn.

The compiled CLI warms a remote Hook archive cache, then refuses its content after current access is revoked while public metadata stays available; the independent HTTP journal observes verification-purpose traffic.

The official-skill provider probes real cached archive bytes through the production Registry factory; controlled HTTP denial prevents the compatibility consumer from seeing cached content after access is withdrawn.
