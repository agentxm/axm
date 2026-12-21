---
type: requirement-spec
id: cli_new_creation-inputs-are-consistent
verification:
  - name: "Memory checks in creation-inputs-are-consistent.test.ts"
    source: ../../../../apps/cli/src/root/shared/creation-inputs-are-consistent.test.ts
---

# Creation commands share their discovery summary input

## Statement

All seven type-specific new commands shall expose one optional string --description, described as Short registry-facing summary shown in listings and search results. Only rules new shall accept --title.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Authoring and creation](../../../axm.system.spec.md#authoring-and-creation)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `cli/new/creation-inputs-are-consistent`.

## Evidence

Memory checks using contract (per-change).
