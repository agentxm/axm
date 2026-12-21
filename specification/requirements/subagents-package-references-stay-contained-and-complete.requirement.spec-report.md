---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/subagents/package-references-stay-contained-and-complete.requirement.spec.md#every-subagent-implementation-source-remains-inside-its-complete-package"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Every subagent implementation source remains inside its complete package

## Statement

AXM shall validate every declared subagent source as a contained regular file, reject escaped and missing sources, and require all sources to survive publication filtering even when an implementation is not selected for the current workspace.

## Applies to

**Targets:** [Extension Content](<../components/extension-content/extension-content.component.spec-report.md>)

## Supports

- [Agent interoperability](<../goals.md#agent-interoperability>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

Agents can read different native locations and formats. Correct behavior depends on the readers configured for this workspace.

### Origin

Established as `subagents/package-references-stay-contained-and-complete`.

## Evidence

Platform checks using example (per-change).

Real filesystem resolution proves symlink containment and regular-file requirements; filtered archive entries prove publication completeness.

## Verification

- [Platform checks in subagent-package-boundary.test.ts](<../../packages/core/extension-content/src/content/subagent-package-boundary.test.ts>)

## Related specifications

**Quality attribute**

- [Security](<../quality/security/security.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/subagents/package-references-stay-contained-and-complete.requirement.spec.md#every-subagent-implementation-source-remains-inside-its-complete-package>)
