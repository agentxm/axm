---
type: requirement-spec
id: cli_startup-controls-conform-to-parser
verification:
  - name: "Acceptance memory checks in startup-controls-conform-to-parser.test.ts"
    source: ../../../apps/cli/src/cli-flags/startup-controls-conform-to-parser.test.ts
  - name: "Additional binary checks in binary-smoke.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/binary-smoke.e2e.test.ts
---

# Startup controls agree with Effect CLI before dispatch

## Statement

AXM shall use the registered CLI grammar for JSON output, diagnostic precedence, credential stdout protection and offline posture, including clustered aliases, explicit Boolean values, negation and the option terminator, reserve credential stdout even on failure, and leave invalid or repeated arguments to the parser.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/startup-controls-conform-to-parser`.

## Evidence

Executes the compiled platform binary, proving startup flag equivalence on help and failed dispatch, and native Skill lifecycle on the selected filesystem, including case aliases, canonical-byte preservation, user-owned directory routing, remaining consumers, and the zero-agent shared policy.

Memory checks using contract, decision-table (per-change).
