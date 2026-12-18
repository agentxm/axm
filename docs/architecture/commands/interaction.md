---
type: Architecture
status: stable
description: How every command declares its interaction capabilities, when AXM may prompt, what preview and pre-approval mean, which conditions can be approved in advance and which only interactively, and how a refused approval names its recovery.
depends-on:
  - ./overview.md
  - ./output.md
  - ./terminal-design.md
  - ../workspace/sources.md
  - ../decisions/cli-ledger-grammar-and-application-owned-prompts.md
---

# Interaction

AXM asks a question only when a person can answer it and the answer changes
what the command does. Every other path is deterministic: the command either
has what it needs or fails naming what is missing. Which questions a command
can ask, and which of them can be answered in advance, is declared beside the
command rather than inferred from its flags.

## Responsibilities

This document owns the interaction contract: the capability declaration every
command carries, the flags that declaration may expose, the conditions under
which a prompt may open, the meaning of `--preview`, `--yes`, and
`--non-interactive`, the distinction between conditions that can be approved
in advance and conditions that require an interactive answer, the shape of a
refused approval's recovery, and the outcome of each interaction.

[Terminal design](terminal-design.md) owns presentation. Planners determine
risk conditions and commands decide what an answer means. Executable
specifications are indexed by the [catalog](../../../specifications/catalog.md).

## Invocation

Effect CLI owns the grammar, validation and dispatch. AXM needs a fallback
renderer for errors and built-in actions before a handler runs. It also
needs to protect plain credential output and decide whether networked
tracing can start. A single projection of startup controls makes those early
decisions. The projection stops at `--`, applies a short cluster's value to
its last option and leaves validation to Effect CLI. Differential tests
compare it with the parser. Only parsed handlers grant command capabilities.

When adding a command, declare its interaction capabilities beside the
command, derive conditional behavior from the parsed options, and include
the route in the command allocation and invocation tests. Use the registered
identity for tracing. A failed dispatch cannot supply a command name from
untrusted operands.

## Capability declarations

Every registered command node — the root, each group, and each leaf — declares
its interaction capabilities beside its definition: whether it can assess its
change without applying it, which single documented confirmation it can
approve in advance, which interactive-only trust conditions it can meet, how
it resolves its inputs, and what persistent state it changes. The flags that
express a capability are built only from that declaration, so a command cannot
register `--preview` or `--yes` without the capability that gives the flag its
meaning, and an architecture specification compares every node's declaration
with its parsed flags and its executable evidence
through the repository's command-capability allocation check.

`--preview` is the canonical spelling of assessment
(`cli/preview-uses-the-canonical-flag`). A preview reports the exact candidate — including one
the command would refuse to apply — and changes no protected state. Each
preview route carries its own `preview-is-pure` specification, identified as
`cli/<command>/preview-is-pure` and resolved through the
[specification catalog](../../../specifications/catalog.md).

`--yes` (`-y`) is exposed only where a command declares one documented
confirmation it can approve in advance
(`cli/confirmation-flags-have-a-supported-purpose`). Three commands do:

- `demote` approves replacing workspace source authority with the externally
  sourced package, the confirmable condition its plan always carries;
- `init` applies the documented unattended defaults together with an
  explicit scope and explicit agents;
- `login` starts a new sign-in although a valid session already exists.

Every other command exposes no `--yes`. Its ordinary plans carry no
confirmable condition and apply without a prompt, and the conditions it can
meet are interactive-only, so no flag could approve them. Read-only commands
expose neither flag, because they neither assess nor confirm.

## Selection and approval

Two kinds of question exist, and they answer to different inputs.

A **selection** gathers input the command has no other source for: which
coding agents to configure during setup, which extensions to install from a
source that offers several, or the answers workspace initialization collects.
An install asks that once, across every type the source offers
(`cli/install/source-selection-is-one-question`). Selection is replaced by
flags and arguments, never by `--yes`. A
command whose inputs resolve to documented defaults uses them in preview and
in unattended apply alike; a command whose inputs require an explicit choice
fails naming the missing flag when no prompt can open.

An **approval** answers whether to apply a plan that carries a confirmable
risk condition. It is asked after the plan is presented and before the
workspace transition is acquired, so what is approved is exactly what will
apply. Approval is required only when the apply has work to do and its plan
carries at least one confirmable condition
(`cli/confirmation-is-required-only-for-actionable-risk`); an explicit,
eligible mutation applies without a redundant prompt.

## Preview precedes approval

A preview is speculative. It confirms nothing, consumes no approval, and
grants none to a later invocation. On the commands that expose both flags,
`--preview` with `--yes` yields the same candidate as `--preview` alone and
opens no prompt (`cli/preview-does-not-consume-approval`). An `init` preview
resolves the same documented defaults an unattended apply would use and
reports them, so what is previewed is what `--yes` would apply
(`cli/setup/preview-resolves-inputs-without-prompts`).

## Effective interactivity

Machine mode and `--non-interactive` prohibit prompts. CI defaults to
non-interactive. Effect terminal capabilities must allow input with stdin
and stderr connected to a usable terminal. AXM requires at least 20 columns
and four rows before starting a question. Redirecting stdout alone still
allows a question. See `cli/machine-mode-never-prompts`.

A prompt that cannot open does not silently choose. A missing selection ends
the command with a usage failure naming the flag that supplies the answer. A
missing approval ends the operation as blocked, described below. Cancelling a
prompt is an answer: a cancelled approval is declined and applies nothing; a
cancelled selection ends the command with the cancelled outcome and changes no
state.

## Preapprovable and interactive-only conditions

A confirmable condition is either preapprovable or interactive-only, and the
command's declaration fixes which.

