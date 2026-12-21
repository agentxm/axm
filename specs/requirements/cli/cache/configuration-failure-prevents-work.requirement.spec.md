---
type: requirement-spec
id: cli_cache_configuration-failure-prevents-work
verification:
  - name: "Memory checks in cache-configuration-failure-prevents-work.test.ts"
    source: ../../../../packages/supporting/registry-client/src/cache-configuration-failure-prevents-work.test.ts
---

# Unreadable cache configuration prevents cache and registry work

## Statement

When a source for AXM's user cache placement cannot be read, cache operations and remote Registry client creation shall return the configuration failure without substituting a default cache path, modifying cached files, or sending Registry requests.

## Applies to

**Targets:** [Registry Client](../../../../packages/supporting/registry-client/specs/registry-client.component.spec.md)

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/cache/configuration-failure-prevents-work`.

## Evidence

Memory checks using decision-table, example (per-change).
