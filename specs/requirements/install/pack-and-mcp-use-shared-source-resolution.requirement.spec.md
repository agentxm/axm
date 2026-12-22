---
type: requirement-spec
id: install_pack-and-mcp-use-shared-source-resolution
verification:
  - name: "Process checks in pack-and-mcp-install-use-shared-source-resolution.test.ts"
    source: ../../../packages/core/workspace-features/src/lifecycle/install/pack-and-mcp-install-use-shared-source-resolution.test.ts
---

# Pack and MCP installs use the shared source grammar

## Statement

Pack and MCP extension install shall resolve Registry, Git, and path locators through the shared source resolver, shall persist accepted external source authority, and shall reject unsupported per-type settings sources during schema parsing.

## Applies to

**Targets:** [Workspace Features](../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Extension adoption](../../axm.system.spec.md#extension-adoption)
- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `install/pack-and-mcp-use-shared-source-resolution`.

- [`extension-installability/source-family-policy-is-total`](../extension-installability/source-family-policy-is-total.requirement.spec.md)

- [`extension-discovery/all-manifest-kinds-from-git-and-path`](../extension-discovery/all-manifest-kinds-from-git-and-path.requirement.spec.md)

## Evidence

Process checks using example, invariant (per-change).

The examples execute real local extension discovery, planning, materialization, settings writes, lock writes, postconditions, and repeated MCP source admission through the public install use case.
