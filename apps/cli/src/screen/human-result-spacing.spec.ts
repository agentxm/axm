import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { defineSpecification } from "@agentxm/specification-metadata";

import { humanScreenLayer, makeRecordingStreams } from "../test-support/screen-harness.js";
import { Output, writeResult } from "./output.js";
import { blank, callout, headline, next, paintText, paragraph, table } from "./paint-text.js";

export const specification = defineSpecification({
  requirement: "cli/human-result-spacing",
  title: "Human results keep related lines together and separate independent groups",
  statement:
    "AXM shall put supporting facts directly below a result headline, keep headings and diagnostics with their details, and separate independent result blocks, diagnostics and next actions with one blank line even when a preview arrives in stages.",
  class: "human-factors",
  role: "experience",
  goals: ["actionable-diagnostics"],
  boundary: "memory",
  boundaryRationale:
    "Recorded stdout preserves line boundaries across writes from the CLI formatter.",
  methods: ["example"],
  derivedFrom: ["cli/results-stand-alone-on-stdout"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("Human result spacing", () => {
  it.effect("keeps a late warning and recovery distinct from a preview on stdout", () => {
    const streams = makeRecordingStreams({ stdoutIsTTY: true, columns: 200 });
    return Effect.gen(function* () {
      const out = yield* Output;
      yield* writeResult(out, [blank]);
      yield* writeResult(out, [
        headline({
          tone: "neutral",
          text: "Would update 2 extensions",
          aside: [{ text: "no changes made" }],
        }),
        callout({
          tone: "info",
          title: "1 extension not updated",
          children: [paragraph({ text: "No package to update" })],
        }),
      ]);
      yield* writeResult(out, []);
      yield* writeResult(out, [
        callout({
          tone: "warn",
          title: "Release age exception",
          children: [paragraph({ text: "Normally eligible tomorrow" })],
        }),
        next({ actions: [{ cmd: "axm update", description: "Apply the changes" }] }),
      ]);
      expect(streams.lines("stdout").map((line) => line.trim())).toEqual([
        "Would update 2 extensions",
        "no changes made",
        "",
        expect.stringContaining("1 extension not updated"),
        "No package to update",
        "",
        expect.stringContaining("Release age exception"),
        "Normally eligible tomorrow",
        "",
        "Next",
        "axm update   Apply the changes",
      ]);
    }).pipe(Effect.provide(humanScreenLayer(streams, { env: { NO_COLOR: "1" } })));
  });

  it.each([32, 120])("keeps inventory headings attached at %i columns", (width) => {
    const inventory = table({
      columns: [{ header: "Name", role: "name" }],
      rows: [
        { heading: "Skills", cells: ["review"] },
        { heading: "Packs", cells: ["maintenance"] },
      ],
    });
    const groups = paintText([inventory], { width, colors: false }).join("\n").split("\n\n");
    expect(groups).toEqual([
      expect.stringMatching(/^Skills\n.*review$/su),
      expect.stringMatching(/^Packs\n.*maintenance$/su),
    ]);
  });
});
