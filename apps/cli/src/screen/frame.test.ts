import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Queue from "effect/Queue";
import * as Stream from "effect/Stream";

import { Frame, FrameLive, type ActiveView } from "./frame.js";
import { makeTestOutputStreams } from "./streams.js";
import {
  makeTerminalReplay,
  replayBytes,
  terminalTranscript,
} from "@agentxm/test-support/terminal-replay";

const active = (text: string, kind: ActiveView["kind"] = "activity"): ActiveView => ({
  owner: Symbol(text),
  kind,
  part: () => [{ _tag: "raw", content: text }],
});

const harness = (options?: { animate?: boolean }) => {
  const streams = makeTestOutputStreams({ stdoutIsTTY: true, stderrIsTTY: true });
  return {
    ...streams,
    layer: Layer.provide(
      FrameLive({ animate: options?.animate ?? true, quiet: false, colors: false }),
      streams.layer,
    ),
  };
};

describe("Frame transcript ownership", () => {
  it.effect("does not let stale owners remove a newer question", () => {
    const h = harness();
    return Effect.gen(function* () {
      const terminal = yield* makeTerminalReplay({ convertEol: true });
      const frame = yield* Frame;
      const old = active("old", "interaction");
      const current = active("Choose agents", "interaction");
      yield* frame.updateActive(old);
      yield* frame.updateActive(current);
      yield* frame.finishActive(old.owner, "wrong answer\n");
      yield* frame.finishActive(old.owner, "");
      yield* replayBytes(terminal, h.state.stderr.join(""));
      expect(terminalTranscript(terminal)).toBe("Choose agents");
      yield* frame.finishActive(current.owner, "Agents: editor\n");
    }).pipe(Effect.provide(h.layer), Effect.scoped);
  });

  it.effect("keeps a question usable without animation", () => {
    const h = harness({ animate: false });
    return Effect.gen(function* () {
      const terminal = yield* makeTerminalReplay({ convertEol: true });
      const frame = yield* Frame;
      yield* frame.updateActive(active("Hidden activity"));
      yield* frame.updateActive(active("Answer this question", "interaction"));
      yield* replayBytes(terminal, h.state.stderr.join(""));
      expect(terminalTranscript(terminal)).toBe("Answer this question");
    }).pipe(Effect.provide(h.layer), Effect.scoped);
  });

  it.effect("preserves committed text through resize without trusting old cursor geometry", () =>
    Effect.gen(function* () {
      const resizes = yield* Queue.unbounded<number>();
      const streams = makeTestOutputStreams({
        stdoutIsTTY: true,
        stderrIsTTY: true,
        resize: Stream.fromQueue(resizes),
      });
      const terminal = yield* makeTerminalReplay({ convertEol: true });
      yield* Effect.gen(function* () {
        const frame = yield* Frame;
        yield* frame.stderr("History must survive\n");
        yield* frame.updateActive(active("x".repeat(75), "interaction"));
        yield* replayBytes(terminal, streams.state.stderr.join(""));
        const written = streams.state.stderr.length;
        terminal.resize(20, 4);
        streams.state.size = { columns: 20, rows: 4 };
        yield* Queue.offer(resizes, 20);
        for (let i = 0; i < 50 && streams.state.stderr.length === written; i += 1)
          yield* Effect.yieldNow;
        yield* frame.updateActive(active("New controls", "interaction"));
        yield* frame.settle;
        yield* replayBytes(terminal, streams.state.stderr.slice(written).join(""));
        expect(terminalTranscript(terminal)).toContain("History must survive");
        // The frame after a resize abandons the old tail with a newline and
        // never moves the cursor up into history.
        const afterResize = streams.state.stderr[written] ?? "";
        expect(afterResize.replace(`${String.fromCharCode(27)}[?2026h`, "")).toMatch(/^\r\n/u);
        expect(afterResize).not.toMatch(new RegExp(`${String.fromCharCode(27)}\\[\\d+A`, "u"));
      }).pipe(
        Effect.provide(
          Layer.provide(FrameLive({ animate: false, quiet: false, colors: false }), streams.layer),
        ),
        Effect.scoped,
      );
    }).pipe(Effect.scoped),
  );
});
