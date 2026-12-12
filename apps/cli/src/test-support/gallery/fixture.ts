import type { Lines } from "../../screen/doc.js";
import { paintText, type PaintStyle } from "../../screen/paint-text.js";
import type { Glyphs } from "../../screen/glyphs.js";
import type { TerminalSize } from "@agentxm/test-support/key-steps";
/**
 * The widths every fixture is checked at: it fits, leaves no trailing
 * whitespace, and never cuts a copyable value at each of them, whether or not
 * it is snapshot there.
 */
export const galleryWidths: ReadonlyArray<number> = [40, 80, 120, 200];

/**
 * The widths a settled document is snapshot at unless it declares its own.
 * Most documents paint the same at 200 columns as at 120, so a fixture keeps a
 * 200-column snapshot only when its painting there differs and it says so.
 */
const documentSnapshotWidths: ReadonlyArray<number> = [40, 80, 120];

/**
 * The widths the stress frames are held at. They add the hundred columns a
 * working terminal actually has, which is where a ledger first has to choose
 * between the information it carries and the columns it lays out.
 */
export const stressWidths: ReadonlyArray<number> = [40, 80, 100, 120, 200];

export interface GalleryFixture {
  readonly name: string;
  readonly doc: Lines;
  /** Lines of source or tool output that must survive verbatim at every width. */
  readonly verbatim?: string;
  /** Widths this fixture is snapshot at; `documentSnapshotWidths` by default. */
  readonly snapshotWidths?: ReadonlyArray<number>;
  /** The glyph set the snapshot is painted with, when its mock draws its own. */
  readonly glyphs?: Glyphs;
}

/**
 * What a gallery module exports by default. The gallery discovers every
 * `*.gallery.ts` module under the CLI's sources, so a fixture lives beside the
 * view it exercises or in this directory, and needs no registration.
 */
export class GalleryModule {
  constructor(readonly fixtures: ReadonlyArray<GalleryFixture>) {}
}

export const galleryModule = (...fixtures: ReadonlyArray<GalleryFixture>): GalleryModule =>
  new GalleryModule(fixtures);

const uniqueSorted = (widths: ReadonlyArray<number>): ReadonlyArray<number> =>
  [...new Set(widths)].sort((left, right) => left - right);

/** The widths a fixture is snapshot at. */
export const snapshotWidthsOf = (fixture: GalleryFixture): ReadonlyArray<number> =>
  fixture.snapshotWidths ?? documentSnapshotWidths;

/** The widths a fixture's invariants are checked at: every gallery width and every snapshot width. */
export const checkWidthsOf = (fixture: GalleryFixture): ReadonlyArray<number> =>
  uniqueSorted([...galleryWidths, ...snapshotWidthsOf(fixture)]);

export const sizesAt = (
  _fixture: GalleryFixture,
  widths: ReadonlyArray<number>,
): ReadonlyArray<TerminalSize> => widths.map((columns) => ({ columns, rows: 24 }));

export const labelOf = (fixture: GalleryFixture, terminal: TerminalSize) =>
  `${fixture.name}.${String(terminal.columns)}`;

/** The snapshot files a fixture keeps, by name, in the gallery's `__snapshots__` directory. */
export const snapshotFilesOf = (fixture: GalleryFixture): ReadonlyArray<string> =>
  sizesAt(fixture, snapshotWidthsOf(fixture)).map(
    (terminal) => `${labelOf(fixture, terminal)}.txt`,
  );

export const paintFixture = (
  fixture: GalleryFixture,
  terminal: TerminalSize,
  style: Omit<PaintStyle, "width">,
): ReadonlyArray<string> => {
  return paintText(fixture.doc, {
    ...style,
    ...(fixture.glyphs === undefined ? {} : { glyphs: fixture.glyphs }),
    width: terminal.columns,
  });
};
