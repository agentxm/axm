---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/knowledge/concepts/suggests-compact-form-for-path-references.requirement.spec.md#a-path-style-reference-to-an-installed-concept-suggests-its-compact-form"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A path-style reference to an installed concept suggests its compact form

## Statement

When a concept reference writes its concept ID as a path after the bundle identity and that concept is installed, AXM shall still report not found and shall suggest the same identity in its compact # form.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/suggests-compact-form-for-path-references`.

- [`apps/cli/src/root/knowledge/concepts/resolve.ts`](<../../apps/cli/src/root/knowledge/concepts/resolve.ts>)

## Evidence

Platform checks using example (per-change).

Production Knowledge resolution discovers and reads authored documents from a native temporary workspace; the suggestion depends on the installed corpus, not on the reference's syntax alone.

## Verification

- [Platform checks in suggests-compact-form-for-path-references.test.ts](<../../packages/core/workspace-features/src/knowledge-query/index/suggests-compact-form-for-path-references.test.ts>)

---

[View source](<../../specs/requirements/cli/knowledge/concepts/suggests-compact-form-for-path-references.requirement.spec.md#a-path-style-reference-to-an-installed-concept-suggests-its-compact-form>)
