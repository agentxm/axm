import { expect, it } from "vitest";
import {
  journaledFileRechecks,
  nominatedMutationRoutes,
} from "../benchmarks/workspace-observation-claim-grants.js";
import {
  fileLockRouteChecks,
  lockedReceiptLookups,
} from "../benchmarks/workspace-observation-file-locks.js";
import type { FirstWorkContext } from "../benchmarks/workspace-observation-first-receipt.js";
import type { FirstWorkRow } from "../benchmarks/workspace-observation-first-work.js";

const parent = "<workspace>/.axm";
const target = parent + "/projection-containers.json";
const lock = {
  holder: true,
  fileLock: "lock-1",
  unit: "unit",
  closure: "closure",
  port: 1,
  mutationIndex: 0,
};
const lease = {
  ...lock,
  fileClaimTarget: target,
  claimStage: "admit" as const,
  claimOperation: "claim",
  claimAcquired: true,
  transaction: 1,
  claimGrant: { entry: target, read: 5, published: 6 },
};
const exercise = (
  ordinal: number,
  operation: string,
  source: string,
  context: FirstWorkContext,
) => {
  const row: FirstWorkRow = {
    kind: "metadata",
    operation,
    input: source,
    sources: [source],
    result: context.nativeStatus ?? "success",
    count: 1,
    options: "",
    ordinals: [ordinal],
    context,
  };
  return { ordinal, row };
};
const pick = exercise(1, "lstat", target, {
  ...lock,
  selectedFile: target,
  nativeStatus: "ENOENT",
});
const parentPick = exercise(2, "promises.realpath", parent, {
  ...lock,
  selectedFile: target,
  nativeStatus: "success",
});
const admit = exercise(7, "lstat", target, {
  ...lease,
  claimRelation: "entry",
  nativeStatus: "ENOENT",
});
const parentAdmit = exercise(8, "promises.realpath", parent, {
  ...lease,
  claimRelation: "ancestor",
  nativeStatus: "success",
});
const scan = exercise(9, "lstat", target, {
  ...lock,
  owner: "axm.native.file-lock",
  nativeStatus: "ENOENT",
});
const locate = exercise(10, "promises.realpath", parent, {
  ...lock,
  owner: "axm.native.file-lock",
  nativeStatus: "success",
});
const outcome = (events: readonly ReturnType<typeof exercise>[]) => {
  const observed = lockedReceiptLookups(events);
  return [
    [...observed.keys()],
    [...fileLockRouteChecks(events, observed, [], []).keys()].sort((a, b) => a - b),
  ];
};

it("counts one physical nomination, grant and fresh missing-leaf check in the receipt lock", () => {
  const events = [pick, parentPick, admit, parentAdmit, scan, locate];
  expect(outcome(events)).toEqual([
    [9, 10],
    [1, 2, 7, 8],
  ]);
  expect(outcome([...events, { ...scan, ordinal: 11 }, { ...locate, ordinal: 12 }])).toEqual(
    outcome(events),
  );
  expect(
    outcome([pick, parentPick, admit, parentAdmit, scan, { ...locate, ordinal: 11 }])[0],
  ).toEqual([9]);
  const checkedFile = exercise(9, "lstat", target, {
    ...scan.row.context,
    nativeStatus: "success",
  });
  expect(outcome([pick, parentPick, admit, parentAdmit, checkedFile, locate])[0]).toEqual([9]);
  for (const bad of [
    { claimGrant: undefined },
    { claimGrant: { entry: target, read: 7, published: 6 } },
    { claimGrant: { entry: target + "-other", read: 5, published: 6 } },
    { fileLock: "other" },
    { port: 2 },
    { holder: false },
    { transaction: undefined },
    { claimStage: "select" as const },
  ]) {
    const rejected = [admit, parentAdmit].map((e) =>
      exercise(e.ordinal, e.row.operation, e.row.sources[0] ?? "", { ...e.row.context, ...bad }),
    );
    expect(outcome([pick, parentPick, ...rejected, scan, locate])).toEqual([[], []]);
  }
});

it("accepts one nominated file route for an actual atomic rename to that target under its grant", () => {
  const entries = [pick, parentPick, admit, parentAdmit];
  const write = {
    operation: "rename",
    targets: [target + ".tmp", target],
    fileWriteLock: lock.fileLock,
    unit: lock.unit,
    closure: lock.closure,
  };
  expect(fileLockRouteChecks(entries, new Map(), [], [write]).size).toBe(4);
  for (const invalid of [
    { ...write, targets: [target, target + ".tmp"] },
    { ...write, closure: "other" },
    { ...write, fileWriteLock: "other" },
    { ...write, operation: "unlink" },
  ])
    expect(fileLockRouteChecks(entries, new Map(), [], [invalid]).size).toBe(0);
});

it("only uses a present, independently explained payload of the exact held file", () => {
  const events = [pick, parentPick, admit, parentAdmit];
  const read = {
    fileLock: lock.fileLock,
    holder: true,
    unexplained: false,
    operation: "readFile",
    outcome: "present",
    unit: lock.unit,
    closure: lock.closure,
    target,
    sequence: 0,
  };
  const matches = (candidate: typeof read) =>
    fileLockRouteChecks(events, new Map(), [candidate], []).size;
  expect(matches(read)).toBe(4);
  for (const changed of [
    { fileLock: "another" },
    { target: parent },
    { outcome: "missing" },
    { holder: false },
    { unexplained: true },
    { operation: "readdir" },
    { unit: "other" },
  ])
    expect(matches({ ...read, ...changed })).toBe(0);
});

