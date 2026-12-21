---
type: requirement-spec
id: extension-engineering_workspace-management
verification:
  - name: "Repository checks in agent-extension-engineering-workspace-management.test.ts"
    source: ../../../scripts/agent-extension-engineering-workspace-management.test.ts
---

# Teams can choose how to keep extension workflows usable as their workspace changes

## Statement

The engineering pack shall route workspace policy questions to guidance on choosing and verifying a policy for the affected users and hosts according to who owns each extension, including in workspaces that author none, while routing first-use design to setup guidance and application of declared configuration to the workspace manager.

## Applies to

**Targets:** [AXM](../../axm.system.spec.md)

The engineering skill and knowledge bundle are available together.

## Supports

- [Authoring and creation](../../axm.system.spec.md#authoring-and-creation)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `extension-engineering/workspace-management`.

## Evidence

Repository checks using static, review (per-change).

Links and routes establish that the pack exposes the practice through its glossary, setup guide, index, and skill. Reader trials separately exercise selection, policy tradeoffs, and application.
