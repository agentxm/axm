---
type: Architecture
status: stable
description: How AXM presents human results, progress and prompts, adapts to different terminals, and verifies terminal behavior.
depends-on:
  - ./output.md
  - ../decisions/cli-output-view-model-and-terminal-ownership.md
  - ../decisions/cli-live-event-contract.md
  - ../decisions/cli-ledger-grammar-and-application-owned-prompts.md
  - ../decisions/cli-result-shapes-and-one-grammar.md
---

# Terminal design

AXM prints ordinary lines that stay in scrollback. A command should answer
the question a person asked even when they save stdout and read it later.
[CLI output](output.md) owns channel and schema contracts.
[Interaction](interaction.md) owns eligibility, decisions and cancellation.

## Choose the result

- Print a scalar value on its own line. For a single outcome, give the
  disposition and the facts needed to act on it.
- Lead with the outcome of a mutation. Qualify partial success and limited
  delivery immediately. Group failures by cause with the affected names,
  versions and recovery. Scope restoration to the changes it covered.
- Use aligned rows when a person needs to compare changes. Group pack members
  with their owner. Summarize repeated unchanged or unselected rows once.
  In verbose output, put their full lists after changes and exceptions.
  A successful update needs the changed identities, versions and totals.
  Reserve paths and per-file evidence for detailed output unless they affect
  a decision or recovery.
- Group related warnings. Keep each affected identity and migration command
  distinct. Group early releases only when the policy, waiting period and
  eligibility time match. Keep publication times and dependency chains in
  verbose output.
- On failure, name the affected item, what happened, what changed and a safe
  recovery when one exists. Offer a next command only when it advances the task.
- Use direct verbs. Reserve success for confirmed outcomes. Keep a pending
  external action distinct from a completed local step.

## Show work and decisions

Short commands usually need only their result. On a terminal, a longer
operation can show a useful task name and a short supporting fact. Use the
same headings, extension identities and status marks as the result. When
several items run together, describe the group. Show a total only for a
coherent population. A finished item may have failed or rolled back.

Report scheduled retries, lock holders and the first actionable failure as
they occur. Refer back to a repeated cause only when it matches. Describe
a pause by the unchanged measurement and acknowledge renewed movement only
after observing it. The [live-event decision](../decisions/cli-live-event-contract.md)
owns sampling and settlement. Verbose mode adds phase totals.

After interruption, distinguish retained and restored changes, work still
to apply and any destinations AXM could not verify. Offer a rerun only from
a safely renderable invocation. A retry can require a change in access or
a check of existing files first.
Quiet mode keeps decisions, required instructions and actionable failures.

Print the candidate and material risks before requesting approval. Effect
prompts own their input and redraw their controls on stderr. Once the question
ends, leave its context in scrollback. Print instructions for an external
action once and keep them available when the wait ends.

## Fit the destination

Effect CLI supplies help layout, terminal capabilities, prompts and display
width. AXM formats its own result rows, prose, copyable values and diagnostics.
Views return lines or formatting functions. They use the actual destination's
width and style when the result is written.

- Measure display cells. Omit empty columns. Keep full publisher and extension
  identities on narrow screens by stacking values beneath them. Say which
  optional columns were hidden. Wrap prose and paths at useful boundaries.
  Leave identifiers, commands, URLs and verbatim content intact for copying.
- Detect stdout and stderr separately. A redirected stream receives natural
  width text with no terminal escapes. A redirected result can coexist with
  an interactive stderr prompt.
- Use text and shapes to distinguish success, warning and failure. Color
  reinforces meaning. A monochrome prompt can underline the focused choice.
  Use ASCII symbols on request or when the locale requires them.
- Use at most one transient activity line on stderr for slow installs, updates,
  syncs and uninstalls. Leave the last cell free. Clear the line before a
  question, message or result. Preserve retry notices, waits and failures as
  ordinary lines. AXM_NO_ANIMATION=1 selects occasional static updates.

## Review and terminal support

Use the [terminal UX guide](../../../contributing/guides/terminal-ux.md) to
try disposable scenarios, inspect the gallery and reproduce key sequences.
The gallery checks multiple widths, color parity, ASCII and saved results.
Process tests exercise stream separation, input, cancellation, resize and
terminal restoration. Inspect foreground focus and legibility manually.

Check light and dark themes, tmux, VS Code, Warp and Windows Terminal.
Use narrow and short panes, ordinary pipes and CI logs. A terminal too small
to start a question must give a way to supply the required input.

## Time to first output

For `axm --version` and a warm workspace listing, target a first byte within
300 ms at the median and 400 ms at p95. Target a complete warm listing
within 700 ms at p95. Review the trend from
`benchmarks/cli/time-to-first-output.bench.ts` against these diagnostic
targets. The executable performance specifications own required bounds.
