---
type: requirement-spec
id: extensions_discovery_well-known-index-formats
verification:
  - name: "Memory checks in well-known-index-formats.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/sources/well-known-index-formats.test.ts
---

# Well-known discovery distinguishes artifact digests from legacy file lists

## Statement

AXM shall try /.well-known/agent-skills/index.json first for bare origins with fallback to /.well-known/skills/index.json only on HTTP 404, honor explicit locators and entry selections, resolve v0.2 single artifacts with required SHA-256 digests relative to the final index URL, ignore unknown fields and unsupported v0.2 entry types, accept v0.1 inventories without inventing digests, and reject unknown schemas, unsafe paths, duplicate names and over-budget indexes before reading payloads.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)
- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `extensions/discovery/well-known-index-formats`.

## Evidence

Memory checks using example, decision-table (per-change).
