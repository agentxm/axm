import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import { displayWidth, stripTerminalFormatting } from "../../screen/width.js";
import { paintText } from "../../screen/paint-text.js";
import { asciiGlyphs } from "../../screen/glyphs.js";
import { planDoc } from "../../operation-view.js";
import { mixedSyncPlan } from "./samples/sync-records.js";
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
  it.each([
    // Four stacked rows at 40 columns, a compact grid elsewhere, then a separate total.
    [40, 17],
    [80, 10],
    [120, 10],
  ] as const)("keeps the four-change preview within its budget at %i columns", (width, limit) => {
    const render = (verbosity: "normal" | "verbose") =>
      paintText(planDoc(mixedSyncPlan, { verbosity }), { width, colors: false }).join("\n").trim();
    const normal = render("normal");
    expect(normal.split("\n").length).toBeLessThanOrEqual(limit);
    expect(normal.match(/12 unchanged/gu)).toHaveLength(1);
    expect(normal.match(/--verbose/gu)).toHaveLength(1);
    expect(normal).not.toContain("agent_extensions/");
    for (const fact of [
      "in this project",
      "no changes made",
      "2 installs",
      "1 update",
      "1 removal",
      "2 files",
      "1.9.4 → 2.0.1",
      ...mixedSyncPlan.units.slice(0, 4).map((unit) => unit.label),
    ])
      expect(normal.replace(/\s+/gu, " ")).toContain(fact);
    const full = render("verbose");
    for (const unit of mixedSyncPlan.units) expect(full).toContain(unit.label);
    expect(full).toMatch(/agent_extensions\/\s*github/u);
  });
  it.each(cases)(
    "paints $label within the terminal",
    async ({ fixture, terminal, label, snapshot }) => {
      const lines = paintFixture(fixture, terminal, { colors: false });
      const plain = lines.join("\n");
      const colored = paintFixture(fixture, terminal, { colors: true }).join("\n");
      expect(stripTerminalFormatting(colored), label).toBe(plain);

      // Only overflow needs a comparison with the unbounded document.
      let natural: string | undefined;
      const verbatim = fixture.verbatim?.split("\n").map((line) => line.trim()) ?? [];
      for (const value of verbatim)
        expect(
          lines.map((line) => line.trim()),
          label,
        ).toContain(value);
      for (const line of lines) {
        const width = terminal.columns;
        if (displayWidth(line) > width) {
          // A stacked identifier may follow a row mark, indentation, and the
          // tree connector that hangs a member from its parent.
          const id = /^(?:[+~=.-]|[▲✔✖↶])?\s*(?:[├└]\s|[|`]-)?(@[^\s/]+\/[^\s]+)$/u.exec(
            line.trim(),
          )?.[1];
          const diagnosticId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u.test(line.trim());
          if (id === undefined && !diagnosticId && !verbatim.includes(line.trim()))
            expect(line.trim(), label).toMatch(/^(?:axm |https?:\/\/)/u);
          natural ??= paintText(fixture.doc, { width: "unbounded", colors: false }).join("\n");
          expect(natural, label).toContain(id ?? line.trim());
        }
        expect(line, `${label} trailing whitespace: ${JSON.stringify(line)}`).not.toMatch(/\s$/u);
      }
      if (snapshot) {
        await expect(`${plain}\n`).toMatchFileSnapshot(`./__snapshots__/${label}.txt`);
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