it("requires an earlier physical rollback copy and precisely one fresh held file check per committed publication", () => {
  const root = {
    ...lock,
    nativeStatus: "success" as const,
    entryKind: "file" as const,
    snapshotEntry: target,
  };
  const backup = exercise(1, "lstat", target, {
    ...root,
    snapshot: "initial",
    snapshotClaim: "initial-grant",
    snapshotStage: "capture",
    capturedKind: "file",
    savedEntry: target,
    savedFileAt: 4,
  });
  const renewed = exercise(8, "lstat", target, {
    ...root,
    snapshot: "new",
    snapshotClaim: "renewed",
    claimOperation: "renewed",
    claimRelation: "entry",
    claimStage: "admit",
    transaction: 1,
    claimAcquired: true,
    claimHold: { entry: target, read: 7 },
  });
  const inspected = exercise(9, "lstat", target, {
    ...root,
    snapshot: "new",
    snapshotClaim: "renewed",
    snapshotStage: "recheck",
  });
  const published = {
    operation: "rename",
    targets: [target + ".tmp.n", target],
    unit: root.unit,
    closure: root.closure,
  };
  const proof = (events: readonly ReturnType<typeof exercise>[], write = published) =>
    [...journaledFileRechecks(events, [write]).values()].map((row) => row.ordinals);
  expect(
    proof([backup, renewed, inspected, exercise(10, "lstat", target, inspected.row.context)]),
  ).toEqual([[9]]);
  expect(proof([renewed, inspected])).toEqual([]);
  expect(proof([backup, inspected])).toEqual([]);
  expect(proof([backup, renewed, inspected], { ...published, closure: "neighbor" })).toEqual([]);
  expect(
    proof([backup, renewed, inspected], { ...published, targets: [target, target + ".tmp.n"] }),
  ).toEqual([]);
  for (const changed of [
    { savedEntry: target + "-neighbor" },
    { savedFileAt: 8 },
    { snapshot: "new" },
    { port: 3 },
  ]) {
    expect(
      proof([
        exercise(1, "lstat", target, { ...backup.row.context, ...changed }),
        renewed,
        inspected,
      ]),
    ).toEqual([]);
  }
  for (const changed of [
    { claimHold: undefined },
    { claimAcquired: false },
    { holder: false },
    { port: 3 },
  ]) {
    expect(
      proof([
        backup,
        exercise(8, "lstat", target, { ...renewed.row.context, ...changed }),
        inspected,
      ]),
    ).toEqual([]);
  }
});

it("nominates one copy of each native lease operand before a witnessed directory-entry mutation", () => {
  const scope = {
    ...lock,
    transaction: 1,
    claimOperation: "claim",
    claimSubject: "entry",
    claimAcquired: true,
    snapshot: "journal",
    snapshotEntry: target,
    claimRelation: "ancestor" as const,
  };
  const select = exercise(4, "promises.realpath", parent, { ...scope, claimStage: "select" });
  const confirm = exercise(7, "promises.realpath", parent, {
    ...scope,
    claimStage: "admit",
    claimGrant: { entry: target, read: 5, published: 6 },
  });
  const mutation = {
    operation: "mkdir",
    targets: [target],
    changedDirectories: [parent],
    unit: scope.unit,
    closure: scope.closure,
  };
  const events = [select, confirm];
  expect([...nominatedMutationRoutes(events, [mutation])]).toEqual([4]);
  expect([
    ...nominatedMutationRoutes(
      [select, exercise(4.5, "promises.realpath", parent, select.row.context), confirm],
      [mutation],
    ),
  ]).toEqual([4]);
  const priorSameTarget = exercise(1, "promises.realpath", parent, {
    ...scope,
    claimOperation: undefined,
    snapshot: undefined,
  });
  expect([...nominatedMutationRoutes([priorSameTarget, ...events], [mutation])]).toEqual([]);
  const priorOtherTarget = exercise(1, "promises.realpath", parent, {
    ...priorSameTarget.row.context,
    snapshotEntry: target + "-neighbor",
  });
  expect([...nominatedMutationRoutes([priorOtherTarget, ...events], [mutation])]).toEqual([4]);
  const next = [
    exercise(8, "promises.realpath", parent, { ...select.row.context, claimOperation: "another" }),
    exercise(11, "promises.realpath", parent, {
      ...confirm.row.context,
      claimOperation: "another",
      claimGrant: { entry: target, read: 9, published: 10 },
    }),
  ];
  expect([...nominatedMutationRoutes([...events, ...next], [mutation])]).toEqual([]);
  for (const change of [
    { targets: [target + "-neighbor"] },
    { changedDirectories: [] },
    { operation: "access" },
    { unit: "neighbor" },
  ])
    expect([...nominatedMutationRoutes(events, [{ ...mutation, ...change }])]).toEqual([]);
  for (const context of [
    { claimGrant: undefined },
    { claimGrant: { entry: target + "-else", read: 5, published: 6 } },
    { claimGrant: { entry: target, read: 3, published: 6 } },
    { holder: false },
    { snapshot: "neighbor" },
    { mutationIndex: 1 },
  ])
    expect([
      ...nominatedMutationRoutes(
        [select, exercise(7, "promises.realpath", parent, { ...confirm.row.context, ...context })],
        [mutation],
      ),
    ]).toEqual([]);
});
