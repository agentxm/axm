---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/install/pack-and-mcp-use-shared-source-resolution.requirement.spec.md#pack-and-mcp-installs-use-the-shared-source-grammar"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Pack and MCP installs use the shared source grammar

## Statement

Pack and MCP extension install shall resolve Registry, Git, and path locators through the shared source resolver, shall persist accepted external source authority, and shall reject unsupported per-type settings sources during schema parsing.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `install/pack-and-mcp-use-shared-source-resolution`.

- [`extension-installability/source-family-policy-is-total`](<extension-installability-source-family-policy-is-total.requirement.spec-report.md>)

- [`extension-discovery/all-manifest-kinds-from-git-and-path`](<extension-discovery-all-manifest-kinds-from-git-and-path.requirement.spec-report.md>)

## Evidence

Process checks using example, invariant (per-change).

The examples execute real local extension discovery, planning, materialization, settings writes, lock writes, postconditions, and repeated MCP source admission through the public install use case.

## Verification

- [Process checks in pack-and-mcp-install-use-shared-source-resolution.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/pack-and-mcp-install-use-shared-source-resolution.test.ts>)

---

[View source](<../../specs/requirements/install/pack-and-mcp-use-shared-source-resolution.requirement.spec.md#pack-and-mcp-installs-use-the-shared-source-grammar>)
