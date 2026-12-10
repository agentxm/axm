import { expect, it } from "vitest";
import { confirmedCreationParents } from "../benchmarks/workspace-observation-directory-publication.js";
import type { FirstWorkContext } from "../benchmarks/workspace-observation-first-receipt.js";
import type { FirstWorkRow } from "../benchmarks/workspace-observation-first-work.js";

it("requires two matching spellings on either side of the physical parent inspection and child creation", () => {
  const parent = "<workspace>/root",
    child = parent + "/child";
  const context = {
    directoryCreation: "create",
    directoryEntry: child,
    directoryStage: "admit",
    port: 1,
    holder: true,
    transaction: 6,
    unit: "unit",
    closure: "closure",
    mutationIndex: 0,
    nativeStatus: "success",
  } satisfies FirstWorkContext;
  const event = (
    ordinal: number,
    input: string,
    operation: string,
    overrides: Partial<FirstWorkContext> = {},
  ) => ({
    ordinal,
    row: {
      kind: "metadata",
      input,
      sources: [input],
      operation,
      options: "options",
      result: input,
      count: 1,
      context: { ...context, ...overrides },
      ordinals: [ordinal],
    } satisfies FirstWorkRow,
  });
  const write = {
    operation: "mkdir",
    targets: [child],
    directoryCreation: "create",
    unit: "unit",
    closure: "closure",
    transaction: 6,
  };
  const writes = [write];
  const missing = event(1, child, "lstat", { nativeStatus: "ENOENT" });
  const first = event(2, parent, "promises.realpath");
  const inspect = event(3, parent, "lstat");
  const last = event(4, parent, "promises.realpath");
  const created = event(5, child, "lstat", { mutationIndex: 1, directoryStage: "created" });
  const events = [first, inspect, last, created];
  expect(confirmedCreationParents(events, writes).get(4)).toBe(first.row);
  expect(confirmedCreationParents([missing, ...events], writes).get(4)).toBe(first.row);
  for (const required of events)
    expect(
      confirmedCreationParents(
        events.filter((e) => e !== required),
        writes,
      ).size,
    ).toBe(0);
  for (const other of [
    { ...last, ordinal: 2 },
    { ...last, row: { ...last.row, result: "another route" } },
    event(4, parent, "promises.realpath", { port: 2 }),
    event(4, parent, "promises.realpath", { closure: "sibling" }),
    event(4, child, "promises.realpath"),
  ])
    expect(confirmedCreationParents([missing, first, inspect, other, created], writes).size).toBe(
      0,
    );
  expect(confirmedCreationParents([...events, last], writes).size).toBe(0);
  expect(confirmedCreationParents(events, [{ ...write, targets: [child + "/other"] }]).size).toBe(
    0,
  );
  expect(confirmedCreationParents(events, [{ ...write, directoryCreation: undefined }]).size).toBe(
    0,
  );
  expect(confirmedCreationParents(events, []).size).toBe(0);
});