A **preapprovable** condition is the one documented confirmation a command's
`--yes` approves. With `--yes` the apply proceeds; without it the command
prompts when a prompt can open and otherwise blocks naming the flag.

An **interactive-only** condition can be approved only by a person at a
prompt. No flag approves it in advance, and a command that offers no `--yes`
treats every confirmable condition it meets this way. When a prompt can open,
the command asks; when it cannot, the operation blocks and names the
interactive route — never a flag the command does not accept.

A risk condition may instead require a named policy override. Then no prompt
and no consent flag satisfies it: the operation blocks naming the flag, and
`cli/force-bypasses-only-named-policies` owns what that flag may bypass.
Publishing content whose archive differs from Git HEAD is one such condition
(`cli/publish/requires-explicit-acceptance-for-non-head-source`); release-age
and version-constraint exceptions are others. Consent and policy stay
independent: `--yes` never substitutes for a named override, and an override
never grants approval.

## Publisher trust

An install or update whose Registry resolution replaces an accepted binding
with a different publisher for the same owner and name is a trust decision,
not a routine confirmation. The plan carries it as an interactive-only
condition, preview reports it, and only an interactive approval lets the apply
proceed (`cli/publisher-changes-require-interactive-approval`). Unattended and
machine invocations block with the interactive recovery. Accepting a binding
for the first time is not a change.
[Sources and resolution](../workspace/sources.md) owns the binding itself.

## Initialization and login

`init` initializes an absent scope. Its preview resolves inputs without
prompting and reports the documented defaults it would apply. A first unattended
apply — non-interactive, machine, or `--yes` — writes only with `--yes`, an
explicit `--scope`, and at least one explicit `--agent`; anything less ends
with the stable reason `approval-required` and writes nothing
(`cli/setup/unattended-apply-requires-explicit-intent`). An interactive setup
without `--yes` collects the same inputs at prompts. Rerunning `init` on an
initialized scope never changes agent membership or a settled instruction choice.
An explicit project `--instructions <source-file|off>` bypasses only its instruction
questions; it does not grant approval. It can settle a previously unresolved
choice with approval, preserving existing membership even when it is empty. Later changes use the instruction commands.

Project setup defaults membership only from project detections. Workstation-only
signals remain visible, unselected choices; user setup continues to use workstation
evidence. Reports include selected and detected candidates rather than the complete
catalog; the interactive picker and `agents list --available` retain the catalog.
A blocked or unresolved preview offers no runnable apply command. An actionable
suggestion carries its exact scope, agents, instruction choice, non-interactive
posture and only a replacement override already supplied by the caller.

One typed candidate supplies both confirmation and JSON target facts. Readiness and
counts follow those facts, including conflicts; a valid blocked assessment remains
`previewed`, while apply reports the observed transaction footprint. Instruction
content and alias lifecycle belong to [Instruction files](../workspace/instruction-files.md).

`login` asks one non-plan question: whether to sign in again when a valid
session already exists. Interactively it asks; `--yes` answers it in every
mode, starting a new supported sign-in flow even under `--json` or
`--non-interactive` (`cli/login/preapproval-requests-new-sign-in`). Without
`--yes`, a valid session in a mode that cannot prompt is a successful no-op
whose suggestions name `axm login --yes` for signing in as a different
account.

## Recovery from a refused approval

When approval is required and cannot be obtained, the operation resolves as
blocked in the confirmation phase with the class "approval required", and
nothing is applied. The recovery it names is always valid for the command that
produced it (`cli/approval-required-names-a-valid-recovery`):

- for a preapprovable condition, the same invocation with `--yes` appended,
  rendered with its scope and explicit global flags so it can be replayed as
  written;
- for an interactive-only condition, the same invocation with `--json` and
  `--non-interactive` removed, so it can be rerun in a terminal where the
  prompt can open — never a `--yes` the command does not accept.

When the original arguments contained a protected or unclassified value, such
as a credential-bearing locator, the recovery is a description of the rerun
and no command is rendered. Machine output carries the same blocked resolution
and the same recovery as suggestions. A declined approval resolves as
cancelled with no changes applied.

## Questions and external waits

The CLI prints the candidate and its material risks before an approval.
Effect runs the prompt on stderr and restores input on completion or
cancellation. The input permit covers one question or external wait at a
time. A selection uses arrow keys and Enter. In a multi-select, Space toggles
the focused option and Enter submits. Effect supplies Select All and Inverse
Selection. Text input validates before submission.

Enter declines an approval gate. Use `--preview --verbose` for the full
candidate before acting. Setup accepts selected agents by default at its
final confirmation. With no agents selected, setup explains the files it
would create and defaults to declining. A first install identifies the
queued selection before setup and reports retained setup if the later
installation fails or is cancelled. Replacing an existing login defaults to keeping
the current session. Quiet mode retains required review and risk information.

External sign-in and publication review print their instructions, available
code, URL and expiry once. Interactive controls can open the browser with
`o`, copy the code or URL with `c`, or stop waiting with Escape. Quiet
and unattended waits retain the instructions without key controls. A failed
open or copy leaves the instructions available. The feature result determines
whether the action succeeded, remains pending, expired or was rejected.
A pending device sign-in can name its resume command. Publication has no
authorization-resume route.

Interaction endings retain their established command semantics:

| Location      | `esc`                                                             | ctrl-c                           |
| ------------- | ----------------------------------------------------------------- | -------------------------------- |
| Inside an ask | Cancels or declines the ask; no mutation; exit 0                  | Same ask cancellation; exit 0    |
| Inside a wait | Stops waiting while the external request remains pending; exit 16 | Same wait abandonment; exit 16   |
| Elsewhere     | No interaction to end                                             | Interrupts the command; exit 130 |
