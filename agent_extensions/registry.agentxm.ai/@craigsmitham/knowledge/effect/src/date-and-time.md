---
type: Checklist
title: Date and time
description: Evaluate whether instants, calendar values, durations, time zones, and current time have explicit owners.
tags: [effect, effect-v4, datetime, duration, clock, timezone, testing, dst, cron, monotonic]
status: stable
sources:
  - id: effect-datetime
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/DateTime.ts
    title: Effect 4.2.1 instants and zones
  - id: effect-clock
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Clock.ts
    title: Effect 4.2.1 wall and monotonic clocks
  - id: applied-clock
    resource: https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/packages/core/extension-kinds/src/skills/lifecycle/adapters/installation.ts
    title: AXM at 3ba5726 (Effect 4.2.1) release age evaluation
  - id: effect-duration
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Duration.ts
    title: Effect 4.2.1 ISO duration contracts
  - id: effect-datetime-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/DateTime.test.ts
    title: Effect 4.2.1 elapsed and calendar arithmetic tests
  - id: effect-pg-types
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/sql/pg/src/PgTypes.ts
    title: Effect 4.2.1 unstable PostgreSQL timestamp codecs
  - id: effect-cron-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Cron.test.ts
    title: Effect 4.2.1 cron overlap and gap tests
  - id: effect-testclock
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/testing/TestClock.ts
    title: Effect 4.2.1 controlled time
generated: { by: codex/gpt-6, at: 2026-12-12T13:56:00Z }
---

# Date and time

- [ ] Distinguish an instant, a local calendar value, an elapsed duration,
  and a schedule. A `DateTime` always identifies an instant. Assign a zone
  deliberately when converting a local appointment to an instant.[^effect-datetime]
- [ ] Read wall time through the Effect clock, for example with `DateTime.now`.
  To measure elapsed time, subtract `Clock.monotonicTimeNanos` readings from
  the same clock. Never serialize one as a timestamp.[^effect-clock][^applied-clock]
- [ ] Use `Duration` for elapsed spans, timeouts, and delays. At ISO boundaries,
  handle the `Option` returned by `Duration.fromIso` and `formatIso`. Parsing
  rejects months and years and uses 24-hour days. Formatting rejects
  infinity.[^effect-duration]
- [ ] Test the chosen arithmetic across daylight saving transitions. Zoned
  `DateTime.add` and `subtract` treat hours as elapsed time. A calendar day
  can span 23 or 25 hours.[^effect-datetime-tests]
- [ ] Match the storage or transport schema to the unit, precision, and zone
  the adapter actually uses. For example, PostgreSQL can apply its session
  zone when writing a `Date` to a `timestamp` column.[^effect-pg-types]
- [ ] Keep [retry and polling schedules](iteration.md) explicit. For zoned cron
  jobs, check how a gap affects execution and choose `onDstOverlap` for the
  repeated hour. The default is `earlier`, with `later` and `both` also
  available.[^effect-cron-tests]
- [ ] Use `TestClock` to verify sleeps, deadlines, and retries without real
  waiting. Use explicit zoned fixtures to verify the calendar rules
  independently of the host zone.[^effect-testclock][^effect-datetime-tests]

[^effect-datetime]: [Effect 4.2.1 instants and zones](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/DateTime.ts).
[^effect-clock]: [Effect 4.2.1 wall and monotonic clocks](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Clock.ts).
[^applied-clock]: [AXM at 3ba5726 (Effect 4.2.1) release age evaluation](https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/packages/core/extension-kinds/src/skills/lifecycle/adapters/installation.ts).
[^effect-duration]: [Effect 4.2.1 ISO duration contracts](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Duration.ts).
[^effect-datetime-tests]: [Effect 4.2.1 elapsed and calendar arithmetic tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/DateTime.test.ts).
[^effect-pg-types]: [Effect 4.2.1 unstable PostgreSQL timestamp codecs](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/sql/pg/src/PgTypes.ts).
[^effect-cron-tests]: [Effect 4.2.1 cron overlap and gap tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Cron.test.ts).
[^effect-testclock]: [Effect 4.2.1 controlled time](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/testing/TestClock.ts).
