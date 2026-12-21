---
type: requirement-spec
id: cli_list_ordinary-inventory-latency
quality_attributes: [performance]
verification:
  - name: "Binary checks in ordinary-inventory-latency.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/ordinary-inventory-latency.e2e.test.ts
---

# Thirty locked extensions list within one second

## Statement

On the recorded Linux reference host with a warm filesystem and an existing lockfile, cheap ordinary listing of 30 installed extensions shall complete in less than one second at the 95th percentile, including process startup, inventory observation, output, and exit.

## Applies to

**Targets:** [AXM](../../../axm.system.spec.md)

A Linux reference host is measured without concurrent build or test workloads; filesystem caches are warmed by three unmeasured invocations.

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A person deciding what to change needs to distinguish declarations, available content and actual agent use.

### Origin

Established as `cli/list/ordinary-inventory-latency`.

- [`cli/list/ordinary-inventory-is-local`](ordinary-inventory-is-local.requirement.spec.md)

## Evidence

Binary checks using benchmark (platform-matrix).

Runs fresh processes of the compiled CLI against a workspace installed through sync; wall time includes startup and complete output collection.
