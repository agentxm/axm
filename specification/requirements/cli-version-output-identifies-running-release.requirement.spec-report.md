---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/version-output-identifies-running-release.requirement.spec.md#version-output-identifies-the-running-release"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Version output identifies the running release

## Statement

When the version flag is requested, AXM shall report the running CLI release version, using a structured version document when machine output is selected.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/version-output-identifies-running-release`.

- [`apps/cli/help/topics/machine-output.md`](<../../apps/cli/help/topics/machine-output.md>)

- [`apps/cli-e2e/src/smoke.e2e.test.ts`](<../../apps/cli-e2e/src/smoke.e2e.test.ts>)

- [`apps/cli-e2e/src/binary-smoke.e2e.test.ts`](<../../apps/cli-e2e/src/binary-smoke.e2e.test.ts>)

## Evidence

Process checks using contract, example (per-change).

The built CLI process must report its package release identity through the actual global formatter in both human and machine modes.

These examples exercise the built JavaScript entrypoint through Bun. Compiled and externally installed release identities require evidence for those exact artifacts. To close this gap, bind exact version readback to identified compiled and installed release artifacts.

## Verification

- [Process checks in version-output-identifies-running-release.e2e.test.ts](<../../apps/cli-e2e/src/version-output-identifies-running-release.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/version-output-identifies-running-release.requirement.spec.md#version-output-identifies-the-running-release>)
