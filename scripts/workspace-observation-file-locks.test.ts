import { expect, it } from "vitest";
import {
  journaledFileRechecks,
  nominatedMutationRoutes,
} from "../benchmarks/workspace-observation-claim-grants.js";
import {
  fileLockRouteChecks,
  lockedReceiptLookups,
  journaledPublicationRoutes,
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

it.each(["file", "missing"] as const)(
  "joins one native route check to its %s preimage and the exact subsequent publication",
  (kind) => {
    const journal = { ...lock, snapshot: "copy", snapshotClaim: "claim", snapshotEntry: target };
    const approved = exercise(7, "promises.realpath", parent, {
      ...lease,
      ...journal,
      claimRelation: "ancestor",
      nativeStatus: "success",
    });
    const entry = {
      ...journal,
      entryKind: kind,
      capturedKind: kind,
      nativeStatus: kind === "file" ? "success" : "ENOENT",
    };
    const capture = exercise(8, "lstat", target, { ...entry, snapshotStage: "capture" });
    const verify = exercise(10, "lstat", target, {
      ...entry,
      snapshotStage: "verify",
      observedAncestor: true,
    });
    const copied = exercise(14, "promises.stat", target, {
      ...journal,
      snapshotStage: "copied",
      nativeStatus: "success",
      savedFileAt: 12,
      savedEntry: target,
      copiedEntry: target,
    });
    const check = exercise(16, approved.row.operation, parent, {
      ...lock,
      nativeStatus: "success",
    });
    const stage = {
      operation: "writeFile",
      targets: [target + ".tmp.x"],
      unit: lock.unit,
      closure: lock.closure,
    };
    const write = {
      operation: "rename",
      targets: [stage.targets[0] ?? "", target],
      fileWriteLock: lock.fileLock,
      unit: lock.unit,
      closure: lock.closure,
    };
    const events = kind === "file" ? [capture, verify, copied] : [capture, verify];
    const prove = (
      observed = events,
      writes: Parameters<typeof journaledPublicationRoutes>[1] = [stage, write],
      a = approved,
      b = check,
    ) => {
      const classify = journaledPublicationRoutes(observed, writes);
      return [classify(a.row, b.row, b.ordinal), classify(a.row, b.row, b.ordinal + 1)].filter(
        Boolean,
      ).length;
    };
    expect(prove()).toBe(1);
    expect(prove(events, [{ ...stage, targets: [target], fileWriteLock: lock.fileLock }])).toBe(1);
    expect(prove([verify, copied])).toBe(0);
    expect(prove([capture, copied])).toBe(0);
    if (kind === "file") {
      expect(prove([capture, verify])).toBe(0);
      for (const changed of [
        { savedEntry: parent },
        { copiedEntry: parent },
        { savedFileAt: 9 },
        { savedFileAt: 15 },
        { nativeStatus: "ENOENT" },
      ]) {
        expect(
          prove([
            capture,
            verify,
            exercise(14, copied.row.operation, target, { ...copied.row.context, ...changed }),
          ]),
        ).toBe(0);
      }
    }
    expect(prove(events, [])).toBe(0);
    for (const change of [
      { targets: [target, stage.targets[0] ?? ""] },
      { fileWriteLock: "other" },
      { closure: "other" },
    ])
      expect(prove(events, [stage, { ...write, ...change }])).toBe(0);
    expect(prove(events, [{ ...stage, targets: [target + ".neighbor"] }, write])).toBe(0);
    for (const change of [
      { port: 2 },
      { fileLock: "other" },
      { unit: "other" },
      { mutationIndex: 1 },
      { claimGrant: undefined },
      { claimGrant: { entry: target, read: 8, published: 9 } },
      { claimRelation: "entry" as const },
      { holder: false },
    ])
      expect(
        prove(
          events,
          [stage, write],
          exercise(7, approved.row.operation, parent, { ...approved.row.context, ...change }),
        ),
      ).toBe(0);
    for (const change of [
      { holder: false },
      { port: 2 },
      { closure: "other" },
      { nativeStatus: "EACCES" },
      { mutationIndex: 1 },
    ])
      expect(
        prove(
          events,
          [stage, write],
          approved,
          exercise(16, check.row.operation, parent, { ...check.row.context, ...change }),
        ),
      ).toBe(0);
    expect(
      prove(
        events,
        [stage, write],
        approved,
        exercise(9, check.row.operation, parent, check.row.context),
      ),
    ).toBe(0);
    const substituted = exercise(10, verify.row.operation, target, {
      ...verify.row.context,
      snapshot: "different",
    });
    expect(prove([capture, substituted, copied])).toBe(0);
  },
);

it.each(["capture", "recheck"] as const)(
  "joins a locked patch to its independently witnessed journal %s and publication",
  (stage) => {
    const initial = {
      ...lock,
      fileLock: "first",
      snapshot: "first",
      snapshotClaim: "initial-claim",
      snapshotEntry: target,
    };
    const live = { ...lock, mutationIndex: 2, nativeStatus: "success" };
    const journal = {
      ...live,
      snapshot: "now",
      snapshotClaim: "journal-claim",
      snapshotEntry: target,
    };
    const acquire = (
      ordinal: number,
      c: FirstWorkContext,
      claim: string,
      kind: "file" | "missing",
    ) =>
      exercise(ordinal, "lstat", target, {
        ...c,
        claimOperation: claim,
        claimStage: "admit",
        claimAcquired: true,
        transaction: 1,
        claimHold: { entry: target, read: ordinal - 1 },
        claimRelation: "entry",
        fileClaimTarget: target,
        entryKind: kind,
        nativeStatus: kind === "file" ? "success" : "ENOENT",
      });
    const missing = {
      ...initial,
      entryKind: "missing" as const,
      capturedKind: "missing" as const,
      nativeStatus: "ENOENT",
    };
    const sealed = [
      acquire(2, initial, "initial-claim", "missing"),
      exercise(3, "lstat", target, { ...missing, snapshotStage: "capture" }),
      exercise(4, "lstat", target, { ...missing, snapshotStage: "verify", observedAncestor: true }),
    ];
    const version = (at: number, c: FirstWorkContext) =>
      ["promises.stat", "promises.access"].map((op, i) =>
        exercise(at + i, op, target, {
          ...c,
          contentGuard: "before",
          versionProbe: "v" + at,
          versionSourcePort: 1,
          version: 1,
          byteReads: 1,
        }),
      );
    const before = version(13, live);
    const action = {
      ...journal,
      snapshotStage: stage,
      entryKind: "file" as const,
      capturedKind: stage === "capture" ? ("file" as const) : undefined,
    };
    const after = version(22, action);
    const finished = [
      exercise(25, "lstat", target, { ...action, snapshotStage: "verify", observedAncestor: true }),
      exercise(28, "promises.stat", target, {
        ...journal,
        snapshotStage: "copied",
        savedFileAt: 27,
        savedEntry: target,
        copiedEntry: target,
      }),
    ];
    const events = [
      ...(stage === "recheck" ? sealed : []),
      acquire(10, live, "file-claim", "file"),
      exercise(12, "lstat", target, { ...live, owner: "axm.native.file-lock" }),
      ...before,
      acquire(19, journal, "journal-claim", "file"),
      exercise(21, "lstat", target, action),
      ...after,
      ...(stage === "capture" ? finished : []),
    ];
    const publish = (fileWriteLock: string) => [
      { ...lock, operation: "writeFile", targets: [target + ".tmp.x"] },
      { ...lock, operation: "rename", targets: [target + ".tmp.x", target], fileWriteLock },
    ];
    const writes = [...publish("first"), ...publish(lock.fileLock)];
    const inspect = (
      rows = events,
      mutations: Parameters<typeof journaledPublicationRoutes>[1] = writes,
      reads: Parameters<typeof journaledPublicationRoutes>[3] = [],
    ) => {
      const classify = journaledPublicationRoutes(
        rows,
        mutations,
        lockedReceiptLookups(rows),
        reads,
      );
      return before.flatMap((item, i) => {
        const next = after[i];
        return next && classify(item.row, next.row, next.ordinal) ? [next.ordinal] : [];
      });
    };
    expect(inspect()).toEqual([22, 23]);
    for (const omitted of events)
      expect(inspect(events.filter((item) => item !== omitted))).toEqual([]);
    expect(inspect(events, [...publish("first"), ...publish("other lock")])).toEqual([]);
    for (const override of [
      { port: 2 },
      { snapshotEntry: target + "-neighbor" },
      { claimAcquired: false },
      { claimHold: { entry: target + "-neighbor", read: 18 } },
      { claimHold: { entry: target, read: 13 } },
      { transaction: 2 },
    ])
      expect(
        inspect(
          events.map((e) =>
            e.ordinal === 19 ? exercise(19, "lstat", target, { ...e.row.context, ...override }) : e,
          ),
        ),
      ).toEqual([]);
    expect(
      inspect(
        events.map((e) => (e.ordinal === 22 ? { ...e, row: { ...e.row, result: "replaced" } } : e)),
      ),
    ).toEqual([]);

    // The prior publication sealed the rollback copy. A distinct grant may now
    // retire the file only after its held reread at the actual quarantine rename.
    const retirement = "withdrawal";
    const duringRetirement = events.map((e) =>
      e.ordinal < 19
        ? e
        : exercise(e.ordinal, e.row.operation, target, { ...e.row.context, retirement }),
    );
    const temporary = "<workspace>/.axm-retired-A";
    const allocated = { operation: "mkdtemp", retirement, targets: [temporary] };
    const moved = { ...lock, operation: "rename", targets: [target, temporary + "/entry"] };
    const mutations = [...publish("first"), allocated, moved];
    const read = {
      ...lock,
      sequence: 3,
      retirement,
      target,
      operation: "readFile",
      outcome: "present",
      unexplained: false,
    };
    expect(inspect(duringRetirement, mutations, [read])).toEqual(
      stage === "recheck" ? [22, 23] : [],
    );
    if (stage === "capture") return;
    expect(inspect(duringRetirement, mutations)).toEqual([]);
    for (const changed of [
      { sequence: 2 },
      { retirement: "other" },
      { fileLock: "other" },
      { target: parent },
      { holder: false },
      { unit: "other" },
      { closure: "other" },
      { unexplained: true },
      { operation: "readdir" },
      { outcome: "missing" },
    ])
      expect(inspect(duringRetirement, mutations, [{ ...read, ...changed }])).toEqual([]);
    for (const end of [
      [moved],
      [allocated],
      [{ ...allocated, retirement: "other" }, moved],
      [allocated, { ...moved, targets: [parent, temporary + "/entry"] }],
      [allocated, { ...moved, targets: [target, temporary + "/neighbor"] }],
      [allocated, { ...moved, closure: "other" }],
      [allocated, { operation: "mkdir", targets: [parent] }, moved],
    ])
      expect(inspect(duringRetirement, [...publish("first"), ...end], [read])).toEqual([]);
  },
);
