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

The output decision established the settled half of human presentation: a
typed `Doc` tree painted by one terminal owner. Live presentation had no
equivalent contract. Three mechanisms coexisted. Plan execution published
typed lifecycle events to an invocation-scoped broadcast marked experimental,
and the only subscriber flattened each event into one spinner label. The
extension-lifecycle feature exposed a bracket-style presentation port that
wrapped source resolution so the CLI could show a spinner around it, with no
detail crossing the boundary. Every other long operation wrapped a whole core
call in one static-label task.

The consequences were visible. The frame could not show which unit was
downloading, how far along it was, or that the operation was waiting on
another process. Machine progress events on stderr were derived from spinner
labels, so an agent consuming them received less than core had produced.
Waiting and restoration had no first-class presentation. Every new long
operation had to choose one of three mechanisms, and each choice coupled a
feature to presentation timing.

The live contract must keep core independent of the terminal, let a machine
consumer observe everything a human observes, keep presentation cheap regardless
of event volume, guarantee that settled output never overtakes live output,
and leave the painter replaceable.

## Accepted choice

Every long-running operation publishes typed lifecycle events to one
invocation-scoped broadcast, and every consumer of live progress is an
independent subscriber to that broadcast.

The event union is schema-backed and carries identifiers, labels, counts, and
states, never formatted strings. Its members are `OperationStarted`,
`PhaseStarted`, `UnitStarted`, `UnitProgress`, `UnitResolved`, `Waiting`,
`WaitEnded`, and `OperationSettled`. Every event carries a per-operation
monotonic sequence number and a wall-clock timestamp. `OperationSettled` is
terminal and occurs exactly once per operation. The phase vocabulary distinguishes resolution, acquisition, and verification
from planning and applying, so narration identifies the work actually in flight. A non-plan operation settles
with the outcome `completed` when it finishes successfully; plan-family
operations settle with the outcome their resolution derives.

The lifecycle service owns the broadcast, assigns sequence numbers, exposes a
drain latch, and lets a subscriber register as lossless. Publishing is a no-op
when no service is in context, so library code publishes unconditionally.
Producers cover plan execution, source resolution, downloads, per-agent
materialization, sync preflight, and upgrade steps. The bracket port and the
static task wrappers are retired.

The broadcast is unbounded. Three obligations make that safe:

1. Lifecycle events are discrete state transitions, so their count is
   proportional to the planned units. Continuous measurements such as download
   bytes are throttled at the producer and never published per chunk.
2. The human observer folds events in order. It prints selected transitions
   and samples current activity on a bounded schedule for slow terminal work.
   Frequent measurements update state without producing a line per tick.
3. Every operation ends with a terminal event. Settled output waits for each
   lossless subscriber to observe that event and complete its drain latch.

The invocation registers the appropriate lossless consumer for the output
mode. Human mode prints progress to stderr. Machine mode encodes lifecycle
events on stderr unless quiet suppresses progress. Telemetry uses a local
sliding window and stays independent of the drain latch.

At `OperationSettled`, the result waits for that latch before printing.
Core owns identifiers, labels, counts and states. The CLI owns human wording.

Accepting authority: maintainer approval in session. The executable
specifications `cli/machine-progress-events-follow-the-lifecycle-schema`,
`cli/long-running-operations-emit-lifecycle-events`, and
`cli/non-tty-output-is-plain-and-unpadded` own the enforceable obligations;
this record owns the choice and its rationale.

## Amendment for waiting and recovery

A single sample could make a transfer that paused early look further along
than one advancing steadily. The observer now uses one scoped Effect schedule
per eligible human operation. Its first delay lets fast commands finish
quietly. For install, update, sync and uninstall, draw one transient stderr
line after 500 ms and wait at least 125 ms after each acknowledged draw.
Read the latest reduced facts on each tick. Two seconds without a change
in a displayed unfinished amount can show a pause. Only a subsequent increase
can show renewed movement. A total permits a proportional meter rounded down.

AXM_NO_ANIMATION=1 preserves the four static opportunities at approximately
1.5, 4.5, 10.5 and 22.5 seconds. Other commands retain that schedule.
Neither path queues frames or delays completion to display a minimum frame. Clock time
starts at observer attachment. It says nothing about process launch time or
the duration of a particular request.

