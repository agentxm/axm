---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/extension-engineering/workspace-setup.requirement.spec.md#authors-can-design-or-review-a-workspace-for-its-intended-users"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Authors can design or review a workspace for its intended users

## Statement

The engineering pack shall route workspace design and review to guidance that assesses an intended user's workflow against workspace configuration and host evidence, using the workspace manager for state inspection and authorized changes.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

The engineering skill and knowledge bundle are available together.

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `extension-engineering/workspace-setup`.

## Evidence

Repository checks using static, review (per-change).

The authored routes establish guide availability. The mixed-workspace trials separately exercise subject selection, evidence use, and scope in a host.

## Verification

- [Repository checks in agent-extension-engineering-workspace-setup.test.ts](<../../scripts/agent-extension-engineering-workspace-setup.test.ts>)

---

[View source](<../../specs/requirements/extension-engineering/workspace-setup.requirement.spec.md#authors-can-design-or-review-a-workspace-for-its-intended-users>)
