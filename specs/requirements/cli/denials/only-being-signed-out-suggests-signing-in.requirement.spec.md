---
type: requirement-spec
id: cli_denials_only-being-signed-out-suggests-signing-in
verification:
  - name: "Memory checks in only-being-signed-out-suggests-signing-in.test.ts"
    source: ../../../../packages/supporting/registry-client/src/only-being-signed-out-suggests-signing-in.test.ts
---

# A refusal a signed-in person can hit never suggests signing in

## Statement

When the Registry forbids an operation, AXM shall render the refusal from its wire code, offer at most one recovery, point a credential the operation does not admit at the kind it does admit, fall back to the Registry's own title and detail for a code it carries no recovery for, and never suggest signing in.

## Applies to

**Targets:** [Registry Client](../../../../packages/supporting/registry-client/specs/registry-client.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/denials/only-being-signed-out-suggests-signing-in`.

- [`packages/supporting/registry-client/src/translate.ts`](../../../../packages/supporting/registry-client/src/translate.ts)

## Evidence

Memory checks using example, contract (per-change).
