---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/approval-required-names-a-valid-recovery.requirement.spec.md#a-blocked-approval-or-an-unsettled-retry-names-a-recovery-the-command-line-will-accept"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A blocked approval or an unsettled retry names a recovery the command line will accept

## Statement

When an apply stops as approval required, its recovery shall name the approval its route supports — a replay carrying the advance-approval flag where the route offers one, otherwise an interactive rerun without machine or non-interactive switches — and when an apply leaves units unsettled that a rerun can change, its retry shall replay the invocation as typed, narrowed to the unsettled units where the route has a selector to name them; every named command shall carry the invocation's real locator, selector, and flags, shall parse on the real command line, and a request whose values cannot be replayed safely shall describe the recovery without echoing those values.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/approval-required-names-a-valid-recovery`.

- `cli/lockfile-rejections-name-recovery-routes`

- [`cli/confirmation-flags-have-a-supported-purpose`](<cli-confirmation-flags-have-a-supported-purpose.requirement.spec-report.md>)

- [`apps/cli-e2e/src/approval-required-recovery.e2e.test.ts`](<../../apps/cli-e2e/src/approval-required-recovery.e2e.test.ts>)

## Evidence

Platform checks using example, contract (per-change).

The CLI composes the recovery command and the registered parser decides whether it is admissible; both are reachable in process. The built-CLI replay of the emitted command is bound evidence at apps/cli-e2e/src/approval-required-recovery.e2e.test.ts.

Only a real command line shows that the emitted recovery parses and, when run, produces exactly the transition it promised while leaving unrelated workspace content alone.

These replays use inert values without shell quoting; the interactive-only recovery is parsed through its complete registered branch with an observing handler and does not establish terminal prompt behavior. To close this gap, add quoted recovery values and an interactive terminal replay through a supported process harness; existing confirmation specifications continue to own prompt behavior.

The activation and partial-install examples compose the recovery from the invocation the adapter records and the units the kernel reports, because no in-memory fixture makes an activation ask for approval or makes one selected extension fail retryably while another installs. To close this gap, add a fixture that fails one selected extension with a retryable failure, then drive the install handler end to end and replay its retry line.

## Verification

- [Acceptance platform checks in approval-required-names-a-valid-recovery.test.ts](<../../apps/cli/src/root/shared/approval-required-names-a-valid-recovery.test.ts>)
- [Additional process checks in approval-required-recovery.e2e.test.ts](<../../apps/cli-e2e/src/approval-required-recovery.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/approval-required-names-a-valid-recovery.requirement.spec.md#a-blocked-approval-or-an-unsettled-retry-names-a-recovery-the-command-line-will-accept>)
