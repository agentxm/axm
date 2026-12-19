---
type: Decision
status: stable
description: Feature-owned lazy human views with shared result shapes and grammar, ordinary scrollback lines, Effect-owned terminal mechanics and prompts, and independent schema-backed machine output.
depends-on:
  - ./cli-live-event-contract.md
  - ../commands/output.md
  - ../commands/terminal-design.md
  - ../commands/interaction.md
  - ../package-architecture.md
  - ../../../contributing/guides/executable-specifications.md
---

# CLI output view model and terminal ownership

## Context and forces

AXM commands produce typed operation results that people read in a terminal
and agents parse. Human presentation must answer the question asked even when
stdout is saved and read later, read the same across commands and terminal
widths, and leave earlier output in scrollback. Machine output is a published
contract and must not depend on human wording or layout. Features should stay
free of terminal mechanics, and the CLI should not maintain terminal machinery
that its Effect release already provides.

## Accepted choice

1. **Two projections of one typed result.** A feature supplies its typed result
   and a lazy human view. Machine mode encodes the result directly through its
   schema-backed document and structured stderr events. The human view is never
   parsed or serialized to produce machine output.
2. **Effect owns terminal mechanics.** Effect CLI owns command descriptions,
   help layout, terminal capabilities, display width and prompts. Effect Stdio
   and Terminal own the process streams and input. AXM owns its result layouts,
   per-stream policy, acknowledged delivery, approval decisions and external
   waits, because these follow from the command and delivery contracts.
3. **Views are pure modules of lines.** A command's view is a module of its own,
   never a closure inside its handler. It returns lines or formatting functions
   that take the actual destination's width and style when the result is
   written; it emits no escapes or stream writes. The gallery paints every view
   module, and `views-have-fixtures.test.ts` fails on a view no fixture or
   sample imports unless it names why.
4. **Shared shapes and one grammar.** `apps/cli/src/screen/templates.ts`
   defines the shapes a human result takes — an operation result, an empty
   result and a record — each with parts in a fixed order and conditions typed
   as callouts. One title line opens every result that carries a ledger or
   table. The formatter joins headline asides, callout asides and summaries
   with the glyph set's separator, and the `axm-policy/no-spelled-separator`
   lint rule keeps CLI sources from spelling one. `screen/grammar.ts` owns the
   forms every command shares: counts, lists, sizes, durations, dates, version
   moves, sentence case and `Next` fragments. A span names the kind of value it
   carries, and the formatter derives its tint, hyperlink and unbreakability.
   Shared operation wording stays in `screen/phrases.ts`; wording one command
   speaks lives with that command.
5. **One gutter, two edges.** Marked rows paint their mark in a five-column
   gutter, and aligned content starts after it. Unmarked titles, verdicts,
   labels, empty states and hints stay at the margin. Plans and results use a
   ledger when several subjects need comparison; scalars, single outcomes and
   activity do not. Preview, review and successful receipts use signed rows,
   state common destinations once, and distinguish a shared member reference
   from an additional change.
6. **Ordinary lines preserve scrollback.** Durable progress, milestones and
   exceptions print as ordinary lines that are never folded away or replaced.
   The [lifecycle observer](cli-live-event-contract.md) may redraw at most one
   unterminated activity line on stderr between them. The diagnostic permit
   gives questions and retained messages exclusive use of the terminal. A
   resize that could have wrapped the line ends motion for that operation
   rather than reaching into scrollback to erase an uncertain row. The final
   result is a complete, independent document on stdout.
7. **Native prompts with AXM decisions.** Prompts use Effect's native
   confirmation, selection and validation. For approvals, AXM prints the
   candidate and its risks before the confirmation, whose safe default is
   decline; detailed preview remains available before acting.

[Terminal design](../commands/terminal-design.md) owns the presentation rules,
[Interaction](../commands/interaction.md) owns when prompts and waits open, and
[CLI output](../commands/output.md) owns channels.

Accepting authority: maintainer approval of the output design and its Effect
CLI amendment. Executable specifications, including
`cli/output-preserves-committed-history`, own the observable obligations.

## Rationale

A typed result with independent projections keeps machine schemas
authoritative while human wording and layout evolve. Order and presence fixed
by a type cannot drift, and a rule enforced by a type, lint rule or test needs
no paragraph of exceptions. Separators joined by the formatter follow ASCII
mode and wrapping by construction, and one grammar module makes "one fact, one
form" reviewable in one place. A view the gallery paints is a view someone
reviews.

The installed Effect release handles help, width, capabilities, stream
ownership and prompts; a custom document tree, screen service, live frame and
question reducers duplicated that work. Ordinary lines keep scrollback
trustworthy: a person can scroll back to how an operation reached its result,
and a redirected stream receives the same content without escapes.

## Material alternatives

- **Imperative rendering from command handlers.** Layout and vocabulary would
  depend on call order and features would own terminal mechanics. Rejected.
- **Render machine output from human views.** Terminal wording would become a
  wire contract and schema authority would be lost. Rejected.
- **An application-owned screen with a repainted live region.** Folding and
  final repainting broke transcript continuity, resize made cursor geometry
  uncertain, and the mechanism duplicated Effect. Rejected.
- **A terminal UI framework such as Ink.** Feature views would depend on one
  framework. Reconsider only for a concrete interaction ordinary prompts
  cannot express, with evidence for scrollback, cancellation and stream
  separation. Rejected for now.
- **A message catalog for wording.** It fragments ownership away from features
  and fixes neither order nor separators. Rejected in favor of a small shared
  grammar and feature-owned phrases.

## Consequences

Positive:

- results read the same across commands by construction, and machine schemas
  evolve independently of human output;
- separators, tense and wording each have one owner, enforced by lint;
- scrollback holds every committed fact, and redirected streams stay plain;
  and
- AXM maintains no terminal input, raw-mode, redraw or prompt-widget code.

Negative:

- native prompts give up interactive filtering in multi-selects and an
  in-question details key;
- the transient activity line stops on any resize that could have wrapped it;
  and
- every new view needs a gallery fixture or a stated reason it has none.

## Supersession and reconsideration

Reconsider a result shape when a result cannot be expressed without a new
part; add the part to the shape rather than arranging lines in a view.
Reconsider terminal ownership if the Effect release stops providing a
capability AXM relies on. Any superseding decision must keep machine output
independent of the human view and keep features free of terminal mechanics.