Only one running item can supply a measurement. Compare the last displayed
amount within the same phase, unit, measure, total and attempt. A transition,
a reset or a wait breaks that comparison. An unchanged amount warrants one
notice. After that notice the first observed increase can announce renewed
movement, even between checks. Neither observation establishes a cause or a
durable change. Unmeasured work can receive a later elapsed reminder.
Checks acquire the existing diagnostic permit opportunistically. A question
or a wait takes precedence. Settlement stops the timer and joins any write
in flight before acknowledging the terminal event.

Unit labels identify the work. A materialization step uses its typed
extension name and keeps the source, version, reason and downgrade evidence
on the plan and result. The registry observer already knows the purpose,
attempt limit and delay when it reports a scheduled retry. It supplies human
wording or the machine detail at that boundary. An attempt in flight is a
separate observation. Closing a wait establishes neither lock acquisition
nor success, so only the lifecycle stream records the end of a wait.

The executable specifications `cli/activity-reports-observed-work`,
`cli/registry-retry-reports-the-scheduled-attempt` and
`cli/output-preserves-committed-history` describe the visible behavior.

## Rationale

One typed stream gives every consumer the same facts at the same resolution.
The CLI can summarize current work, the machine writer can
forward exactly what core produced, and telemetry can count without any of
them reaching into feature code. A schema-backed union makes the machine
channel a published contract instead of an accident of spinner wording.

Bounded backpressure was rejected because a bounded broadcast retains each
message until every current subscriber has taken it. One slow subscriber
would suspend the publisher for all, so a lagging telemetry sink in human mode
would stall the operation unless every such subscriber remembered to add its
own buffer. The three obligations above deliver the same safety without a
global capacity bound: volume is bounded by construction, the only latency-
sensitive consumer reads latest state, and completion is explicit.

A bracket port was rejected because it only marks where feedback belongs and
cannot carry detail. Per-call progress callbacks were rejected because each
call site would define its own shape and the machine channel would again be
assembled from presentation calls. Operation-level Effect streams were
rejected because they make every operation's return type carry presentation
concerns and give the settled result and the live stream overlapping
authority.

## Material alternatives

- **Keep the three mechanisms and improve the spinner.** Machine progress
  would remain derived from labels and every new operation would still choose
  a mechanism. Rejected.
- **Bounded broadcast with backpressure.** Global suspension by one slow
  subscriber, as described above. Rejected.
- **Bracket-style presentation ports per feature.** No detail crosses the
  boundary and the frame cannot compose per-unit progress. Rejected.
- **Progress callbacks passed into each operation.** Shape drift per call
  site and no single machine contract. Rejected.
- **Operations return an Effect stream of events.** Presentation enters every
  operation's type and duplicates the settled result's authority. Rejected.
- **Adopt a terminal framework as the live contract.** The framework's
  component tree would become the feature contract before the event model is
  established, foreclosing the renderer choice this record keeps open.
  Rejected.

## Consequences

Positive:

- the transcript and current activity report progress, waiting, and restoration
  from the same facts core records;
- a machine consumer observes every lifecycle event in order and before the
  result document;
- new long operations publish events and inherit presentation without
  touching the terminal owner;
- the projector fold is pure, so a recorded event log verifies the frame
  deterministically; and
- the painter and frame remain replaceable behind two typed contracts, the
  `Doc` tree and the event stream.

Negative:

- the machine progress event shape changed: the `phase`, `percent`, and
  `message` fields are gone and the encoded lifecycle event replaced them,
  which is a pre-launch contract break called out in its specification
  impact;
- every producer must publish a terminal event on every exit path, including
  failure and interruption, or settled output waits on the drain;
- continuous measurements need producer-side throttling, which each download
  or copy loop must own; and
- telemetry may drop events under pressure by design, so it counts trends and
  never reconstructs an operation.

## Required evidence

The decision holds only while these tests pass:

- a lagging lossless subscriber never stalls the publisher, loses no event,
  and delays the result document until it has drained;
- the event count of the largest end-to-end plan is proportional to its
  planned units, with continuous measurements throttled;
- virtual time distinguishes advancing, unchanged and renewed work and an
  acknowledged diagnostic holds the drain until delivery completes;
- the projector fold over a recorded event log is deterministic and yields the
  same progress state at every terminal width;
