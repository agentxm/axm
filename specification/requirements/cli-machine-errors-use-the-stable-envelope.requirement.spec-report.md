---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/machine-errors-use-the-stable-envelope.requirement.spec.md#a-failed-machine-invocation-still-emits-the-stable-error-envelope"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A failed machine invocation still emits the stable error envelope

## Statement

When a machine-output invocation fails, it shall exit non-zero and write exactly one schema-valid error document to standard output that carries any structured problem the failure names and only an optional Diagnostic ID for retained support evidence, without an internal diagnostic object. A cause chain shall appear only with verbose or debug diagnostics, with stack entries limited to debug and message fields carrying explicit diagnostic messages rather than serialized arbitrary fields. Operation-failure envelopes shall preserve the same boundary, keeping every diagnostic line on standard error as a structured event; when it stops as approval required, it shall write exactly one schema-valid result document that names the block and its recovery.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/machine-errors-use-the-stable-envelope`.

- `cli/lockfile-version-errors-expose-structured-problem`

## Evidence

Observes the shipped process streams under --json: exactly one stdout document per invocation, NDJSON diagnostics on stderr, and the redacted error envelope for failing and defect invocations — channel separation the in-memory renderer capture cannot prove.

Proves the shipped command wiring emits exit 9 and one structured error document, refuses a newer axm.lock with upgrade guidance without changing project bytes, and preserves typed tool values through an install while rejecting an unrepresentable value without overwriting prior bytes.

The compiled platform artifact runs through the built launcher in an isolated package layout. A controlled process independently observes argument, input and interruption behavior.

Platform checks using contract, decision-table (per-change).

The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.

Only a real process shows the selected detail reaching rendered stderr: the built CLI parses the global flags itself, reads the environment it was given, and renders cause and stack through the production error screen.

## Verification

- [Acceptance platform checks in machine-errors-use-the-stable-envelope.test.ts](<../../apps/cli/src/cli-runtime/machine-errors-use-the-stable-envelope.test.ts>)
- [Additional process checks in diagnostic-controls-select-the-requested-detail.e2e.test.ts](<../../apps/cli-e2e/src/diagnostic-controls-select-the-requested-detail.e2e.test.ts>)
- [Additional binary checks in binary-launcher.e2e.test.ts](<../../apps/cli-e2e/src/binary-launcher.e2e.test.ts>)
- [Additional process checks in workspace-lockfile-rejections.e2e.test.ts](<../../apps/cli-e2e/src/workspace-lockfile-rejections.e2e.test.ts>)
- [Additional process checks in smoke.e2e.test.ts](<../../apps/cli-e2e/src/smoke.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/machine-errors-use-the-stable-envelope.requirement.spec.md#a-failed-machine-invocation-still-emits-the-stable-error-envelope>)
