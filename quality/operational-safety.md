# Operational safety

A requested change has a scope. AXM must establish authority for the affected paths and
for changes to executable behavior. Preserve foreign files, user edits, and secrets across
success, refusal, and recovery. Package acquisition and the authority to activate what a
package supplies are separate decisions. [Ownership](../docs/architecture/workspace/managed-file-ownership.md),
[architecture principles](../docs/architecture/principles.md).

**Filesystem assumption.** During one operation, AXM assumes other processes leave the
files, directories, and symlinks it reads or writes unchanged. Preview and a later apply
are separate operations. Apply checks the selected inputs and destinations under the lock.
AXM's own writes can invalidate an observation within the operation. The transaction owns
rollback for its mutation scope. [Workspace mutation boundary](../docs/architecture/workspace/execution.md#mutation-boundary).

**Example.** Preview a change, then replace the destination directory with a symlink to a
foreign directory before applying. Check the refusal and the contents of the foreign
directory. For a failure after the first write, inspect the restored state and the reported
outcome. An interrupted process has its own recovery path and needs evidence at that boundary.
[Interruption and recovery](../docs/architecture/workspace/execution.md#interruption-and-recovery).
