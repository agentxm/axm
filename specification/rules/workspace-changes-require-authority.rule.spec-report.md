---
generated_by: dotspec
type: rule-spec-report
source: "../../specs/rules/workspace-authority.rule.spec.md#workspace-changes-require-authority"
---
[AXM](<../axm.system.spec-report.md>) › [Rules](<../axm.system.spec-report.md#rules>)

# Workspace changes require authority

## Statement

A file at the expected location does not by itself authorize AXM to take ownership, overwrite the file or delete it. Each change needs an explicit choice or surviving management authority over that unit.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Rationale

Several agents and people can share the same physical path. A matching filename can belong to another project or a different tool.

## Authority

[Workspace ownership](<../../docs/architecture/workspace/managed-file-ownership.md>)

## Related specifications

[Unowned state on install](<../requirements/cli-install-preserves-unrelated-and-unowned-state.requirement.spec-report.md>) and [foreign content on sync](<../requirements/cli-sync-preserves-unowned-agent-content.requirement.spec-report.md>).

---

[View source](<../../specs/rules/workspace-authority.rule.spec.md#workspace-changes-require-authority>)
