---
type: requirement-spec
id: cli_install_machine-result-is-schema-backed
verification:
  - name: "Acceptance platform checks in machine-result-is-schema-backed.test.ts"
    source: ../../../../apps/cli/src/root/install/machine-result-is-schema-backed.test.ts
  - name: "Additional process checks in output-ux.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/cli-commands/skills/install/output-ux.e2e.test.ts
---

# Machine install output is one complete schema-backed plan document

## Statement

When the install command runs in machine output mode, it shall emit a single result document that satisfies the published plan-result schema and accounts for every unit exactly once in its counts, and preview shall report through that same contract with a previewed outcome.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/machine-result-is-schema-backed`.

## Evidence

Observes the real process stdout document of the shipped CLI, which the in-memory renderer capture cannot prove.

Platform checks using contract (per-change).

The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.
