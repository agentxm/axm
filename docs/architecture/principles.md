---
type: Architecture
status: stable
description: Principles governing AXM command design, state recovery, ownership, and overrides.
depends-on:
  - ./overview.md
  - ./decisions/closure-atomicity-and-recovery.md
---

# Architecture principles

AXM should make extension management and agent workspace configuration simple
to understand and safe to repeat. These principles guide command design,
workspace behavior, diagnostics, and verification.

## Responsibilities

These principles govern decisions shared by the whole CLI: command ownership,
state separation, content ownership, recovery, change scope, repeatability,
overrides, and verification.

## Non-responsibilities

These principles do not define individual command behavior, workspace file
schemas, extension-type semantics, implementation structure, or delivery
status. The relevant feature design, shared product model, code, or work item
owns those details. A feature document may specialize a principle but must not
silently contradict it.

## Give every command a clear job

A command's name, documented purpose, and behavior should agree. Commands
should not acquire unrelated recovery behavior merely because they can reach
the necessary files.

Common operations should be available at the root for fully qualified extension
names and in each type command group. Both forms express the same user intent
and follow the same behavior. Type command groups may add capabilities that
genuinely apply only to that type.

## Provide sufficient context without choosing intent

Invariant and recovery diagnostics should say what AXM observed, which
invariant is violated, which state is authoritative, and where the relevant
state lives. They should not guess what the user meant or prescribe a sequence
of commands.

A finding does not need to contain its recovery procedure. Taken together, the
finding and AXM's stable introspection surfaces—schemas, machine-readable
output, [command `--help` and help topics](commands/help.md), and inspection
commands—must provide enough context for a capable person or agent to identify
the admissible choices and express intent through an ordinary command or direct
editing.

This diagnostic-context completeness does not make findings a second workflow
engine. Ordinary operation results may explain what happened or offer a
contextual next step, but invariant findings do not carry recovery instructions
that can contradict the commands that own the work. AXM may choose a correction
only when it is unambiguous, preserves meaning, and requires no user choice.

## Keep user intent, desired state, and current state distinct

User intent is the outcome the user means to achieve. Workspace configuration
records the explicit choices the user makes through commands, settings, and
authored manifests. AXM derives the complete desired workspace state from that
configuration, including Pack members, configured agents, inline definitions,
and workspace capability behavior.

The authoritative lockfile records the accepted immutable source and resolution
baseline for sourced extensions. Canonical extension content, authoritative
inline configuration, and managed outputs realize desired state. None of those
artifacts creates desired state on its own.

Commands that change workspace configuration must say so. For commands that
reconcile current state with desired state, the binding obligation is the
executable specification `cli/sync/preserves-configuration-and-resolutions` in
the [specification catalog](../../specifications/catalog.md): reconciliation
preserves workspace configuration and satisfying accepted resolutions.

A command input that promises durable behavior must be recorded in an
authoritative source that later reconciliation consumes. First materialization
alone cannot make an activation, target, or other workspace choice persistent.

Missing, malformed, or incompatible lock state is consequential because it owns
accepted external resolution. The executable specification
`cli/lock-state-never-creates-reachability` owns the obligation that
lock state never creates reachability. AXM never reconstructs lock state from
installed bytes or obsolete trust state.

## Require authority to change content

The binding obligation — content changes require established authority over
the smallest independently changeable unit — is owned by the executable
specification `cli/install/preserves-unrelated-and-unowned-state`, together
with the whole-surface workspace specifications
`cli/invalid-ownership-markers-block-reconciliation`,
`cli/installed-state-stays-in-selected-scope`, and
`cli/help/projection-guidance-names-fork-or-source`. The
[specification catalog](../../specifications/catalog.md) resolves each identity
to the project and file that own it. The rest of this section elaborates that
boundary.

Native MCP and Hook entries follow
[declaration authority](workspace/managed-file-ownership.md#native-declaration-authority).
Other outputs require unit-local ownership evidence. AXM preserves their unowned
content by default. Preservation does not prove that the
surrounding workspace state is valid or safely reconcilable. Each extension
type defines whether unowned content can coexist independently, collides with a
required output, or leaves authority ambiguous. A collision or ambiguity is a
blocker, not an invitation to take ownership.

Local edits to an installed external extension do not make that extension
workspace-authored, but ordinary reconciliation also does not erase those
edits. AXM does not adopt unowned file artifacts. Explicit `mcps adopt` records
selected, losslessly representable native MCP entries as inline declarations;
`mcps import <name> <extension>` converts one named native MCP connection into a
project-workspace extension. Neither operation stamps native entries with ownership
metadata. Otherwise, manual preservation, relocation, or removal owns recovery
from an unowned collision.

Authority to change a unit is not authority to decide its contents. Where one
owned unit carries the realization of several extensions, its required content
follows from complete desired state, so an operation acting on one extension
still writes what all of them require. Proving ownership while writing from a
narrower view of desired state destroys the other extensions' realization
without ever violating an ownership rule.

## Recover through ordinary operations

Known invalid states should be recoverable through the command that expresses
the intended change, through sync, through a narrow lint normalization, or by
correcting workspace-authored settings, manifests, or content. AXM should not
need a generic repair command.

The state model and command boundaries should make invalid states difficult for
AXM to create, easy to diagnose, and straightforward to leave.

## Change one semantic closure at a time

An operation establishes its promised result for the selected extension and the
state connected by reachability, combined desired/lock/canonical postconditions,
shared native ownership units, or jointly validated invariants. That connected
state is one semantic mutation closure. Physical file co-location alone does
not join closures.

Global sync automatically applies ready independent closures. A blocked closure
receives no writes; a handled failure rolls back only its closure; later
independent closures continue. AXM exits nonzero and reports every closure
outcome when the complete request does not converge, including when some work
committed.

## Make repeated use safe

Running a successful command again with the same inputs should produce no
further change. Plans must be checked against current state before application.
The executable specification `cli/changes-do-not-interleave` owns the
obligation that concurrent workspace changes must not interleave.

Handled failures roll back the affected semantic closure, including its
settings, lock, canonical-content, and owned-output changes. After abrupt
process exit, AXM protects authoritative files, complete canonical-directory
publication, and authored and unowned content. The next mutation converges from
surviving authority; it does not finish, resume, or roll back interrupted
command intent.

## Keep overrides rare and honest

Routine behavior deserves an explicit mode such as `--preview`, `--reinstall`,
or `--ignore-release-age`. The binding override boundary is the executable
specification `cli/force-bypasses-only-named-policies` in the
[specification catalog](../../specifications/catalog.md): a named override bypasses
only its explicitly named policy and never a hard invariant.

`--yes` approves in advance the one documented confirmation a command
declares, and only the commands that declare one expose it. It does not
broaden permission, never satisfies a named policy override or an
interactive-only trust condition, and an override flag does not imply it.

## Specify the promises of each feature

Executable specifications own each feature's promises. Each one lives beside
the source it governs and is addressed by its stable identity; the
[specification catalog](../../specifications/catalog.md) resolves an identity
to its owning project and file. Specifications exercise observable outcomes, significant failure
paths, preserved state, and repeated execution. Implementation tests are
internal evidence for the code they cover; they do not own promises or make a
second copy of the implementation.
