---
type: requirement-spec
id: cli_unknown-commands-remain-usage-errors
verification:
  - name: "Acceptance memory checks in unknown-commands-remain-usage-errors.test.ts"
    source: ../../../apps/cli/src/unknown-commands-remain-usage-errors.test.ts
  - name: "Additional process checks in unknown-command-help.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/unknown-command-help.e2e.test.ts
  - name: "Additional binary checks in binary-smoke.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/binary-smoke.e2e.test.ts
---

# Help and version flags do not make unknown commands valid

## Statement

An invocation containing an unknown root or nested command, including a retired command, shall fail with usage exit code 2 and contextual command recovery in human and JSON output, even when help or version is requested. Help for a supported command shall remain available without its required operands.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Knowledge access](../../axm.system.spec.md#knowledge-access)

## Rationale

People and agents need to locate the relevant guidance while working with the current command or extension.

### Origin

Established as `cli/unknown-commands-remain-usage-errors`.

## Evidence

Executes the compiled platform binary, proving startup flag equivalence on help and failed dispatch, and native Skill lifecycle on the selected filesystem, including case aliases, canonical-byte preservation, user-owned directory routing, remaining consumers, and the zero-agent shared policy.

Memory checks using example (per-change).

The real command grammar and error classification are checked in process; built CLI exits and output channels are bound at apps/cli-e2e/src/unknown-command-help.e2e.test.ts.

A built CLI invocation verifies the process exit code and human and JSON output channels.
