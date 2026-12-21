---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/environment-disables-startup-update-check.requirement.spec.md#the-environment-can-disable-the-startup-update-check"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# The environment can disable the startup update check

## Statement

When AXM_NO_UPDATE_CHECK is 1 or true, AXM shall omit the informational startup update notification and its release requests regardless of output or interaction mode, while allowing an explicitly invoked command to perform its required network operations.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/environment-disables-startup-update-check`.

## Evidence

Platform checks using decision-table, example (per-change).

The startup wrapper reads and writes the real update cache under an isolated native home while controlled HTTP and reporting ports observe requests and notifications.

The primary decision table uses a populated fresh cache and a controlled HTTP port; it establishes notification suppression and command-network independence, but does not by itself establish the absence of a background refresh when a cache is missing or stale. To close this gap, add a scheduler-coordinated missing/stale-cache control that observes the live startup wrapper's detached request and completion without wall-clock sleeps or leaked fibers.

## Open questions

Must agent sessions always skip startup checks when AXM_NO_UPDATE_CHECK is neither 1 nor true? Earlier environment help said they skip, but the current runtime and its internal test permit agent checks even without a TTY.

Does suppression also prohibit reading an existing update cache, beyond the absence of requests and notifications promised here?

## Verification

- [Platform checks in environment-disables-startup-update-check.test.ts](<../../apps/cli/src/environment-disables-startup-update-check.test.ts>)

---

[View source](<../../specs/requirements/cli/environment-disables-startup-update-check.requirement.spec.md#the-environment-can-disable-the-startup-update-check>)
