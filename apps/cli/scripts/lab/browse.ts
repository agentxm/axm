import { Prompt } from "effect/cli";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as Formatter from "effect/Formatter";
import { asciiGlyphs } from "../../src/screen/glyphs.js";
import { promptTheme } from "../../src/screen/ask/prompt.js";
import type { GalleryFixture } from "../../src/test-support/gallery/fixture.js";
import { sampleAsks } from "../../src/test-support/gallery/samples/sample-asks.js";
import * as Option from "effect/Option";
import { resolveSize, type LabStyle } from "./shared.js";
import { viewFixtures } from "./view.js";
import { recordingKind, playbackDuration, recordings, playRecording } from "./play.js";
import { scenarios, browseScenario, compareTransfers } from "./scenarios.js";

export const browseFixtures = (fixtures: ReadonlyArray<GalleryFixture>, style: LabStyle) =>
  Effect.gen(function* () {
    const theme = yield* Prompt.Theme;
    const flags = { ascii: style.glyphs === asciiGlyphs, plain: !style.colors };
    const choices = [
      ...scenarios.map((example) => ({
        title: "Run " + example.name,
        description:
          "axm " +
          example.args.join(" ") +
          (example.condition ? " · " + example.condition : " · local"),
        value: () => browseScenario(example, flags),
      })),
      {
        title: "Compare transfers · blind",
        description: "Run two live installs, then reveal the verified order",
        value: () => compareTransfers(style),
      },
      ...sampleAsks.map((sample) => ({
        title: "Try a prompt · " + sample.name,
        value: () =>
          resolveSize(Option.none()).pipe(
            Effect.flatMap((size) => Prompt.run(sample.ask(size, theme))),
            Effect.flatMap((answer) => Console.log(Formatter.format(answer))),
            Effect.catchTag("QuitError", () => Console.log("Cancelled.")),
          ),
      })),
      ...Array.from(yield* recordings, ([name, events]) => ({
        title: "Replay events · " + name,
        description: recordingKind(name) + " · " + playbackDuration(events, 1),
        value: () => playRecording(name, events, 1),
      })),
      ...fixtures.map((fixture, index) => ({
        title: "View example · " + fixture.name,
        value: () => viewFixtures(fixtures, index, style),
      })),
    ];
    for (;;) {
      const size = yield* resolveSize(Option.none());
      const prompt = Prompt.AutoComplete<(typeof choices)[number]["value"]>({
        maxPerPage: Math.max(1, Math.min(10, size.rows - 4)),
        message: "Choose an example (type to filter, Esc to quit)",
        choices,
      });
      const picked = yield* Prompt.run(prompt).pipe(
        Effect.catchTag("QuitError", () => Effect.succeed(undefined)),
      );
      if (picked === undefined) return;
      yield* picked();
    }
  }).pipe(
    Effect.provideService(Prompt.Theme, promptTheme(style.colors, style.glyphs === asciiGlyphs)),
  );
