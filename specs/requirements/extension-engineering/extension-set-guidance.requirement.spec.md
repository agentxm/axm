---
type: requirement-spec
id: extension-engineering_extension-set-guidance
verification:
  - name: "Repository checks in agent-extension-engineering-extension-sets.test.ts"
    source: ../../../scripts/agent-extension-engineering-extension-sets.test.ts
---

# Authors can assess boundaries and interactions across sets of extensions

## Statement

The engineering pack shall preserve the caller’s selected extensions and route design or review of relationships across the full authored inventory, a pack’s members, or the extensions participating in a host request or event to the relevant change and request traces.

## Applies to

**Targets:** [AXM](../../axm.system.spec.md)

The engineering skill and knowledge bundle are available together.

## Supports

- [Authoring and creation](../../axm.system.spec.md#authoring-and-creation)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `extension-engineering/extension-set-guidance`.

## Evidence

Repository checks using static, review (per-change).

The authored skill and the knowledge entry points for design, overlapping intent, pack composition, and review expose routes to the exercises. Reading those routes does not exercise host skill selection.
