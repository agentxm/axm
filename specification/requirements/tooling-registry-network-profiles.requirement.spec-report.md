---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/tooling/registry-network-profiles.requirement.spec.md#local-registry-network-profiles-are-explicit-and-isolated"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Local registry network profiles are explicit and isolated

## Statement

The development registry network workflow shall configure explicit loopback latency profiles, report actual proxy configuration, isolate worktree ownership, and remove only its own proxy without modifying CLI settings or admitting partially configured traffic.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Dependable change process](<../goals.md#dependable-change-process>)

## Rationale

Maintainers need repeatable evidence for the exact change under consideration.

### Origin

Established as `tooling/registry-network-profiles`.

## Evidence

Memory checks using example (per-change).

The real Effect controller talks through the HTTP client to an in-memory Toxiproxy API substitute. This establishes request ordering and ownership, not native proxy latency, reachability, or platform support.

## Verification

- [Memory checks in registry-network.test.ts](<../../scripts/registry-network.test.ts>)

## Related specifications

**Quality attribute**

- [Reliability](<../quality/reliability/reliability.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/tooling/registry-network-profiles.requirement.spec.md#local-registry-network-profiles-are-explicit-and-isolated>)
