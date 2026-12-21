---
type: requirement-spec
id: cli_version-output-identifies-running-release
verification:
  - name: "Process checks in version-output-identifies-running-release.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/version-output-identifies-running-release.e2e.test.ts
---

# Version output identifies the running release

## Statement

When the version flag is requested, AXM shall report the running CLI release version, using a structured version document when machine output is selected.

## Applies to

**Targets:** [AXM](../../axm.system.spec.md)

## Supports

- [Machine automation](../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/version-output-identifies-running-release`.

- [`apps/cli/help/topics/machine-output.md`](../../../apps/cli/help/topics/machine-output.md)

- [`apps/cli-e2e/src/smoke.e2e.test.ts`](../../../apps/cli-e2e/src/smoke.e2e.test.ts)

- [`apps/cli-e2e/src/binary-smoke.e2e.test.ts`](../../../apps/cli-e2e/src/binary-smoke.e2e.test.ts)

## Evidence

Process checks using contract, example (per-change).

The built CLI process must report its package release identity through the actual global formatter in both human and machine modes.

These examples exercise the built JavaScript entrypoint through Bun. Compiled and externally installed release identities require evidence for those exact artifacts. To close this gap, bind exact version readback to identified compiled and installed release artifacts.
