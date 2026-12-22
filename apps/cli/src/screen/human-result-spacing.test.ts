import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { humanScreenLayer, makeRecordingStreams } from "../test-support/screen-harness.js";
import { Output, writeResult } from "./output.js";
import { blank, callout, headline, next, paintText, paragraph, table } from "./paint-text.js";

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
          children: [paragraph({ text: "No extension to update" })],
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
        "No extension to update",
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
