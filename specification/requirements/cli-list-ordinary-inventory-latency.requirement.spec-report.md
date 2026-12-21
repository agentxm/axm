---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/list/ordinary-inventory-latency.requirement.spec.md#thirty-locked-extensions-list-within-one-second"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Thirty locked extensions list within one second

## Statement

On the recorded Linux reference host with a warm filesystem and an existing lockfile, cheap ordinary listing of 30 installed extensions shall complete in less than one second at the 95th percentile, including process startup, inventory observation, output, and exit.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

A Linux reference host is measured without concurrent build or test workloads; filesystem caches are warmed by three unmeasured invocations.

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A person deciding what to change needs to distinguish declarations, available content and actual agent use.

### Origin

Established as `cli/list/ordinary-inventory-latency`.

- [`cli/list/ordinary-inventory-is-local`](<cli-list-ordinary-inventory-is-local.requirement.spec-report.md>)

## Evidence

Binary checks using benchmark (platform-matrix).

Runs fresh processes of the compiled CLI against a workspace installed through sync; wall time includes startup and complete output collection.

## Verification

- [Binary checks in ordinary-inventory-latency.e2e.test.ts](<../../apps/cli-e2e/src/ordinary-inventory-latency.e2e.test.ts>)

## Related specifications

**Quality attribute**

- [Performance](<../quality/performance/performance.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/cli/list/ordinary-inventory-latency.requirement.spec.md#thirty-locked-extensions-list-within-one-second>)
