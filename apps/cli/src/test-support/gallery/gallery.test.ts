import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import { displayWidth, stripTerminalFormatting } from "../../screen/width.js";
import { paintText } from "../../screen/paint-text.js";
import { asciiGlyphs } from "../../screen/glyphs.js";
import { loadGallery } from "./discover.js";
import {
  checkWidthsOf,
  labelOf,
  paintFixture,
  sizesAt,
  snapshotFilesOf,
  snapshotWidthsOf,
} from "./fixture.js";

const gallery = await loadGallery();
/** Every size a fixture is checked at, and whether that size also has a snapshot. */
const cases = gallery.flatMap((fixture) => {
  const snapshotWidths = new Set(snapshotWidthsOf(fixture));
  return sizesAt(fixture, checkWidthsOf(fixture)).map((terminal) => ({
    fixture,
    terminal,
    label: labelOf(fixture, terminal),
    snapshot: snapshotWidths.has(terminal.columns),
  }));
});

const snapshotDirectory = new URL("./__snapshots__/", import.meta.url);

describe("terminal design gallery", () => {
  it.each(cases)(
    "paints $label within the terminal",
    async ({ fixture, terminal, label, snapshot }) => {
      const lines = paintFixture(fixture, terminal, { colors: false });
      // Unbroken copy targets and lines copied from child tools may exceed
      // the terminal width. They must still appear intact in the wide report.
      const natural = paintText(fixture.doc, { width: "unbounded", colors: false }).join("\n");
      const verbatim = fixture.verbatim?.split("\n").map((line) => line.trim()) ?? [];
      for (const value of verbatim)
        expect(
          lines.map((line) => line.trim()),
          label,
        ).toContain(value);
      for (const line of lines) {
        const width = terminal.columns;
        if (displayWidth(line) > width) {
          // A stacked identifier may follow a row mark and indentation.
          const id = /^(?:[+~=.-]|[▲✔✖↶])?\s*(@[^\s/]+\/[^\s]+)$/u.exec(line.trim())?.[1];
          const diagnosticId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u.test(line.trim());
          if (id === undefined && !diagnosticId && !verbatim.includes(line.trim()))
            expect(line.trim(), label).toMatch(/^(?:axm |https?:\/\/)/u);
          expect(natural, label).toContain(id ?? line.trim());
        }
        expect(line, `${label} trailing whitespace: ${JSON.stringify(line)}`).not.toMatch(/\s$/u);
      }
      if (snapshot) {
        await expect(`${lines.join("\n")}\n`).toMatchFileSnapshot(`./__snapshots__/${label}.txt`);
      }
    },
  );

  it.effect("keeps a snapshot file only for a fixture size that is snapshot", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const expected = new Set(gallery.flatMap(snapshotFilesOf));
      const present = yield* fs.readDirectory(yield* path.fromFileUrl(snapshotDirectory));
      expect(present.filter((file) => !expected.has(file)).sort(), "orphaned snapshots").toEqual(
        [],
      );
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.each(gallery)("paints $name identically with color on and off", (fixture) => {
    for (const terminal of sizesAt(fixture, checkWidthsOf(fixture))) {
      const plain = paintFixture(fixture, terminal, { colors: false }).join("\n");
      const colored = paintFixture(fixture, terminal, { colors: true }).join("\n");
      expect(stripTerminalFormatting(colored)).toBe(plain);
    }
  });

  it.each(gallery)("paints $name with seven-bit glyphs only", (fixture) => {
    const lines = paintFixture(
      fixture,
      { columns: 80, rows: 24 },
      { colors: false, glyphs: asciiGlyphs },
    );
    for (const line of lines) {
      // Content may carry non-ASCII text (names, wide characters, em dashes);
      // the painter's own glyphs and separators must not.
      expect(line).not.toMatch(/[✔▲✖●↶◒◓◉◯◪❯·↑↓]/u);
    }
  });

  it("never wraps, truncates, or pads a settled document when unbounded", () => {
    for (const fixture of gallery) {
      const lines = paintText(fixture.doc, { width: "unbounded", colors: false });
      for (const line of lines) expect(line, fixture.name).not.toMatch(/\s$/u);
    }
  });
});
