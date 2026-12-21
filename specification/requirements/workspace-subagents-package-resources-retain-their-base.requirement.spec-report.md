---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/subagents/package-resources-retain-their-base.requirement.spec.md#subagent-resources-bind-to-their-owning-package-and-participate-in-currency"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Subagent resources bind to their owning package and participate in currency

## Statement

AXM shall bind Codex instruction-file and OpenCode prompt-file references within the selected Subagent package, interpret native relative references from their definition directory and customized references from the package root, preserve their effective host meaning when projected, include selected resource contents in projection generation, and refuse missing, non-file, or package-escaping references without changing native files.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/subagents/package-resources-retain-their-base`.

## Evidence

Platform checks using example (per-change).

Production binding reads native files and symlinks from temporary packages and renders host definitions; these examples do not execute the native agents.

## Verification

- [Platform checks in package-resources.test.ts](<../../packages/core/workspace-kernel/src/projection/subagents/package-resources.test.ts>)

---

[View source](<../../specs/requirements/workspace/subagents/package-resources-retain-their-base.requirement.spec.md#subagent-resources-bind-to-their-owning-package-and-participate-in-currency>)
