import { Prompt } from "effect/cli";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as Formatter from "effect/Formatter";
import { asciiGlyphs } from "../../src/screen/glyphs.js";
import { promptTheme } from "../../src/screen/ask/prompt.js";
import type { GalleryFixture } from "../../src/test-support/gallery/fixture.js";
import { sampleAsks } from "../../src/test-support/gallery/samples/sample-asks.js";
import type { LabStyle } from "./shared.js";
import { viewFixtures } from "./view.js";
import { scenarios, runScenario } from "./scenarios.js";

export const browseFixtures = (fixtures: ReadonlyArray<GalleryFixture>, style: LabStyle) =>
  Effect.gen(function* () {
    const flags = { ascii: style.glyphs === asciiGlyphs, plain: !style.colors };
    const choices = [
      ...scenarios.map((example) => ({
        title: "Run " + example.name,
        description: "axm " + example.args.join(" "),
        value: () => runScenario(example.name, flags),
      })),
      ...sampleAsks.map((sample) => ({
        title: "Prompt " + sample.name,
        value: () =>
          Prompt.run(sample.ask).pipe(
            Effect.flatMap((answer) => Console.log(Formatter.format(answer))),
            Effect.catchTag("QuitError", () => Console.log("Cancelled.")),
          ),
      })),
      ...fixtures.map((fixture, index) => ({
        title: "View " + fixture.name,
        value: () => viewFixtures(fixtures, index, style),
      })),
    ];
    const prompt = Prompt.AutoComplete<(typeof choices)[number]["value"]>({
      message: "Choose an example (type to filter, Esc to quit)",
      choices,
    });
    for (;;) {
      const picked = yield* Prompt.run(prompt).pipe(
        Effect.catchTag("QuitError", () => Effect.succeed(undefined)),
      );
      if (picked === undefined) return;
      yield* picked();
    }
  }).pipe(
    Effect.provideService(Prompt.Theme, promptTheme(style.colors, style.glyphs === asciiGlyphs)),
  );
