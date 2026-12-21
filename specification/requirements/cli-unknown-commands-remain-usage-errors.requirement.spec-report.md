---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/unknown-commands-remain-usage-errors.requirement.spec.md#help-and-version-flags-do-not-make-unknown-commands-valid"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Help and version flags do not make unknown commands valid

## Statement

An invocation containing an unknown root or nested command, including a retired command, shall fail with usage exit code 2 and contextual command recovery in human and JSON output, even when help or version is requested. Help for a supported command shall remain available without its required operands.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)

## Rationale

People and agents need to locate the relevant guidance while working with the current command or extension.

### Origin

Established as `cli/unknown-commands-remain-usage-errors`.

## Evidence

Executes the compiled platform binary, proving startup flag equivalence on help and failed dispatch, and native Skill lifecycle on the selected filesystem, including case aliases, canonical-byte preservation, user-owned directory routing, remaining consumers, and the zero-agent shared policy.

Memory checks using example (per-change).

The real command grammar and error classification are checked in process; built CLI exits and output channels are bound at apps/cli-e2e/src/unknown-command-help.e2e.test.ts.

A built CLI invocation verifies the process exit code and human and JSON output channels.

## Verification

- [Acceptance memory checks in unknown-commands-remain-usage-errors.test.ts](<../../apps/cli/src/unknown-commands-remain-usage-errors.test.ts>)
- [Additional process checks in unknown-command-help.e2e.test.ts](<../../apps/cli-e2e/src/unknown-command-help.e2e.test.ts>)
- [Additional binary checks in binary-smoke.e2e.test.ts](<../../apps/cli-e2e/src/binary-smoke.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/unknown-commands-remain-usage-errors.requirement.spec.md#help-and-version-flags-do-not-make-unknown-commands-valid>)
