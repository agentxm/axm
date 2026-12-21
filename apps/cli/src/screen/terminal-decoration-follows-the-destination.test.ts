import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { humanScreenLayer, makeRecordingStreams } from "../test-support/screen-harness.js";
import { extensionHeading, Output, writeNote, writeResult } from "./index.js";
import { paragraph } from "./paint-text.js";
import { stripTerminalFormatting } from "./width.js";

const doc = [paragraph({ text: [extensionHeading("pack", "Packs")] })];
const samples = [
  { env: { AXM_NO_ANIMATION: "1" }, color: "ansi", emoji: true },
  { env: {}, color: "ansi", emoji: true },
  { env: { COLORTERM: "truecolor" }, color: "ansi", emoji: true },
  { env: { COLORTERM: "truecolor", COLORFGBG: "15;0" }, color: "dark", emoji: true },
  { env: { COLORTERM: "24bit", COLORFGBG: "0;default;15" }, color: "light", emoji: true },
  { env: { AXM_THEME: "light", AXM_EMOJI: "0" }, color: "light", emoji: false },
  { env: { AXM_THEME: "dark", AXM_ASCII: "true" }, color: "dark", emoji: false },
  { env: { AXM_THEME: "light", FORCE_COLOR: "1" }, color: "ansi", emoji: true },
  { env: { AXM_THEME: "dark", NO_COLOR: "1" }, color: "none", emoji: false },
  { env: { TERM: "dumb" }, color: "none", emoji: false },
  { env: { LANG: "C" }, color: "ansi", emoji: false },
  { env: { CI: "1", FORCE_COLOR: "1" }, color: "ansi", emoji: false },
  { env: { AXM_EMOJI: "false" }, color: "ansi", emoji: false },
] as const;

describe("Terminal decorations", () => {
  it.effect.each(samples)(
    "renders a note beside redirected output with $env",
    ({ env, color, emoji }) => {
      const streams = makeRecordingStreams({ stderrIsTTY: true });
      return Effect.gen(function* () {
        const out = yield* Output;
        expect(out.motion).toBe(!("AXM_NO_ANIMATION" in env));
        yield* writeResult(out, doc);
        yield* writeNote(out, doc);
        expect(streams.lines("stdout")).toEqual(["Packs"]);
        const note = streams.lines("stderr").join("");
        expect(stripTerminalFormatting(note)).toBe(emoji ? "📦 Packs" : "Packs");
        if (color === "none") expect(note).toBe("Packs");
        else {
          const code = { ansi: "95", dark: "38;2;223;123;206", light: "38;2;167;40;151" };
          expect(note).toContain(`\u001b[${code[color]}mPacks`);
        }
      }).pipe(Effect.provide(humanScreenLayer(streams, { env })), Effect.scoped);
    },
  );
});