- an interruption mid-apply delivers `OperationSettled` to every subscriber and
  closes the operation scope with no leaked fibers; and
- every event round-trips through the published schema.

## Optionality proof

The renderer conformance suite pairs recorded event logs with golden `Doc`
fixtures and asserts, for any painter, the width property at 40, 80, 120, and
200 columns, color and glyph fallbacks, frame and transcript interleaving,
projector determinism, and interruption restore. A bounded alternative painter
with a different visual language ran through the same suite behind the same
seam.

Spike result: the alternative painter passed the same suite as the
production painter without any change to feature views, the `Doc`
vocabulary, the event stream, the projector, or the frame. The only defects
the suite caught were the alternative's own line-ending and nesting
mistakes, which the width, color, and glyph checks localized to painter code
in minutes. A renderer swap is therefore bounded to the painter behind the
`Doc` seam, and the suite is the acceptance gate for any future one.

## Amendment: spike painter retired

Once the seam was established, the spike painter was retired: it was never a
product feature, and keeping it meant maintaining a second rendering of every
node. The suite remains parameterized by its `Painter` interface and runs
against the production painter alone; a future painter becomes acceptable by
registering beside it and passing the same suite.

## Superseded: live ledger and live frame

The [ledger grammar decision](cli-ledger-grammar-and-application-owned-prompts.md)
initially joined plan rows to progress by unit id and painted them in a live
frame. Its transcript amendment and its accepted choice supersede both:
required reviews and results are durable documents, and current activity is one
transient stderr line drawn from lifecycle facts without a plan join. Where
this record mentions a frame or a live row, it describes that earlier
presentation; the event contract itself is unchanged. `Waiting.subject` still
identifies the paused unit when one is known.

## Amendment: the attempt in flight

`UnitProgress` carries an optional `attempt` of `{ n, of }`: which attempt at a
unit's work produced the measurement, and how many the producer may make. It
stays a count, not a phrase, so the machine event and the human row read the
same fact and each words it its own way. A producer that does not retry omits
it, and an observer that sees no attempt reports the unit's ordinary state.

The producer states it because only the producer knows its policy. A registry
request provides the attempt to the work it governs, and the archive download
reports it with the bytes that attempt received; the attempt limit is the one
the policy will actually spend, so a request it will not replay reports a
single attempt. Because a new attempt is a discrete transition rather than a
continuous measurement, it is published as soon as it changes instead of
waiting out the throttle interval, which leaves the event count proportional to
attempts and still bounded.

The live row names the retry in place of its measurement, because a restarted
attempt counts the same bytes again and the attempt is what explains the wait.
`cli/retried-work-names-the-attempt-in-flight` owns that obligation.

## Amendment: a resolved unit states why it failed

`UnitResolved` carries an optional `failure` of `{ category, detail }`: the
category its producer chose from the plan vocabulary and the detail sentence it
settled with. It is present only where the unit's state is `failed` or
`blocked`, and absent from every unit that settled as planned.

The producer states it because only the producer knows why. Plan execution sets
it from the step's own `StepFailure`; the unit observer sets it from a failing
exit whose cause carries one, and omits it for a defect, which is an invariant
violation with no producer sentence to report. The detail is redacted before it
is published, the same way every other reported failure text is.

This is the one fact on the stream that is a sentence rather than an
identifier, and it stays a fact: it is the producer's own detail, not a phrase
chosen for a terminal, and each consumer words its row its own way. The live
frame reads it so a failed row can say why while the operation is still
running, instead of a reader waiting for the result document to learn what
happened three units ago. Telemetry keeps counting events and never carries the
text.

## Amendment to distinguish observation from commitment

A successful observation reports `completed`. A successful plan step reports
the state derived from its settlement evidence and carries the proposal
shown in review. Consumers can distinguish a completed lookup or acquisition
from a committed closure. The terminal document still owns restoration and
the disposition of interrupted work.

## Supersession and reconsideration

Reconsider the unbounded broadcast if a producer cannot keep its event count
proportional to planned units or cannot throttle a continuous measurement at
its source. Reconsider the single stream if the CLI gains concurrent
independent operations within one invocation that the operation identifier
cannot distinguish. Reconsider the drain-before-settled rule only if a
consumer needs the result document before progress has finished, which today
no consumer does. Any superseding decision must keep the machine event a
published schema and must keep core independent of the terminal owner.
