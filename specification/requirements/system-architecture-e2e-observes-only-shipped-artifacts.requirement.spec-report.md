---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/architecture/e2e-observes-only-shipped-artifacts.requirement.spec.md#end-to-end-suites-reach-the-product-only-as-a-shipped-artifact-never-as-imported-code"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# End-to-end suites reach the product only as a shipped artifact, never as imported code

## Statement

End-to-end test projects shall exercise AXM only through its shipped artifacts and shall not declare a dependency on, or a project reference to, any product source package.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

The module-boundary lint gate declared as bound evidence runs on every change through the required aggregate check.

## Supports

- [Dependable change process](<../goals.md#dependable-change-process>)

## Rationale

Maintainers need repeatable evidence for the exact change under consideration.

### Origin

Established as `system/architecture/e2e-observes-only-shipped-artifacts`.

## Evidence

Repository checks using contract (per-change).

Only the committed package manifests and TypeScript project references of the end-to-end projects show whether they reach product source directly.

**lint: @nx/enforce-module-boundaries**. Rejects workspace imports from end-to-end and test-support projects into product source packages, and relative imports that cross a project root, leaving the built CLI output path as the only sanctioned way to reach the shipped surface.

## Verification

- [Repository checks in e2e-observes-only-shipped-artifacts.e2e.test.ts](<../../apps/cli-e2e/src/e2e-observes-only-shipped-artifacts.e2e.test.ts>)

---

[View source](<../../specs/requirements/system/architecture/e2e-observes-only-shipped-artifacts.requirement.spec.md#end-to-end-suites-reach-the-product-only-as-a-shipped-artifact-never-as-imported-code>)
