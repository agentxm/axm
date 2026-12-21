---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/observation/one-fact-per-desired-node.requirement.spec.md#a-desired-extensions-missing-accepted-resolution-is-one-reported-fact"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A desired extension's missing accepted resolution is one reported fact

## Statement

When a desired extension, enabled or disabled, has no accepted resolution, AXM shall judge that fact once for the extension, lint shall report it as exactly one finding, a sync that cannot restore it shall report it as exactly one blocker stating the same fact, and once sync realizes the extension lint shall report nothing for it.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `workspace/observation/one-fact-per-desired-node`.

## Evidence

Platform checks using example (per-change).

The fact is judged from a real settings file, lockfile, installed Pack, and file Registry on disk, and lint and sync read that one workspace through the production layers.

## Verification

- [Platform checks in one-fact-per-desired-node.test.ts](<../../packages/core/workspace-features/src/linting/catalog/workspace/one-fact-per-desired-node.test.ts>)

---

[View source](<../../specs/requirements/workspace/observation/one-fact-per-desired-node.requirement.spec.md#a-desired-extensions-missing-accepted-resolution-is-one-reported-fact>)
