---
generated_by: dotspec
type: system-quality-attribute-spec-report
source: "../../../specs/quality/operational-safety/operational-safety.quality-attribute.spec.md#operational-safety"
---
[AXM](<../../axm.system.spec-report.md>) › [Quality attributes](<../../axm.system.spec-report.md#quality-attributes>)

# Operational safety

## Definition

A requested change has a scope. AXM must establish authority for the affected paths and
for changes to executable behavior. Preserve foreign files, user edits, and secrets across
success, refusal, and recovery. Package acquisition and the authority to activate what a
package supplies are separate decisions. [Ownership](<../../../docs/architecture/workspace/managed-file-ownership.md>),
[architecture principles](<../../../docs/architecture/principles.md>).

Use the [workspace mutation boundary](<../../../docs/architecture/workspace/execution.md#mutation-boundary>)
for the filesystem stability assumption, validation between preview and apply, overlapping
AXM write claims, and rollback authority. Before adding protection for another writer
during an operation, identify the supported case that requires it.

**Example.** Preview a change, then replace the destination directory with a symlink to a
foreign directory before applying. Check the refusal and the contents of the foreign
directory. For a failure after the first write, inspect the restored state and the reported
outcome. An interrupted process has its own recovery path and needs evidence at that boundary.
[Interruption and recovery](<../../../docs/architecture/workspace/execution.md#interruption-and-recovery>).

---

[View source](<../../../specs/quality/operational-safety/operational-safety.quality-attribute.spec.md#operational-safety>)
