---
type: Decision
status: stable
description: Long-running AXM operations publish one schema-backed lifecycle event stream that the human progress observer, the machine event writer, and telemetry consume independently.
depends-on:
  - ./cli-output-view-model-and-terminal-ownership.md
  - ../commands/output.md
  - ../commands/terminal-design.md
  - ../../../contributing/guides/executable-specifications.md
---

# CLI live-event contract

## Context and forces

Long operations need live feedback for people, an equivalent progress channel
for machine consumers, and counts for telemetry. Core must stay independent of
the terminal; a machine consumer must observe everything a human observes;
presentation must stay cheap regardless of event volume; and settled output
must never overtake live output.

## Accepted choice

Every long-running operation publishes typed lifecycle events to one
invocation-scoped broadcast, and every consumer of live progress is an
independent subscriber to that broadcast.

The event union is schema-backed and carries identifiers, labels, counts, and
states rather than formatted strings. Its members are `OperationStarted`,
`PhaseStarted`, `UnitStarted`, `UnitProgress`, `UnitResolved`, `Waiting`,
`WaitEnded`, and `OperationSettled`. Every event carries a per-operation
monotonic sequence number and a wall-clock timestamp. `OperationSettled` is
terminal and occurs exactly once per operation. The phase vocabulary
distinguishes resolution, acquisition, and verification from planning and
applying, so narration identifies the work actually in flight. Core owns
identifiers, labels, counts and states; the CLI owns human wording.

The lifecycle service owns the broadcast, assigns sequence numbers, exposes a
drain latch, and lets a subscriber register as lossless. Publishing is a no-op
when no service is in context, so library code publishes unconditionally.
Producers cover plan execution, source resolution, downloads, per-agent
materialization, sync preflight, and upgrade steps.

The broadcast is unbounded. Three obligations make that safe:

1. Lifecycle events are discrete state transitions, so their count is
   proportional to the planned units. Continuous measurements such as download
   bytes are throttled at the producer and never published per chunk.
2. The human observer folds events in order and samples current activity on a
   bounded schedule. Frequent measurements update state without producing a
   line per tick.
3. Every operation ends with a terminal event. Settled output waits for each
   lossless subscriber to observe that event and complete its drain latch.

The invocation registers the lossless consumer for its output mode. Human mode
prints progress to stderr. Machine mode encodes lifecycle events on stderr
unless quiet suppresses progress. Telemetry reads through a local sliding
window and stays independent of the drain latch.

### Outcomes and failures

A successful observation such as a lookup or acquisition settles `completed`.
A successful plan step reports the state derived from its settlement evidence
and carries the proposal shown in review, so consumers can distinguish an
observation from a committed closure. The terminal document owns restoration
and the disposition of interrupted work.

`UnitResolved` carries an optional `failure` of `{ category, detail }` only
when its state is `failed` or `blocked`. The producer chooses the category
from the plan vocabulary and supplies its own redacted detail sentence; a
defect carries none. It is the one sentence on the stream, and it stays the
producer's fact rather than terminal wording. Telemetry never carries it.

`UnitProgress` carries an optional `attempt` of `{ n, of }` from producers that
retry, using the limit their policy will actually spend. A new attempt is a
discrete transition, so it is published immediately rather than throttled.
`Waiting.subject` identifies the paused unit when one is known.

### Human sampling

The human observer runs one scoped Effect schedule per eligible operation. Its
first delay lets fast commands finish quietly. For install, update, sync and
uninstall, it draws one transient stderr line after 500 ms and waits at least
125 ms after each acknowledged draw. `AXM_NO_ANIMATION=1` and other commands
use static observations at approximately 1.5, 4.5, 10.5 and 22.5 seconds.
Neither path queues frames or delays completion to show a minimum frame, and
clock time starts at observer attachment.

Each tick reads the latest reduced facts. Two seconds without change in a
displayed unfinished amount, compared within the same phase, unit, measure,
total and attempt, warrants one pause notice; only a later increase announces
renewed movement. A transition, reset or wait breaks the comparison. Neither
observation establishes a cause. A total permits a proportional meter rounded
down, unmeasured work can receive a later elapsed reminder, and a retried unit
names its attempt in place of its measurement. Checks take the diagnostic
permit opportunistically so a question or wait takes precedence. Settlement
stops the timer and joins any write in flight before acknowledging the
terminal event. Closing a wait establishes neither lock acquisition nor
success.

Accepting authority: maintainer approval. The executable specifications
`cli/machine-progress-events-follow-the-lifecycle-schema`,
`cli/long-running-operations-emit-lifecycle-events`,
`cli/non-tty-output-is-plain-and-unpadded`, `cli/activity-reports-observed-work`,
`cli/registry-retry-reports-the-scheduled-attempt`,
`cli/retried-work-names-the-attempt-in-flight` and
`cli/output-preserves-committed-history` own the enforceable obligations.

## Rationale

One typed stream gives every consumer the same facts at the same resolution.
The CLI can summarize current work, the machine writer can forward exactly
what core produced, and telemetry can count without any of them reaching into
feature code. A schema-backed union makes the machine channel a published
contract rather than an accident of presentation wording.

A bounded broadcast retains each message until every current subscriber takes
it, so one slow subscriber would suspend the publisher for all. The three
obligations above deliver the same safety without a global capacity bound:
volume is bounded by construction, the only latency-sensitive consumer reads
latest state, and completion is explicit. Only producers know their retry
policy and failure reasons, so they state those facts and each consumer words
them its own way.

## Material alternatives

- **Bounded broadcast with backpressure.** Global suspension by one slow
  subscriber. Rejected.
- **Bracket-style presentation ports per feature.** They mark where feedback
  belongs but carry no detail. Rejected.
- **Progress callbacks passed into each operation.** Shape drift per call site
  and no single machine contract. Rejected.
- **Operations return an Effect stream of events.** Presentation enters every
  operation's type and duplicates the settled result's authority. Rejected.
- **Machine progress derived from human labels.** The machine consumer would
  receive less than core produced. Rejected.

## Consequences

Positive:

- human activity, machine events and telemetry report progress, waiting and
  restoration from the same facts core records;
- a machine consumer observes every lifecycle event in order and before the
  result document;
- new long operations publish events and inherit presentation without touching
  output code; and
- the progress fold is pure, so a recorded event log verifies it
  deterministically.

Negative:

- every producer must publish a terminal event on every exit path, including
  failure and interruption, or settled output waits on the drain;
- continuous measurements need producer-side throttling in each download or
  copy loop; and
- telemetry may drop events under pressure by design, so it counts trends and
  never reconstructs an operation.

## Required evidence

The decision holds only while these tests pass:

- a lagging lossless subscriber never stalls the publisher, loses no event,
  and delays the result document until it has drained;
- the event count of the largest end-to-end plan is proportional to its
  planned units, with continuous measurements throttled;
- virtual time distinguishes advancing, unchanged and renewed work, and an
  acknowledged diagnostic holds the drain until delivery completes;
- the progress fold over a recorded event log is deterministic;
- an interruption mid-apply delivers `OperationSettled` to every subscriber
  and closes the operation scope with no leaked fibers; and
- every event round-trips through the published schema.

## Supersession and reconsideration

Reconsider the unbounded broadcast if a producer cannot keep its event count
proportional to planned units or cannot throttle a continuous measurement at
its source. Reconsider the single stream if the CLI gains concurrent
independent operations within one invocation that the operation identifier
cannot distinguish. Reconsider the drain-before-settled rule only if a
consumer needs the result document before progress has finished. Any
superseding decision must keep the machine event a published schema and keep
core independent of the terminal.
