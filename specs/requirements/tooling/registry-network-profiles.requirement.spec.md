---
type: requirement-spec
id: tooling_registry-network-profiles
quality_attributes: [reliability]
verification:
  - name: "Memory checks in registry-network.test.ts"
    source: ../../../scripts/registry-network.test.ts
---

# Local registry network profiles are explicit and isolated

## Statement

The development registry network workflow shall configure explicit loopback latency profiles, report actual proxy configuration, isolate worktree ownership, and remove only its own proxy without modifying CLI settings or admitting partially configured traffic.

## Applies to

**Targets:** [AXM](../../axm.system.spec.md)

## Supports

- [Dependable change process](../../axm.system.spec.md#dependable-change-process)

## Rationale

Maintainers need repeatable evidence for the exact change under consideration.

### Origin

Established as `tooling/registry-network-profiles`.

## Evidence

Memory checks using example (per-change).

The real Effect controller talks through the HTTP client to an in-memory Toxiproxy API substitute. This establishes request ordering and ownership, not native proxy latency, reachability, or platform support.
