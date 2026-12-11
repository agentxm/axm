import {
  documentReceiptSelections,
  documentPublicationReadbacks,
  receiptVersionsAcrossDocumentPublication,
} from "../benchmarks/workspace-observation-insertion-writes.js";
import { acquiredCopySelections } from "../benchmarks/workspace-observation-acquired-copy.js";
import { observeLockDirectoryGrants } from "../benchmarks/workspace-observation-lock-directories.js";
import {
  reviewedFileSelections,
  matchedDerivedInput,
  publishedPackageVerification,
  type NativePayloadWitness,
} from "../benchmarks/workspace-observation-derived-inputs.js";
import { observeDirectoryPublications } from "../benchmarks/workspace-observation-directory-publication.js";
import { retirementRouteChecks } from "../benchmarks/workspace-observation-retirements.js";
import {
  claimedDocumentCopies,
  materializationDocumentChecks,
} from "../benchmarks/workspace-observation-document-use.js";
import { observeNativeClaimGrants } from "../benchmarks/workspace-observation-claim-grants.js";
import type { FirstWorkContext } from "../benchmarks/workspace-observation-first-receipt.js";
import {
  nativeSkillWorkEvidence,
  publishedLinkAdmissions,
} from "../benchmarks/workspace-observation-skill-verification.js";
import { createHash, randomUUID } from "node:crypto";
import {
  mkdtempSync,
  mkdirSync,
  lstatSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import * as Schema from "effect/Schema";
import { expect, it } from "vitest";
import {
  assessFirstWork,
  firstWorkRepeatPolicy,
  reconcileFirstWork,
  makeFirstWorkRecorder,
  metadataAnswer,
  type FirstWorkRow,
} from "../benchmarks/workspace-observation-first-work.js";

it("ties the scratch file size to the file actually opened and published by its admitted copy", () => {
  const tree = "<selected-tree>/root";
  const file = tree + "/" + createHash("sha256").update("payload").digest("hex").slice(0, 24);
  const installed = "<workspace>/store/fixture",
    stage = installed + ".axm-staging";
  const owner = { unit: "unit", closure: "closure" };
  const measured: FirstWorkRow = {
    kind: "metadata",
    operation: "lstat",
    input: file,
    sources: [file],
    options: "opts",
    result: "status",
    count: 1,
    context: {
      registryStage: "before-acquisition",
      readExecution: "execution",
      holder: false,
      port: 1,
      nativeStatus: "success",
    },
  };
  const copy: FirstWorkRow = {
    ...measured,
    context: {
      ...measured.context,
      ...owner,
      holder: true,
      mutationIndex: 1,
      treeOperand: "inode",
    },
  };
  const listing: NativePayloadWitness = {
    operation: "readdir",
    target: tree,
    outcome: "present",
    unexplained: false,
    holder: false,
  };
  const copyRoot = {
    ...listing,
    ...owner,
    holder: true,
    treeRoot: true,
    treeOperand: "inode",
    sequence: 1,
  };
  const open = { ...copyRoot, treeRoot: false, target: file, operation: "open" };
  const reads = [listing, copyRoot, open];
  const writes = [
    { ...owner, operation: "mkdir", targets: [stage] },
    { ...owner, operation: "chmod", targets: [stage + "/payload"] },
    { ...owner, operation: "rename", targets: [stage, installed] },
  ];
  const accepted = acquiredCopySelections(reads, writes);
  expect(accepted(measured, copy)).toBe(true);
  expect(accepted(measured, copy)).toBe(false);
  for (const missing of [listing, copyRoot, open])
    expect(
      acquiredCopySelections(
        reads.filter((r) => r !== missing),
        writes,
      )(measured, copy),
    ).toBe(false);
  for (const missing of writes)
    expect(
      acquiredCopySelections(
        reads,
        writes.filter((r) => r !== missing),
      )(measured, copy),
    ).toBe(false);
  expect(
    acquiredCopySelections(
      reads,
      [writes[0], { ...owner, operation: "chmod", targets: [stage + "/other"] }, writes[2]].filter(
        (x) => x !== undefined,
      ),
    )(measured, copy),
  ).toBe(false);
  expect(
    acquiredCopySelections(reads, writes)(measured, {
      ...copy,
      context: { ...copy.context, port: 2 },
    }),
  ).toBe(false);
});

it("requires the completed package rename and the native link that actually points into it", () => {
  const target = "<workspace>/.agents/skills/fixture";
  const directory = "<workspace>/store/fixture";
  const marker = "<workspace>/.agents/skills/axm.json";
  const work = makeFirstWorkRecorder(() => undefined);
  const before: FirstWorkContext = {
    holder: true,
    port: 1,
    unit: "prior",
    closure: "prior",
    mutationIndex: 0,
    nativeStatus: "ENOENT",
  };
  const published: FirstWorkContext = {
    ...before,
    unit: "current",
    closure: "current",
    mutationIndex: 1,
    skillPlacementTarget: target,
  };
  work.metadata("access", marker, "", "missing", before);
  work.metadata("access", marker, "", "missing", published);
  work.metadata("access", marker, "", "missing", published);
  work.metadata("readlink", target, "", directory + "/src", {
    ...published,
    nativeStatus: "success",
    nativeLinkReferent: directory + "/src",
  });
  const events = work.rows().flatMap((row) => row.ordinals.map((ordinal) => ({ row, ordinal })));
  const [prior, first, extra] = events.filter((e) => e.row.input === marker);
  if (!prior || !first || !extra) throw new Error("Missing native observations");
  const rename = {
    operation: "rename",
    targets: [directory + ".axm-staging", directory],
    unit: "current",
    closure: "current",
  };
  const accepted = publishedLinkAdmissions(events, [rename]);
  expect(accepted(prior.row, first.row, first.ordinal)).toBe(true);
  expect(accepted(first.row, extra.row, extra.ordinal)).toBe(false);
  for (const writes of [
    [],
    [{ ...rename, closure: "other" }],
    [{ ...rename, targets: [directory, directory + ".axm-staging"] }],
  ]) {
    expect(publishedLinkAdmissions(events, writes)(prior.row, first.row, first.ordinal)).toBe(
      false,
    );
  }
  expect(
    publishedLinkAdmissions(
      events.filter((e) => e.row.input !== target),
      [rename],
    )(prior.row, first.row, first.ordinal),
  ).toBe(false);
});

it("rejects duplicate primary work across owner names while distinguishing grammar, selected bytes, native answer and retry", () => {
  let at: FirstWorkContext = {
    scope: 1,
    active: true,
    observations: true,
    holder: false,
    owner: "first",
  };
  const work = makeFirstWorkRecorder(() => at);
  const file = "<workspace>/fixture.json";
  const bytes = new TextEncoder().encode('{"__proto__":{},"secret":"local-fixture"}');
  const text = new TextDecoder().decode(bytes);
  const hash = () => {
    const digest = createHash("sha256");
    work.hashInput(digest, bytes, undefined);
    work.digest(digest, digest.update(bytes).digest("hex"), "hex");
  };
  const observe = () => {
    work.parser("JSON.parse", text, "plain", "success");
    work.metadata(
      "lstat",
      file,
      "bigint",
      metadataAnswer({ ino: 1n, size: bytes.length }, undefined),
      at,
    );
    hash();
    work.provider("fetch", "GET", "https://fixture.example/?token=private", "200", at);
    work.provider("git", "ls-remote", "host transport selection A", "0", at);
  };
  work.material(file, bytes);
  observe();
  at = { ...at, owner: "second" };
  observe();
  work.parser("jsonc-parser.parse", text, "plain", "success");
  work.parser("JSON.parse", text, "reviver", "success");
  work.metadata(
    "lstat",
    file,
    "bigint",
    metadataAnswer({ ino: 2n, size: bytes.length }, undefined),
    at,
  );
  work.metadata(
    "stat",
    file,
    "bigint",
    metadataAnswer({ ino: 1n, size: bytes.length }, undefined),
    at,
  );
  work.provider("fetch", "GET", "another credential or URL", "200", at);
  work.provider("git", "ls-remote", "host transport selection B", "0", at);
  for (let retry = 0; retry < 2; retry++) work.provider("fetch", "GET", "offline", "failure", at);
  at = { ...at, scope: 2 };
  observe();
  work.material(file, '{"secret":"changed"}');
  work.parser("JSON.parse", '{"secret":"changed"}', "plain", "success");
  const rows = work.rows();
  const result = assessFirstWork(rows);
  expect(result.repeats.map((r) => [r.kind, r.count])).toEqual([
    ["parse", 2],
    ["metadata", 2],
    ["hash", 2],
    ["fetch", 2],
    ["git", 2],
    ["fetch", 2],
  ]);
  expect(result.repeats.find((r) => r.kind === "hash")?.sources).toEqual([file]);
  expect(JSON.stringify(rows)).not.toMatch(
    /local-fixture|token=private|selection A|__proto__|another credential/u,
  );
});

it.each([
  ["metadata", "access", true],
  ["metadata", "existsSync", true],
  ["metadata", "lstat", true],
  ["metadata", "promises.stat", true],
  ["metadata", "promises.readlink", true],
  ["metadata", "realpathSync", true],
  ["metadata", "promises.readdir", false],
  ["metadata", "readFileSync", false],
  ["metadata", "unknown", false],
  ["hash", "stat", false],
  ["hash", "sha256", false],
  ["parse", "JSON.parse", false],
  ["fetch", "GET", false],
  ["git", "ls-remote", false],
] as const)(
  "retains scoped and cross-scope %s %s repeats and defers only primitive metadata (%s)",
  (kind, operation, deferred) => {
    const input = "<workspace>/fixture";
    const row: FirstWorkRow = {
      kind,
      operation,
      input,
      sources: [input],
      options: "",
      result: "same",
      context: { holder: false, active: true, scope: 1, observations: true },
      count: 2,
      ordinals: [1, 2],
    };
    const rows = [row, { ...row, context: { ...row.context, scope: 2 }, count: 1, ordinals: [3] }];
    const scoped = assessFirstWork(rows);
    const all = reconcileFirstWork(rows, []);
    expect(all.counted).toBe(3);
    expect(all.unresolved).toMatchObject([
      { kind, operation, count: 1, example: { previous: 2, current: 3 } },
    ]);
    expect(scoped.repeats).toMatchObject([{ kind, operation, count: 2 }]);
    expect(firstWorkRepeatPolicy(scoped, all)).toEqual({
      deferredMetadataCount: deferred ? 1 : 0,
      deferredScopedMetadataGroups: deferred ? 1 : 0,
      blockingCount: deferred ? 0 : 1,
      blockingScopedGroups: deferred ? 0 : 1,
    });
  },
);

it("a live reader needs a matching physical cause even after its tracing owner or scope changes", () => {
  let at: FirstWorkContext = { holder: false, mutationIndex: 0, owner: "initial" };
  const work = makeFirstWorkRecorder(() => at);
  const path = "<workspace>/managed";
  const access = () => work.metadata("access", path, "", "present", at);
  access();
  at = { ...at, owner: "new-scope-name", scope: 10 };
  access();
  at = { ...at, mutationIndex: 1 };
  access();
  at = { ...at, mutationIndex: 2 };
  access();
  at = { ...at, active: true, observations: true, holder: true, boundary: "verification" };
  access();
  const result = reconcileFirstWork(work.rows(), [
    { operation: "rename", targets: ["<workspace>/unrelated"] },
    { operation: "rename", targets: [path] },
  ]);
  expect(result.counted).toBe(5);
  expect(result.unresolvedCount).toBe(3);
  expect(result.causes).toEqual({
    "first-native-input": 1,
    "completed-native-mutation-at-input": 1,
  });
});

it.each(["workspace reader", "rollback journal"] as const)(
  "binds a %s file-version check to the admitted bytes, the unit's own read and its durable write",
  (authority) => {
    const input = "<workspace>/settings";
    const work = makeFirstWorkRecorder(() => undefined);
    const captured: FirstWorkContext = {
      scope: 2,
      holder: true,
      nativeStatus: "success",
      version: 0,
    };
    const caller: FirstWorkContext = {
      ...captured,
      ...(authority === "workspace reader"
        ? { scope: 3, boundPort: true, port: 7 }
        : {
            scope: undefined,
            port: 1,
            snapshotStage: "capture" as const,
            documentUse: "rollback" as const,
            snapshotClaim: "lease",
            documentClaim: "lease",
            snapshotEntry: input,
            savedEntry: input,
            savedFileAt: 9,
          }),
      unit: "write",
      closure: "grant",
      versionSourcePort: 1,
      mutationIndex: 0,
    };
    const probe = (context: FirstWorkContext) => {
      work.metadata("promises.stat", input, "bigint", "version", context);
      work.metadata("promises.access", input, "4", "readable", context);
    };
    probe(captured);
    work.material(input, "settings", 10);
    probe({ ...caller, contentGuard: "before" });
    work.material(input, "settings", 12);
    probe({ ...caller, contentGuard: "after" });
    const admitted: NativePayloadWitness = {
      target: input,
      operation: "readFile",
      holder: true,
      unexplained: false,
      outcome: "present",
      admission: "gate",
      ordinal: 10,
      scope: { id: 2 },
    };
    const acquired: NativePayloadWitness = {
      target: input,
      operation: "readFile",
      holder: true,
      unexplained: false,
      outcome: "present",
      unit: "write",
      closure: "grant",
      ordinal: 12,
      ...(caller.scope === undefined ? {} : { scope: { id: caller.scope } }),
      mutation: 0,
      sequence: 0,
    };
    const cause = (
      before: NativePayloadWitness,
      after: NativePayloadWitness,
      closure: string,
      rows: readonly FirstWorkRow[] = work.rows(),
    ) =>
      reconcileFirstWork(
        rows,
        [{ operation: "rename", targets: ["staged", "output"], unit: "write", closure }],
        [before, after],
      ).causes["selected-file-version-before-a-settling-unit-read-its-own-current-bytes"] ?? 0;
    expect(cause(admitted, acquired, "grant")).toBe(2);
    expect(cause({ ...admitted, admission: undefined }, acquired, "grant")).toBe(0);
    expect(cause(admitted, { ...acquired, ordinal: 11 }, "grant")).toBe(0);
    expect(cause(admitted, { ...acquired, target: "other" }, "grant")).toBe(0);
    expect(cause(admitted, { ...acquired, unexplained: true }, "grant")).toBe(0);
    expect(cause(admitted, acquired, "sibling")).toBe(0);
    if (authority === "rollback journal") {
      for (const changed of [
        { savedEntry: "neighbor" },
        { savedFileAt: 1 },
        { snapshotClaim: "different lease" },
        { port: 2 },
      ]) {
        const rows = work
          .rows()
          .map((row) =>
            row.context.snapshotStage ? { ...row, context: { ...row.context, ...changed } } : row,
          );
        expect(cause(admitted, acquired, "grant", rows)).toBe(0);
      }
    }
  },
);

it("sync confirmation must reread the prepared native input in a distinct capture of the same invocation", () => {
  const evidence = (change: Partial<FirstWorkContext>) => {
    let at: FirstWorkContext = {
      active: true,
      observations: true,
      scope: 1,
      holder: false,
      syncPreparation: "first",
    };
    const work = makeFirstWorkRecorder(() => at);
    work.metadata("lstat", "<workspace>/selected", "", "present", at);
    at = { ...at, scope: 2, syncConfirmation: "selected-candidate", ...change };
    work.metadata("lstat", "<workspace>/selected", "", "present", at);
    return reconcileFirstWork(work.rows(), []).causes[
      "confirm-sync-preflight-on-independent-inputs"
    ];
  };
  expect(evidence({})).toBe(1);
  for (const invalid of [
    { scope: 1 },
    { active: false },
    { syncPreparation: "other" },
    { syncConfirmation: undefined },
    { holder: true },
  ])
    expect(evidence(invalid)).toBeUndefined();
});

it("only a completed coordination-table read between corresponding live claims authorizes re-admission", () => {
  const evidence = (increment: number, closure: string, active = false) => {
    let at: FirstWorkContext = {
      holder: true,
      claimStage: "select",
      claimOperation: "held",
      nativeClaims: 0,
      closure: "chosen",
      active,
      observations: active,
      scope: 1,
    };
    const work = makeFirstWorkRecorder(() => at);
    work.metadata("lstat", "<workspace>/selected", "", "present", at);
    at = { ...at, claimStage: "admit", nativeClaims: increment, closure };
    work.metadata("lstat", "<workspace>/selected", "", "present", at);
    return { ...reconcileFirstWork(work.rows(), []), scope: assessFirstWork(work.rows()) };
  };
  expect(evidence(1, "chosen").causes["native-claim-table-read-before-live-readmission"]).toBe(1);
  const sameSegment = evidence(1, "chosen", true);
  expect(sameSegment.causes["native-claim-table-read-before-live-readmission"]).toBe(1);
  expect(sameSegment.scope.nativeClaimFences).toBe(1);
  expect(sameSegment.scope.repeats).toEqual([]);
  expect(evidence(0, "chosen", true).scope.repeats).toHaveLength(1);
  expect(evidence(0, "chosen").unresolvedCount).toBe(1);
  expect(evidence(2, "chosen").unresolvedCount).toBe(1);
  expect(evidence(1, "other").unresolvedCount).toBe(1);
});

it("a document version pair tracks distinct live owner obligations through native acquisition, comparison and verification", () => {
  const settings = "<workspace>/axm.json",
    lock = "<workspace>/axm.lock";
  const simulate = (extra: Partial<FirstWorkContext> = {}, change = false, paired = true) => {
    const base: FirstWorkContext = {
      holder: true,
      unit: "one",
      closure: "one",
      contentGuard: "before",
      version: 0,
      nativeStatus: "success",
    };
    const work = makeFirstWorkRecorder(() => base);
    work.material(settings, "settings");
    work.material(lock, "lock");
    const read = (file: string, id: string, context: Partial<FirstWorkContext>) => {
      for (const op of paired ? ["stat", "access"] : ["stat"]) {
        work.metadata("promises." + op, file, "", "same", {
          ...base,
          ...context,
          versionProbe: id,
        });
      }
    };
    read(settings, "one", { documentUse: "prepare", skillReader: "restore" });
    read(lock, "two", { documentUse: "prepare", skillReader: "restore" });
    const target = { publishedSkill: "restore", ...extra };
    read(settings, "three", {
      scope: 1,
      documentUse: "membership",
      skillReader: "restore",
      ...target,
    });
    read(lock, "four", { documentUse: "compare", acceptedWriter: "writer", ...target });
    read(settings, "five", {
      scope: 2,
      documentUse: "verify",
      acceptedComparison: "writer",
      ...target,
    });
    read(lock, "six", { scope: 2, documentUse: "verify", acceptedComparison: "writer", ...target });
    if (change) {
      read(settings, "duplicate", {
        scope: 2,
        documentUse: "verify",
        acceptedComparison: "writer",
        ...target,
      });
    }
    read(lock, "seven", {
      documentUse: "rollback",
      documentClaim: "own",
      unit: "new",
      closure: "new",
    });
    return reconcileFirstWork(work.rows(), []);
  };
  const good = simulate();
  expect(good.causes["accepted-material-read-before-current-membership-or-lock-comparison"]).toBe(
    4,
  );
  expect(
    good.causes["confirmed-current-document-after-materialization-and-accepted-row-comparison"],
  ).toBe(4);
  expect(good.causes["new-rollback-owner-confirmed-its-own-document"]).toBe(2);
  expect(simulate({}, true).unresolvedCount).toBe(2);
  for (const invalid of [
    simulate({ publishedSkill: undefined }),
    simulate({ nativeStatus: "EACCES" }),
    simulate({ unit: "other" }),
    simulate({}, false, false),
  ]) {
    expect(
      invalid.causes["accepted-material-read-before-current-membership-or-lock-comparison"],
    ).toBeUndefined();
  }
  expect(
    simulate({ acceptedComparison: "unobserved" }).causes[
      "confirmed-current-document-after-materialization-and-accepted-row-comparison"
    ],
  ).toBeUndefined();
});

it("live directory creation checks require the exact successful native mkdir and its own before/after interval", () => {
  const parent = "<workspace>/native",
    target = parent + "/one",
    child = target + "/two";
  const start: FirstWorkContext = {
    holder: true,
    unit: "u",
    closure: "c",
    mutationIndex: 0,
    directoryEntry: target,
    directoryStage: "admit",
    directoryCreation: "one",
  };
  const post: FirstWorkContext = { ...start, mutationIndex: 1, directoryStage: "created" };
  const next: FirstWorkContext = {
    ...start,
    mutationIndex: 1,
    directoryEntry: child,
    directoryCreation: "two",
  };
  const writes = [target, child].map((t, i) => ({
    operation: "mkdir",
    targets: [t],
    unit: "u",
    closure: "c",
    directoryCreation: i === 0 ? "one" : "two",
  }));
  const evidence = (contexts: readonly FirstWorkContext[], events = writes) => {
    const work = makeFirstWorkRecorder(() => start);
    for (const c of contexts) work.metadata("promises.stat", parent, "", "unchanged", c);
    return reconcileFirstWork(work.rows(), events);
  };
  expect(
    evidence([start, post, next]).causes[
      "checked-the-native-route-for-a-confirmed-directory-creation"
    ],
  ).toBe(2);
  expect(evidence([start, post, next, next]).unresolvedCount).toBe(1);
  for (const invalid of [
    evidence([start, { ...post, directoryCreation: "unknown" }]),
    evidence([start, { ...post, mutationIndex: 0 }]),
    evidence([start, { ...post, directoryEntry: parent }]),
    evidence(
      [start, post],
      writes.map((w) => ({ ...w, operation: "rename" })),
    ),
    evidence(
      [start, post],
      writes.map((w) => ({ ...w, unit: "different" })),
    ),
    evidence(
      [start, post],
      writes.map((w) => ({ ...w, targets: ["<workspace>/elsewhere"] })),
    ),
  ])
    expect(invalid.unresolvedCount).toBe(1);
});

it("a file-lock nomination checks the same native claim once after acquisition", () => {
  const file = "<workspace>/config";
  const before: FirstWorkContext = {
    holder: true,
    unit: "u",
    closure: "c",
    fileLock: "permit",
    selectedFile: file,
  };
  const after: FirstWorkContext = {
    holder: true,
    unit: "u",
    closure: "c",
    fileLock: "permit",
    fileClaimTarget: file,
    claimStage: "admit",
    claimRelation: "entry",
    claimOperation: "native",
    claimAcquired: true,
  };
  const measure = (confirm: FirstWorkContext, again = false) => {
    const recorder = makeFirstWorkRecorder(() => before);
    for (const state of again ? [before, confirm, confirm] : [before, confirm])
      recorder.metadata("promises.realpath", file, "", "same", state);
    return reconcileFirstWork(recorder.rows(), []);
  };
  const cause = "revalidated-the-nominated-file-after-acquiring-its-exact-native-claim";
  expect(measure(after, true).causes[cause]).toBe(1);
  expect(measure(after, true).unresolvedCount).toBe(1);
  for (const change of [
    { ...after, fileLock: "other" },
    { ...after, fileClaimTarget: file + "2" },
    { ...after, claimAcquired: false },
    { ...after, closure: "other" },
    { ...after, claimRelation: undefined },
  ])
    expect(measure(change).causes[cause]).toBeUndefined();
});

it("each selected Skill link confirms its physical source once before its actual native publication", () => {
  const source = "<workspace>/skills/review/src";
  const targets = [
    "<workspace>/.agents/skills/review",
    "<workspace>/.claude/skills/review",
  ] as const;
  const context = (destination: string, stage: "inspect" | "publish"): FirstWorkContext => ({
    holder: true,
    port: 1,
    unit: "u",
    closure: "c",
    mutationIndex: 0,
    skillSourceCheck: { invocation: "skill", destination, stage },
  });
  const writes = targets.map((destination) => ({
    operation: "symlink",
    targets: [destination],
    unit: "u",
    closure: "c",
    skillPlacement: { invocation: "skill", source },
  }));
  const record = (states: readonly FirstWorkContext[], events = writes, operand = source) => {
    const work = makeFirstWorkRecorder(() => undefined);
    for (const state of states) work.metadata("promises.realpath", operand, "", "present", state);
    return reconcileFirstWork(work.rows(), events);
  };
  const [one, two] = targets;
  const inspect = context(one, "inspect");
  const a = context(one, "publish"),
    b = context(two, "publish");
  const cause = "confirmed-the-selected-skill-source-before-its-own-native-link-publication";
  expect(record([inspect, b, a]).causes[cause]).toBe(2);
  expect(record([inspect, b, a, b]).unresolvedCount).toBe(1);
  for (const wrong of [
    record([inspect, b], []),
    record([inspect, b], writes, source + "-elsewhere"),
    record(
      [inspect, b],
      writes.map((w) => ({ ...w, operation: "rename" })),
    ),
    record(
      [inspect, b],
      writes.map((w) => ({ ...w, unit: "other" })),
    ),
    record([inspect, { ...b, mutationIndex: 2 }]),
    record([inspect, { ...b, port: 2 }]),
    record([inspect, context(two + "-different", "publish")]),
    record([inspect, { ...b, holder: false }]),
  ])
    expect(wrong.causes[cause]).toBeUndefined();
});

it("a proposed mkdir rechecks the same native route only after its own claim is acquired", () => {
  const parent = "<workspace>/agent";
  const directory = parent + "/new";
  const proposal: FirstWorkContext = {
    holder: true,
    unit: "u",
    closure: "c",
    port: 1,
    mutationIndex: 0,
    directoryCreation: "mk",
    directoryEntry: directory,
    directoryStage: "admit",
  };
  const claim: FirstWorkContext = {
    holder: true,
    unit: "u",
    closure: "c",
    port: 1,
    mutationIndex: 0,
    directoryCreation: "mk",
    directoryClaimTarget: directory,
    claimOperation: "claim",
    claimRelation: "ancestor",
    claimStage: "admit",
    claimAcquired: true,
  };
  const write = {
    operation: "mkdir",
    targets: [directory],
    unit: "u",
    closure: "c",
    directoryCreation: "mk",
  };
  const measure = (
    input: FirstWorkContext,
    output: FirstWorkContext,
    writes = [write],
    field = parent,
    repeat = false,
  ) => {
    const r = makeFirstWorkRecorder(() => input);
    for (const state of repeat ? [input, output, output] : [input, output])
      r.metadata("promises.stat", field, "", "unchanged", state);
    return reconcileFirstWork(r.rows(), writes);
  };
  const cause = "revalidated-the-proposed-directory-after-acquiring-its-native-claim";
  expect(measure(proposal, claim, [write], parent, true).causes[cause]).toBe(1);
  expect(measure(proposal, claim, [write], parent, true).unresolvedCount).toBe(1);
  const withoutUnit = { unit: undefined, closure: undefined, transaction: 3 };
  const journal = (current: number, written: number) => {
    const work = makeFirstWorkRecorder(() => undefined);
    work.metadata("promises.stat", parent, "", "present", { ...proposal, ...withoutUnit });
    work.metadata("promises.stat", parent, "", "present", {
      ...claim,
      ...withoutUnit,
      transaction: current,
    });
    return reconcileFirstWork(work.rows(), [
      { operation: "mkdir", targets: [directory], directoryCreation: "mk", transaction: written },
    ]);
  };
  expect(journal(3, 3).causes[cause]).toBe(1);
  expect(journal(4, 3).causes[cause]).toBeUndefined();
  expect(journal(3, 4).causes[cause]).toBeUndefined();
  const sibling = parent + "/sibling";
  const parallel = makeFirstWorkRecorder(() => undefined);
  for (const state of [
    proposal,
    { ...proposal, directoryEntry: sibling, directoryCreation: "second" },
    { ...claim, mutationIndex: 1 },
  ])
    parallel.metadata("promises.stat", parent, "", "present", state);
  expect(
    reconcileFirstWork(parallel.rows(), [
      { ...write, targets: [sibling], directoryCreation: "second" },
      write,
    ]).causes[cause],
  ).toBe(1);
  for (const change of [
    { claimAcquired: false },
    { directoryClaimTarget: parent },
    { port: 2 },
    { unit: "other" },
    { closure: "elsewhere" },
    { directoryCreation: "other" },
    { claimRelation: undefined },
    { mutationIndex: 1 },
    { holder: false },
  ])
    expect(measure(proposal, { ...claim, ...change }).causes[cause]).toBeUndefined();
  for (const wrong of [
    measure(proposal, claim, []),
    measure(proposal, claim, [{ ...write, operation: "rename" }]),
    measure(proposal, claim, [{ ...write, targets: [parent] }]),
    measure(proposal, claim, [write], parent + "-other"),
    measure({ ...proposal, directoryStage: "created" }, claim),
  ])
    expect(wrong.causes[cause]).toBeUndefined();
});

it("a native insertion identity requires a completed write between two admitted file payloads", () => {
  const file = "<workspace>/agent/config.json",
    parent = "<workspace>/agent";
  const previous = {
    holder: true,
    unit: "one",
    closure: "one",
    port: 1,
    nativeStatus: "success",
    mutationIndex: 0,
    fileLock: "held",
  };
  const current = { ...previous, mutationIndex: 1, insertionIdentity: file };
  const write = {
    operation: "writeFile",
    targets: [file],
    unit: "one",
    closure: "one",
    fileWriteLock: "held",
  };
  const before: NativePayloadWitness = {
    operation: "readFile",
    outcome: "present",
    target: file,
    holder: true,
    unexplained: false,
    sequence: 0,
    ordinal: 4,
    mutation: 0,
    unit: "one",
    closure: "one",
    insertionRead: { lock: "held", gate: "before" },
  };
  const after: NativePayloadWitness = {
    ...before,
    sequence: 1,
    ordinal: 5,
    mutation: 1,
    insertionRead: { lock: "held", gate: "after" },
  };
  const measure = (
    reads: readonly NativePayloadWitness[] = [before, after],
    events = [write],
    selected: FirstWorkContext = current,
    operand = parent,
    repeat = false,
  ) => {
    const recorder = makeFirstWorkRecorder(() => previous);
    for (const at of repeat ? [previous, selected, selected] : [previous, selected])
      recorder.metadata("lstat", operand, "", "stable", at);
    return reconcileFirstWork(recorder.rows(), events, reads);
  };
  const heldBaseline = { ...before, fileLock: "held" };
  const baselineBoundary =
    "reconfirmed-the-native-insertion-container-after-reading-its-exact-locked-baseline";
  const capture = (
    base: NativePayloadWitness = heldBaseline,
    body = file,
    mutation = write,
    repeat = false,
  ) => {
    const observed = makeFirstWorkRecorder(() => previous);
    observed.metadata("lstat", file, "", "unchanged", previous);
    observed.material(body, "before", 4);
    if (repeat) observed.material(body, "second", 6);
    observed.metadata("lstat", file, "", "unchanged", previous);
    return reconcileFirstWork(observed.rows(), [mutation], [base, after]).causes[baselineBoundary];
  };
  expect(capture()).toBe(1);
  expect(capture(heldBaseline, parent)).toBeUndefined();
  expect(capture(heldBaseline, file, write, true)).toBeUndefined();
  expect(capture(heldBaseline, file, { ...write, targets: [parent] })).toBeUndefined();
  for (const change of [
    { fileLock: "other" },
    { ordinal: 2 },
    { unexplained: true },
    { outcome: "missing" },
    { target: parent },
    { unit: "other" },
    { closure: "other" },
    { sequence: 1 },
  ]) {
    expect(capture({ ...heldBaseline, ...change })).toBeUndefined();
  }
  const cause = "confirmed-the-native-file-and-its-parents-after-the-locked-insertion";
  expect(measure().causes[cause]).toBe(1);
  expect(measure([before, after], [write], current, parent, true).unresolvedCount).toBe(1);
  for (const result of [
    measure([after]),
    measure([before]),
    measure([before, { ...after, mutation: 0 }]),
    measure([before, { ...after, sequence: 0 }]),
    measure([before, { ...after, unexplained: true }]),
    measure([before, { ...after, insertionRead: { lock: "other", gate: "after" } }]),
    measure([before, after], []),
    measure([before, after], [{ ...write, targets: [file + "-other"] }]),
    measure([before, after], [{ ...write, fileWriteLock: "other" }]),
    measure([before, after], [write], { ...current, port: 2 }),
    measure([before, after], [write], { ...current, nativeStatus: "ENOENT" }),
    measure([before, after], [write], current, parent + "-other"),
  ])
    expect(result.causes[cause]).toBeUndefined();
});

it("a created directory rechecks its route only after its own native admission and an actual exclusive mkdir", () => {
  const path = "<workspace>/agent/new";
  const previous: FirstWorkContext = {
    holder: true,
    unit: "one",
    closure: "one",
    directoryCreation: "mk",
    directoryClaimTarget: path,
    claimOperation: "acquired",
    claimAcquired: true,
    claimStage: "admit",
    claimRelation: "ancestor",
    mutationIndex: 0,
  };
  const current: FirstWorkContext = {
    holder: true,
    unit: "one",
    closure: "one",
    directoryCreation: "mk",
    directoryEntry: path,
    directoryStage: "created",
    mutationIndex: 1,
  };
  const writes = [
    { operation: "mkdir", targets: [path], directoryCreation: "mk", unit: "one", closure: "one" },
  ];
  const actual = (a: FirstWorkContext, b: FirstWorkContext, events = writes, repeat = false) => {
    const r = makeFirstWorkRecorder(() => a);
    for (const at of repeat ? [a, b, b] : [a, b])
      r.metadata("promises.stat", "<workspace>/agent", "", "stable", at);
    return reconcileFirstWork(r.rows(), events);
  };
  const cause = "identified-created-directory-after-exclusive-mkdir-on-the-admitted-entry";
  expect(actual(previous, current).causes[cause]).toBe(1);
  expect(actual(previous, current, writes, true).unresolvedCount).toBe(1);
  for (const invalid of [
    actual({ ...previous, claimAcquired: false }, current),
    actual({ ...previous, directoryClaimTarget: path + "2" }, current),
    actual({ ...previous, claimRelation: undefined }, current),
    actual({ ...previous, unit: "other" }, current),
    actual(previous, { ...current, mutationIndex: 2 }),
    actual(
      previous,
      current,
      writes.map((write) => ({ ...write, operation: "rename" })),
    ),
    actual(previous, current, []),
  ])
    expect(invalid.causes[cause]).toBeUndefined();
});

it("two admitted rollback targets can save one current parent when both native backups were copied", () => {
  const parent = "<workspace>/native";
  const selection = (child: string): FirstWorkContext => ({
    holder: true,
    unit: "same",
    closure: "unit",
    journalClaim: child,
    snapshotClaim: child,
    snapshot: "save-" + child,
    snapshotEntry: parent + "/" + child,
    journalEntry: parent + "/" + child,
    savedEntry: parent + "/" + child,
    snapshotStage: "ancestors",
    mutationIndex: 0,
  });
  const evidence = (after: FirstWorkContext, duplicate = false) => {
    const first = selection("a");
    const recorder = makeFirstWorkRecorder(() => first);
    for (const context of duplicate ? [first, after, after] : [first, after])
      recorder.metadata("promises.lstat", parent, "", "unchanged", context);
    return reconcileFirstWork(recorder.rows(), []);
  };
  const next = selection("b");
  const cause = "independently-published-targets-saved-their-current-rollback-route";
  expect(evidence(next).causes[cause]).toBe(1);
  expect(evidence(next, true).unresolvedCount).toBe(1);
  for (const changed of [
    { ...next, savedEntry: undefined },
    { ...next, savedEntry: parent + "/a" },
    { ...next, snapshotClaim: "wrong" },
    { ...next, snapshotStage: "capture" as const },
  ])
    expect(evidence(changed).causes[cause]).toBeUndefined();
});

it("each journal target independently saves its actual parent before its own native write", () => {
  const directory = "<workspace>/skills",
    left = directory + "/left",
    right = directory + "/right";
  const execute = (change: Partial<FirstWorkContext> = {}, changed = right, repeated = false) => {
    const a: FirstWorkContext = {
      holder: true,
      unit: "invocation",
      closure: "apply",
      journalClaim: "a",
      journalEntry: left,
      mutationIndex: 0,
    };
    const b = { ...a, journalClaim: "b", journalEntry: right, mutationIndex: 1, ...change };
    const recorder = makeFirstWorkRecorder(() => a);
    for (const context of repeated ? [a, b, b] : [a, b])
      recorder.metadata("promises.lstat", directory, "", "same", context);
    const writes = [left, changed].map((target) => ({
      operation: "rename",
      targets: [target],
      unit: a.unit,
      closure: a.closure,
    }));
    return reconcileFirstWork(recorder.rows(), writes);
  };
  expect(
    execute().causes["independently-published-targets-saved-their-current-rollback-route"],
  ).toBe(1);
  expect(execute({}, right, true).unresolvedCount).toBe(1);
  for (const result of [
    execute({ journalClaim: undefined }),
    execute({ journalEntry: left }, left),
    execute({ unit: "other" }),
    execute({ mutationIndex: 2 }),
    execute({}, directory + "/other"),
    execute({ journalEntry: "<workspace>/other" }, "<workspace>/other"),
  ])
    expect(result.unresolvedCount).toBe(1);
});

it("separate acquired entries require a common native ancestor once per stage", () => {
  const observed = (change: Partial<FirstWorkContext>, repeat: boolean) => {
    let at: FirstWorkContext = {
      holder: true,
      claimOperation: "first",
      claimAcquired: true,
      claimSubject: "left",
      claimRelation: "marker",
      claimStage: "admit",
    };
    const work = makeFirstWorkRecorder(() => at);
    const operand = "<workspace>/vendor/axm.json";
    work.metadata("lstat", operand, "", "missing", at);
    at = {
      ...at,
      claimOperation: "second",
      claimSubject: "right",
      claimStage: "select",
      ...change,
    };
    work.metadata("lstat", operand, "", "missing", at);
    if (repeat) work.metadata("lstat", operand, "", "missing", at);
    return reconcileFirstWork(work.rows(), []);
  };
  expect(
    observed({}, false).causes[
      "independent-native-entries-acquired-and-checked-their-common-ancestor"
    ],
  ).toBe(1);
  expect(observed({}, true).unresolvedCount).toBe(1);
  for (const changed of [
    { claimAcquired: false },
    { claimOperation: "first" },
    { claimSubject: "left" },
    { claimRelation: undefined },
    { holder: false },
    { claimStage: "acquire" as const },
  ])
    expect(observed(changed, false).unresolvedCount).toBe(1);
});

it("a selected settings confirmation requires its native captured bytes or its actual missing result", () => {
  const observed = (beforeStatus: string, interveningBytes: number, duplicate: boolean) => {
    const state = {
      holder: false,
      version: 0,
      initializedDocument: "before" as const,
      contentGuard: "before",
      nativeStatus: beforeStatus,
      byteReads: 0,
    };
    const work = makeFirstWorkRecorder(() => state);
    const file = "<workspace>/axm.json";
    work.metadata("promises.stat", file, "", beforeStatus, state);
    for (let i = 0; i < interveningBytes; i++) work.material(file, "{}");
    if (beforeStatus === "success")
      work.metadata("promises.stat", file, "", beforeStatus, {
        ...state,
        initializedDocument: "after",
        contentGuard: "after",
        byteReads: interveningBytes,
      });
    const confirm = {
      ...state,
      scope: 1,
      initializedDocument: "confirm" as const,
      contentGuard: undefined,
      byteReads: interveningBytes,
    };
    work.metadata("promises.stat", file, "", beforeStatus, confirm);
    if (duplicate) work.metadata("promises.stat", file, "", beforeStatus, confirm);
    return reconcileFirstWork(work.rows(), []);
  };
  const cause = "selected-document-version-confirmed-at-first-demand";
  expect(observed("success", 1, false).causes[cause]).toBe(1);
  expect(observed("ENOENT", 0, false).causes[cause]).toBe(1);
  expect(observed("EACCES", 0, false).causes[cause]).toBeUndefined();
  expect(observed("success", 0, false).causes[cause]).toBeUndefined();
  expect(observed("success", 1, true).unresolvedCount).toBe(1);
});

it("two Git cwd guards require two different successful commands that actually used that directory", () => {
  const observed = (cwd: string, exit: string, duplicate = false) => {
    const at = {
      active: true,
      observations: true,
      holder: false,
      scope: 1,
      gitDirectory: "selected",
    };
    const work = makeFirstWorkRecorder(() => at);
    for (const operation of ["remote", "ls-remote"] as const) {
      const state = { ...at, gitSubcommand: operation };
      work.metadata("statSync", "<workspace>/", "", "directory", state);
      if (duplicate && operation === "ls-remote")
        work.metadata("statSync", "<workspace>/", "", "directory", state);
      work.provider("git", operation, operation, operation === "remote" ? "0" : exit, {
        ...state,
        gitDirectory: operation === "remote" ? "selected" : cwd,
      });
    }
    return { scope: assessFirstWork(work.rows()), all: reconcileFirstWork(work.rows(), []) };
  };
  const yes = observed("selected", "0");
  expect(yes.scope.repeats).toEqual([]);
  expect(yes.all.causes["independent-git-processes-checked-their-working-directory"]).toBe(1);
  expect(observed("elsewhere", "0").scope.repeats).toHaveLength(1);
  expect(observed("selected", "1").scope.repeats).toHaveLength(1);
  expect(observed("selected", "0", true).scope.repeats).toHaveLength(1);
});

it("requires the two distinct native version checks to enclose exactly one physical read of that path", () => {
  const state = { scope: 1, active: true, observations: true, holder: false };
  const file = "<workspace>/selected.json";
  const probe = (reads: number, path = file, extra = false) => {
    const work = makeFirstWorkRecorder(() => state);
    work.metadata("promises.stat", file, "bigint", "stable inode", {
      ...state,
      contentGuard: "before",
    });
    for (let i = 0; i < reads; i++) work.material(path, "{}");
    work.metadata("promises.stat", file, "bigint", "stable inode", {
      ...state,
      contentGuard: "after",
    });
    if (extra) work.metadata("promises.stat", file, "bigint", "stable inode", state);
    return assessFirstWork(work.rows());
  };
  expect(probe(1).fileVersionFences).toBe(1);
  expect(probe(1).repeats).toEqual([]);
  for (const invalid of [probe(0), probe(2), probe(1, "another path"), probe(1, file, true)]) {
    expect(invalid.fileVersionFences).toBe(0);
    expect(invalid.repeats[0]?.kind).toBe("metadata");
  }
});

it("permissions only form part of a file version when actual stable metadata and bytes bracket the probes", () => {
  const probe = (withStats: boolean, statPath: string) => {
    const at = { holder: true, closure: "write", scope: 1, active: true, observations: true };
    const work = makeFirstWorkRecorder(() => at);
    const check = (contentGuard: string) => {
      if (withStats)
        work.metadata("promises.stat", statPath, "bigint", "same-inode", { ...at, contentGuard });
      work.metadata("promises.access", "input", "readable", "success", { ...at, contentGuard });
    };
    check("before");
    work.material("input", "{}");
    check("after");
    return assessFirstWork(work.rows());
  };
  expect(probe(true, "input").fileVersionFences).toBe(2);
  expect(probe(false, "input").repeats).toHaveLength(1);
  expect(probe(true, "another").repeats.some((r) => r.operation === "promises.access")).toBe(true);
});

it("keys hash work by the actual byte stream and original algorithm result across chunking and native state copies", () => {
  const state = { scope: 1, active: true, observations: true, holder: false };
  const work = makeFirstWorkRecorder(() => state);
  const first = createHash("sha256");
  work.hashInput(first, "6162", "hex");
  first.update("6162", "hex");
  const copied = first.copy();
  work.hashCopy(first, copied);
  work.digest(first, first.digest("base64"), "base64");
  work.digest(copied, copied.digest("hex"), "hex");
  const chunked = createHash("sha256");
  for (const ch of ["a", "b"]) {
    work.hashInput(chunked, ch, undefined);
    chunked.update(ch);
  }
  work.digest(chunked, chunked.digest(), undefined);
  const other = createHash("sha512");
  work.hashInput(other, "ab", undefined);
  work.digest(other, other.update("ab").digest(), undefined);
  const unrelated = createHash("sha256");
  work.hashInput(unrelated, "different", undefined);
  work.digest(unrelated, createHash("sha256").update("ab").digest(), undefined);
  expect(assessFirstWork(work.rows()).repeats.map((r) => [r.kind, r.count])).toEqual([["hash", 3]]);
});

it("a normal Bun consumer records original reads, supplied raw parses, hashes and transports with replay disabled", () => {
  const root = mkdtempSync(join(tmpdir(), "axm-native-first-work-"));
  const receipt = join(root, "observations.json");
  try {
    const result = spawnSync(
      "bun",
      [
        "--conditions=axm-source",
        "--preload",
        resolve("benchmarks/workspace-observation-probe.ts"),
        "-e",
        `
      import fs from "node:fs";
      import { createHash } from "node:crypto";
      import { spawn, execFileSync } from "node:child_process";
      import { pathToFileURL } from "node:url";
      const Effect = await import("effect/Effect");
      const workspace = process.env.AXM_WORKSPACE_PROBE_ROOT;
      const tableDir = workspace + "/.axm-runtime/physical-boundaries";
      const table = tableDir + "/active.json";
      fs.mkdirSync(tableDir, { recursive: true });
      const underClaim = (read) => Effect.runSync(Effect.sync(read).pipe(Effect.withSpan("axm.native.acquire-claim")));
      underClaim(() => { try { fs.readFileSync(table,"utf8"); } catch {} });
      fs.writeFileSync(table, '{"private":"coordination-only"}');
      fs.readFileSync(table, "utf8");
      underClaim(() => fs.readFileSync(table,"utf8"));
      const kernel = pathToFileURL(process.cwd() + "/packages/core/workspace-kernel/package.json").href;
      const adopted = (name) => import(import.meta.resolve(name, kernel));
      const lock = await adopted("toml-eslint-parser");
      const toml = await adopted("smol-toml");
      const jsonc = await adopted("jsonc-parser");
      const yaml = await adopted("yaml");
      const inject = (file, text) => {
        fs.writeFileSync(workspace + "/" + file, text);
        return fs.readFileSync(workspace + "/" + file, "utf8");
      };
      const nativeToml = inject("fixture.toml", "tool = 2");
      const nativeJsonc = inject("fixture.jsonc", '{"tool":2}');
      const markdown = inject("fixture.md", "---\\ntitle: test\\n---\\n");
      const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response("fixture") });
      execFileSync("git", ["init","--quiet","--bare",workspace+"/origin.git"]);
      const advertise = () => new Promise((resolve, reject) => {
        const child = spawn("git", ["ls-remote",workspace+"/origin.git"], {stdio:"ignore"});
        child.once("error",reject);
        child.once("exit",(code) => code===0 ? resolve(undefined) : reject(new Error("git failed")));
      });
      const file = process.env.AXM_WORKSPACE_PROBE_ROOT + "/fixture.json";
      fs.writeFileSync(file, '{"normal": "first consumer"}');
      const raw = fs.readFileSync(file, "utf8");
      for (let i = 0; i < 2; i++) {
        fs.lstatSync(file, { bigint: true });
        if (JSON.parse(raw).normal !== "first consumer") throw new Error("probe changed JSON");
        createHash("sha256").update(raw).digest("hex");
        lock.parseTOML(nativeToml);
        toml.parse(nativeToml);
        jsonc.parse(nativeJsonc);
        yaml.default.parse(markdown.split("\\n")[1]);
        await (await fetch(server.url)).text();
        await advertise();
      }
      server.stop(true);
    `,
      ],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          AXM_WORKSPACE_DEMAND_CHALLENGE: "0",
          AXM_WORKSPACE_PROBE_ROOT: root,
          AXM_WORKSPACE_PROBE_OUTPUT: receipt,
        },
      },
    );
    expect(result.status, result.stderr).toBe(0);
    const report = Schema.decodeUnknownSync(
      Schema.fromJsonString(
        Schema.Struct({
          firstWork: Schema.Array(
            Schema.Struct({
              kind: Schema.String,
              operation: Schema.String,
              count: Schema.Number,
              sources: Schema.Array(Schema.String),
            }),
          ),
          demandComparisons: Schema.Record(Schema.String, Schema.Unknown),
          nativeClaims: Schema.Int,
        }),
      ),
    )(readFileSync(receipt, "utf8"));
    const count = (kind: string, operation: string, source?: string) =>
      report.firstWork
        .filter(
          (row) =>
            row.kind === kind &&
            row.operation === operation &&
            (source === undefined || row.sources.includes(source)),
        )
        .reduce((a, row) => a + row.count, 0);
    const file = "<workspace>/fixture.json";
    expect([
      count("metadata", "lstatSync", file),
      count("parse", "JSON.parse", file),
      count("hash", "Hash.digest", file),
      count("fetch", "GET"),
      count("git", "ls-remote"),
      count("parse", "parseTOML", "<workspace>/fixture.toml"),
      count("parse", "smol-toml.parse", "<workspace>/fixture.toml"),
      count("parse", "jsonc-parser.parse", "<workspace>/fixture.jsonc"),
      count("parse", "yaml.parse", "<workspace>/fixture.md#frontmatter"),
    ]).toEqual([2, 2, 2, 2, 2, 2, 2, 2, 2]);
    expect(report.demandComparisons).toEqual({});
    expect(report.nativeClaims).toBe(1);
    expect(readFileSync(receipt, "utf8")).not.toMatch(/physical-boundaries|coordination-only/u);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it("requires distinct physically observed Handoff trees and rejects an alias or a repeated third digest", () => {
  const digests = (...roots: (string | undefined)[]) => {
    let at: FirstWorkContext = { holder: false, active: true, scope: 1 };
    const work = makeFirstWorkRecorder(() => at);
    const bytes = Buffer.from("framed selected content");
    for (const treeAuthority of roots) {
      at = { ...at, treeAuthority };
      const digest = createHash("sha256");
      work.hashInput(digest, bytes, undefined);
      work.digest(digest, digest.update(bytes).digest("hex"), "hex");
    }
    return { scope: assessFirstWork(work.rows()), all: reconcileFirstWork(work.rows(), []) };
  };
  const separate = digests("upstream", "installed");
  expect(separate.scope.repeats).toEqual([]);
  expect(separate.all.causes["independent-physical-tree"]).toBe(1);
  for (const invalid of [
    [undefined, "installed"],
    ["upstream", "upstream"],
    ["upstream", "installed", "upstream"],
  ]) {
    const observed = digests(...invalid);
    expect(observed.scope.repeats).toHaveLength(1);
    expect(observed.all.causes["independent-physical-tree"] ?? 0).toBe(
      invalid.length === 3 ? 1 : 0,
    );
  }
});

it("one returned payload supplies a decode across decisions and only an independently read input permits another", () => {
  const file = "<workspace>/axm.json";
  const text = '{"agents":[]}';
  let context: FirstWorkContext = { holder: false, scope: 1, active: true, observations: true };
  const work = makeFirstWorkRecorder(() => context);
  const parse = () => work.parser("JSON.parse", text, "", "success");
  const payloads = [
    {
      ordinal: 1,
      target: file,
      operation: "readFile",
      holder: false,
      scope: { id: 1 },
      cause: "stable observations",
      unexplained: false,
    },
    {
      ordinal: 2,
      target: file,
      operation: "readFile",
      holder: true,
      scope: { id: 2 },
      cause: "axm.candidate.admission",
      unexplained: false,
    },
  ];
  work.material(file, text, 1);
  parse();
  context = { holder: true, scope: 2, active: true, observations: true };
  work.material(file, text, 2);
  parse();
  const fresh = reconcileFirstWork(work.rows(), [], payloads);
  expect(fresh.causes["derived-from-current-transaction-input"]).toBe(1);
  expect(fresh.unresolvedCount).toBe(0);
  parse();
  expect(assessFirstWork(work.rows()).repeats).toHaveLength(1);
  for (const problem of [
    { cause: "stable observations" },
    { cause: "unattributed reader under mutex" },
    { unexplained: true },
    { target: file + ".tmp" },
    { scope: { id: 3 } },
    { operation: "readdir" },
  ]) {
    const unverified = payloads.map((w) => (w.ordinal === 2 ? { ...w, ...problem } : w));
    expect(
      reconcileFirstWork(work.rows(), [], unverified).causes[
        "derived-from-current-transaction-input"
      ],
    ).toBeUndefined();
  }
  context = { holder: true, scope: 3, active: true, observations: true };
  parse();
  expect(reconcileFirstWork(work.rows(), [], payloads).unresolvedCount).toBeGreaterThan(0);
});

it("a published directory's version pair must surround one actual listing of that directory", () => {
  const check = (listings: readonly string[]) => {
    const state = { scope: 1, holder: true, active: true, observations: true };
    const work = makeFirstWorkRecorder(() => state);
    const fence = (contentGuard: string) => {
      work.metadata("promises.stat", "root", "bigint", "inode", { ...state, contentGuard });
      work.metadata("promises.access", "root", "readable", "ok", { ...state, contentGuard });
    };
    fence("before-list");
    for (const path of listings) work.listed(path);
    fence("after-list");
    return assessFirstWork(work.rows()).repeats.length;
  };
  expect(check(["root"])).toBe(0);
  expect(check([])).toBe(2);
  expect(check(["root/other"])).toBe(2);
  expect(check(["root", "root"])).toBe(2);
});

it("an edit beneath a directory cannot justify resolving its physical spelling again", () => {
  const work = (
    operation: string,
    change: { operation: string; targets: string[]; changedDirectories?: string[] },
  ) => {
    let state = { holder: false, mutationIndex: 0 };
    const recorder = makeFirstWorkRecorder(() => state);
    const inspect = () => recorder.metadata(operation, "<workspace>/dir", "", "same", state);
    inspect();
    state = { ...state, mutationIndex: 1 };
    inspect();
    return reconcileFirstWork(recorder.rows(), [change]).unresolvedCount;
  };
  const rename = {
    operation: "rename",
    targets: ["<workspace>/dir/changed"],
    changedDirectories: ["<workspace>/dir"],
  };
  expect(work("stat", rename)).toBe(0);
  expect(work("realpath", rename)).toBe(1);
  expect(work("stat", { ...rename, changedDirectories: ["<workspace>/dir/sub"] })).toBe(1);
  expect(work("access", { operation: "writeFile", targets: ["<workspace>/dir/file"] })).toBe(1);
  expect(work("realpath", { operation: "rename", targets: ["<workspace>/dir"] })).toBe(0);
});

it("an admitted framed hash requires a fresh read for every selected file and rejects replaying those bytes", () => {
  const a = "<workspace>/pkg/SKILL.md",
    b = "<workspace>/pkg/skill.json";
  let context: FirstWorkContext = { scope: 1, holder: false, active: true, observations: true };
  const work = makeFirstWorkRecorder(() => context);
  const digest = () => {
    const hash = createHash("sha256");
    for (const part of ["package", "13\0", "unique content", "7\0", '{"v":1}']) {
      work.hashInput(hash, part, undefined);
      hash.update(part);
    }
    work.digest(hash, hash.digest("hex"), "hex");
  };
  const receipts = [a, b, a, b].map((target, i) => ({
    ordinal: i + 1,
    target,
    operation: "readFile",
    holder: i >= 2,
    scope: { id: i < 2 ? 1 : 2 },
    cause: i < 2 ? "stable observations" : "axm.candidate.admission",
    unexplained: false,
  }));
  work.material(a, "unique content", 1);
  work.material(b, '{"v":1}', 2);
  digest();
  context = { scope: 2, holder: true, active: true, observations: true };
  work.material(a, "unique content", 3);
  work.material(b, '{"v":1}', 4);
  digest();
  expect(
    reconcileFirstWork(work.rows(), [], receipts).causes["derived-from-current-transaction-input"],
  ).toBe(1);
  expect(reconcileFirstWork(work.rows(), [], receipts.slice(0, 3)).unresolvedCount).toBe(1);
  const stale = work
    .rows()
    .map((row) =>
      row.context.scope === 2 ? { ...row, context: { ...row.context, sourceReads: [1, 4] } } : row,
    );
  expect(reconcileFirstWork(stale, [], receipts).unresolvedCount).toBe(1);
  digest();
  expect(assessFirstWork(work.rows()).repeats).toHaveLength(1);
});

it("disambiguates equal projection text only for the returned range in its selected physical file", () => {
  const native = "<workspace>/AGENTS.md";
  const canonical = "<workspace>/rules/one/src/RULE.md";
  const body = "keep this line\n";
  let selected: string | undefined;
  const work = makeFirstWorkRecorder(
    () => ({ holder: false, scope: 1 }),
    undefined,
    () => selected,
  );
  work.material(native, "<!-- axm:rules -->\n" + body + "<!-- /axm:rules -->\n", 7);
  work.material(canonical, body, 8);
  const capture = (source?: string) => {
    selected = source;
    const hash = createHash("sha256");
    work.hashInput(hash, body, undefined);
    work.digest(hash, hash.update(body).digest("hex"), "hex");
  };
  capture(native + "#rules-region");
  capture("<workspace>/OTHER.md#rules-region");
  capture();
  const [addressed, ambiguous] = work.rows();
  expect(addressed?.sources).toEqual([native + "#rules-region"]);
  expect(addressed?.context.sourceRead).toBe(7);
  expect(ambiguous?.sources).toEqual([native + "#rules-region", canonical]);
  expect(ambiguous?.context.sourceRead).toBeUndefined();
  expect(ambiguous?.count).toBe(2);
});

it("a fresh equal buffer does not transfer its native acquisition to an old view or an unobserved copy", () => {
  const name = "<workspace>/axm.json";
  let context: FirstWorkContext = { holder: false, scope: 1 };
  const work = makeFirstWorkRecorder(() => context);
  const old = Buffer.from("selected"),
    fresh = Buffer.from("selected");
  const hash = (bytes: Uint8Array) => {
    const sha = createHash("sha256");
    work.hashInput(sha, bytes, undefined);
    work.digest(sha, sha.update(bytes).digest("hex"), "hex");
    return work.rows().at(-1)?.context.sourceRead;
  };
  work.material(name, old, 1);
  expect(hash(old)).toBe(1);
  context = { holder: true, scope: 2 };
  work.material(name, fresh, 2);
  expect(hash(old.subarray())).toBe(1);
  expect(hash(Uint8Array.from(fresh))).toBeUndefined();
  const copy = Uint8Array.from(fresh);
  work.copyBuffer(fresh, copy);
  expect(hash(copy)).toBe(2);
  copy[0] = 0;
  expect(hash(copy)).toBeUndefined();
});

it("admits an exact rollback preimage and verifies it again only after a native ancestor and material were observed", () => {
  const target = "<workspace>/native.json";
  const start: FirstWorkContext = {
    holder: true,
    unit: "u",
    closure: "c",
    snapshot: "s",
    snapshotEntry: target,
    claimStage: "admit",
    claimOperation: "claim",
    claimRelation: "entry",
    claimAcquired: true,
    nativeStatus: "success",
    entryKind: "file",
  };
  const capture: FirstWorkContext = {
    holder: true,
    unit: "u",
    closure: "c",
    snapshot: "s",
    snapshotEntry: target,
    snapshotClaim: "claim",
    snapshotStage: "capture",
    nativeStatus: "success",
    entryKind: "file",
    capturedKind: "file",
  };
  const verify: FirstWorkContext = { ...capture, snapshotStage: "verify", observedAncestor: true };
  const evidence = (contexts: readonly FirstWorkContext[]) => {
    const work = makeFirstWorkRecorder(() => start);
    for (const context of contexts)
      work.metadata("promises.lstat", target, "", "unchanged", context);
    return reconcileFirstWork(work.rows(), []);
  };
  const before = "selected-the-rollback-preimage-after-native-entry-admission";
  const after = "confirmed-the-rollback-entry-after-reading-its-preimage-and-ancestors";
  expect(evidence([start, capture, verify]).causes).toMatchObject({ [before]: 1, [after]: 1 });
  expect(evidence([start, { ...capture, snapshotStage: "recheck" }]).causes[before]).toBe(1);
  expect(evidence([start, capture, verify, verify]).unresolvedCount).toBe(1);
  for (const wrong of [
    { ...capture, snapshotEntry: target + ".other" },
    { ...capture, snapshot: "other" },
    { ...capture, snapshotClaim: "other" },
    { ...capture, capturedKind: "link" as const },
    { ...capture, capturedKind: undefined },
    { ...capture, holder: false },
    { ...capture, unit: "another" },
  ])
    expect(evidence([start, wrong]).causes[before]).toBeUndefined();
  expect(evidence([{ ...start, claimAcquired: false }, capture]).causes[before]).toBeUndefined();
  expect(evidence([capture, { ...verify, observedAncestor: false }]).causes[after]).toBeUndefined();
  expect(evidence([capture, { ...verify, snapshot: "later" }]).causes[after]).toBeUndefined();
});

it("a Hook digest requires the same complete file set to be read afresh after its own child exits", () => {
  const operand = "selected-tree",
    unit = "fixture",
    target = "package/src/script";
  const before: FirstWorkContext = {
    holder: false,
    treeOperand: operand,
    unit,
    owner: "Hook.readBeforeFixture",
    completedHookChildren: 0,
  };
  const after: FirstWorkContext = {
    ...before,
    owner: "Hook.verifyAfterFixture",
    candidate: "selected",
    completedHookChildren: 1,
  };
  const run = (selected: FirstWorkContext, readable = true) => {
    let at = before;
    const work = makeFirstWorkRecorder(() => at);
    const visit = (ordinal: number) => {
      const bytes = Buffer.from("command body");
      work.material(target, bytes, ordinal);
      const hash = createHash("sha256");
      for (const part of ["frame", bytes]) {
        work.hashInput(hash, part, undefined);
        hash.update(part);
      }
      work.digest(hash, hash.digest("hex"), "hex");
    };
    visit(1);
    at = selected;
    visit(2);
    const read = {
      ordinal: 1,
      target,
      operation: "readFile",
      holder: false,
      unit,
      unexplained: false,
      cause: "Hook fixture input",
      treeOperand: operand,
      outcome: "present",
    };
    return reconcileFirstWork(
      work.rows(),
      [],
      [
        read,
        {
          ...read,
          ordinal: 2,
          outcome: readable ? "present" : "missing",
          cause: "completed Hook child requires current package content",
        },
      ],
    );
  };
  expect(run(after).causes["rehashed-current-package-after-its-fixture-children-exited"]).toBe(1);
  expect(run({ ...after, completedHookChildren: 0 }).unresolvedCount).toBe(1);
  expect(run({ ...after, unit: "unrelated" }).unresolvedCount).toBe(1);
  expect(run({ ...after, treeOperand: "other package" }).unresolvedCount).toBe(1);
  expect(run(after, false).unresolvedCount).toBe(1);
});

it("candidate seal hashes the same reselected material only after an intervening physical execution review in its preparation", () => {
  const file = "<workspace>/axm.json";
  const text = '{"agents":["claude"]}';
  const pre = "axm.candidate.review-preimage",
    post = "axm.candidate.seal";
  let context: FirstWorkContext = { holder: false, candidate: "pre", candidateStage: pre };
  const work = makeFirstWorkRecorder(() => context);
  const digest = (ordinal: number) => {
    work.material(file, text, ordinal);
    const hash = createHash("sha256");
    work.hashInput(hash, text, undefined);
    work.digest(hash, hash.update(text).digest("hex"), "hex");
  };
  digest(1);
  context = { holder: false, candidate: "final", candidateStage: post };
  digest(3);
  const receipt = (ordinal: number, stage: string) => ({
    ordinal,
    target: file,
    operation: "readFile",
    holder: false,
    cause: stage,
    unexplained: false,
    materialReview: { owner: "preparation", stage },
  });
  const before = receipt(1, pre),
    review = receipt(2, "executionExposureRisks"),
    after = receipt(3, post);
  const cause = "derived-from-reselected-material-after-execution-review";
  expect(reconcileFirstWork(work.rows(), [], [before, review, after]).causes[cause]).toBe(1);
  for (const rejected of [
    [before, after],
    [before, { ...review, target: file + ".other" }, after],
    [before, { ...review, materialReview: { ...review.materialReview, owner: "another" } }, after],
    [before, { ...review, ordinal: 4 }, after],
    [before, { ...review, unexplained: true }, after],
    [before, review, { ...after, materialReview: { ...after.materialReview, stage: pre } }],
  ])
    expect(reconcileFirstWork(work.rows(), [], rejected).unresolvedCount).toBe(1);
  digest(4);
  expect(
    reconcileFirstWork(work.rows(), [], [before, review, after, receipt(4, post)]).unresolvedCount,
  ).toBe(1);
});

it("fresh execution review frames require preimage, review and seal reads of every member under the same preparation", () => {
  const targets = ["<workspace>/hook.json", "<workspace>/src/run"];
  const inputs = ["{}", "echo review"];
  const review = "executionExposureRisks";
  const pre = "axm.candidate.review-preimage";
  const seal = "axm.candidate.seal";
  let context: FirstWorkContext = { holder: false, scope: 1, active: true };
  const work = makeFirstWorkRecorder(() => context);
  const hash = (start: number) => {
    const digest = createHash("sha256");
    targets.forEach((target, i) => {
      const bytes = inputs[i] ?? "";
      work.material(target, bytes, start + i);
      for (const frame of [target, bytes]) {
        work.hashInput(digest, frame, undefined);
        digest.update(frame);
      }
    });
    work.digest(digest, digest.digest("hex"), "hex");
  };
  hash(1);
  context = { holder: false, scope: 2, active: true, freshBoundary: "live-source" };
  hash(5);
  const pair = (start: number, stage?: string, scope?: number) =>
    targets.map((target, i) => ({
      ordinal: start + i,
      target,
      operation: "readFile",
      holder: false,
      unexplained: false,
      scope: scope === undefined ? undefined : { id: scope },
      cause: stage === pre || stage === seal ? stage : "stable observations",
      materialReview: stage === undefined ? undefined : { owner: "selected-preparation", stage },
    }));
  const baseline = pair(1, undefined, 1);
  const captured = pair(3, pre);
  const reviewed = pair(5, review, 2);
  const sealed = pair(7, seal);
  const receipts = [...baseline, ...captured, ...reviewed, ...sealed];
  const cause = "derived-from-streamed-execution-review-with-confirmed-preimages";
  expect(reconcileFirstWork(work.rows(), [], receipts).causes[cause]).toBe(1);
  for (const wrong of [
    receipts.filter((r) => r.ordinal !== 4),
    receipts.filter((r) => r.ordinal !== 8),
    receipts.map((r) => (r.ordinal === 8 ? { ...r, target: targets[0] ?? "" } : r)),
    receipts.map((r) => (r.ordinal === 3 ? { ...r, unexplained: true } : r)),
    receipts.map((r) =>
      r.ordinal === 7 ? { ...r, materialReview: { owner: "other", stage: seal } } : r,
    ),
    receipts.map((r) => (r.ordinal === 7 ? { ...r, ordinal: 0 } : r)),
  ])
    expect(reconcileFirstWork(work.rows(), [], wrong).unresolvedCount).toBe(1);
  context = { ...context, scope: 3 };
  hash(9);
  expect(
    reconcileFirstWork(work.rows(), [], [...receipts, ...pair(9, review, 3)]).unresolvedCount,
  ).toBe(1);
});

it("document verification needs both physical probes, the same owner's completed publication and one fresh readback", () => {
  const target = "<workspace>/axm.json";
  const lock = "<workspace>/axm.lock";
  const cause = "verified-current-document-after-the-unit-published";
  const sample = (
    after: Partial<FirstWorkContext> = {},
    file = lock,
    paired = true,
    twice = false,
  ) => {
    const base: FirstWorkContext = {
      holder: true,
      unit: "one",
      closure: "owned",
      port: 1,
      contentGuard: "before",
      nativeStatus: "success",
      byteReads: 1,
      version: 0,
      scope: 1,
      mutationIndex: 0,
    };
    const work = makeFirstWorkRecorder(() => base);
    work.material(target, "selected");
    const check = (id: string, context: Partial<FirstWorkContext>, complete: boolean) => {
      for (const op of complete ? ["stat", "access"] : ["stat"])
        work.metadata("promises." + op, target, "", "same", {
          ...base,
          ...context,
          versionProbe: id,
        });
    };
    check("current", {}, true);
    if (after.byteReads === 2) work.material(target, "selected again");
    const verification: Partial<FirstWorkContext> = {
      documentUse: "verify",
      scope: 2,
      mutationIndex: 1,
      boundary: "verification",
      freshBoundary: "verification",
      boundPort: true,
      ...after,
    };
    check("final", verification, paired);
    if (twice) check("duplicate", verification, true);
    return reconcileFirstWork(work.rows(), [
      { operation: "rename", unit: "one", closure: "owned", targets: [lock + ".tmp", file] },
    ]);
  };
  expect(sample().causes[cause]).toBe(2);
  for (const after of [
    { unit: "other" },
    { mutationIndex: 0 },
    { scope: 1 },
    { freshBoundary: "live-source" },
    { boundPort: false },
    { byteReads: 2 },
  ])
    expect(sample(after).causes[cause]).toBeUndefined();
  expect(sample({}, "<workspace>/unrelated").causes[cause]).toBeUndefined();
  expect(sample({}, lock, false).causes[cause]).toBeUndefined();
  expect(sample({}, lock, true, true).causes[cause]).toBe(2);
});

it("authored namespace confirmation requires the native bootstrap child and both readable directory probes", () => {
  const measured = (
    child = "<workspace>/rules",
    paired = true,
    replacement = false,
    repeat = false,
    sourcePort = 1,
  ) => {
    const root = "<workspace>/";
    const context: FirstWorkContext = { holder: false, nativeStatus: "success", port: 1 };
    const work = makeFirstWorkRecorder(() => context);
    const probes = (id: string, which: "selected" | "confirmed", scope?: number) => {
      const at = {
        ...context,
        scope,
        namespaceSourcePort: scope === undefined ? undefined : sourcePort,
        boundPort: scope !== undefined,
        layoutNamespace: which,
        namespaceProbe: id,
        active: scope !== undefined,
        observations: scope !== undefined,
      };
      work.metadata(
        "promises.stat",
        root,
        "bigint",
        replacement && which === "confirmed" ? "replaced" : "directory-stamp",
        at,
      );
      if (paired) work.metadata("promises.access", root, "5", "allowed", at);
    };
    probes("start", "selected");
    work.metadata("lstat", child, "", "absent", {
      ...context,
      owner: "Workspace.validateAuthoredRoot",
      nativeStatus: "ENOENT",
    });
    probes("request", "confirmed", 1);
    if (repeat) probes("extra", "confirmed", 2);
    return reconcileFirstWork(work.rows(), []).causes[
      "selected-authored-entries-confirmed-by-the-current-root-namespace"
    ];
  };
  expect(measured()).toBe(2);
  expect(measured("<workspace>/rules/a")).toBeUndefined();
  expect(measured(undefined, false)).toBeUndefined();
  expect(measured(undefined, true, false, false, 8)).toBeUndefined();
  expect(measured(undefined, true, true)).toBeUndefined();
  expect(measured(undefined, true, false, true)).toBe(2);
});

const observedSkillWork = (
  rows: readonly FirstWorkRow[],
  writes: Parameters<typeof nativeSkillWorkEvidence>[1] = [],
) =>
  nativeSkillWorkEvidence(
    rows
      .flatMap((row) => (row.ordinals ?? []).map((ordinal) => ({ ordinal, row })))
      .sort((a, b) => a.ordinal - b.ordinal),
    writes,
  );

it("attributes a native verification only to the same selected Skill link physically read around a completed row comparison", () => {
  const target = "<workspace>/.agents/skills/review",
    parent = "<workspace>/.agents/skills",
    referent = "<workspace>/store/review/src";
  const row = (
    operation: string,
    input: string,
    ordinal: number,
    context: Partial<FirstWorkContext>,
  ): FirstWorkRow => ({
    kind: "metadata",
    operation,
    input,
    options: "plain",
    result: "answer",
    sources: [input],
    count: 1,
    ordinals: [ordinal],
    context: {
      holder: true,
      unit: "u",
      closure: "c",
      nativeStatus: "success",
      ...(operation === "readlink" ? { nativeLinkReferent: referent } : {}),
      ...context,
    },
  });
  const publish = row("readlink", target, 2, {
    owner: "axm.publish.skill-artifact",
    skillPlacementTarget: target,
  });
  const inventory = { owner: "axm.projection.skill-inventory" };
  const verify: Partial<FirstWorkContext> = {
    scope: 3,
    freshBoundary: "verification",
    nativeVerification: "check",
    acceptedComparison: "compared",
  };
  const compare = row("promises.stat", "<workspace>/axm.lock", 12, {
    documentUse: "compare",
    acceptedWriter: "compared",
  });
  const before = row("promises.realpath", parent, 7, inventory);
  const selected = row("readlink", target, 8, inventory);
  const after = row("promises.realpath", parent, 20, verify);
  const link = row("readlink", target, 21, verify);
  const facts = [publish, before, selected, compare, after, link];
  const home = "<home>/.axm/workspace/axm.json";
  const guard = {
    active: true,
    boundPort: true,
    contentGuard: "before",
    nativeStatus: "ENOENT",
    versionProbe: "probe",
    versionSourcePort: 1,
  } as const;
  const first = row("promises.stat", home, 1, { ...guard, scope: 2, mutationIndex: 0 });
  const check = row("promises.stat", home, 19, {
    ...guard,
    ...verify,
    documentUse: "verify",
    mutationIndex: 1,
  });
  const verifiedLink = { ...link, context: { ...link.context, mutationIndex: 1 } };
  const installed = referent.slice(0, -"/src".length);
  const rename = {
    operation: "rename",
    targets: [installed + ".axm-staging", installed],
    unit: "u",
    closure: "c",
  };
  const renames = [rename];
  const checks = [first, publish, selected, compare, check, verifiedLink];
  const joined = observedSkillWork(checks, renames).closure;
  expect(joined(first, check, 19)).toBe(true);
  expect(joined(first, check, 19)).toBe(false);
  expect(observedSkillWork(checks).closure(first, check, 19)).toBe(false);
  expect(
    observedSkillWork(checks, [{ ...rename, closure: "foreign" }]).closure(first, check, 19),
  ).toBe(false);
  for (const missing of [publish, selected, compare, verifiedLink])
    expect(
      observedSkillWork(
        checks.filter((r) => r !== missing),
        renames,
      ).closure(first, check, 19),
    ).toBe(false);
  for (const context of [
    { scope: 2 },
    { nativeStatus: "EACCES" },
    { versionSourcePort: 9 },
    { nativeVerification: "other" },
  ])
    expect(
      observedSkillWork(checks, renames).closure(
        first,
        { ...check, context: { ...check.context, ...context } },
        19,
      ),
    ).toBe(false);

  const rootStamp = {
    port: 1,
    contentGuard: "before-list" as const,
    version: 2,
    directoryReads: 1,
    mutationIndex: 1,
  };
  const rootBefore = row("stat", "<workspace>/", 3, rootStamp);
  const rootAfter = row("stat", "<workspace>/", 19, {
    ...rootStamp,
    ...verify,
    active: true,
    observations: true,
    layoutNamespace: "confirmed",
    namespaceProbe: "version",
    namespaceSourcePort: 1,
  });
  const rootChecks = [publish, selected, compare, verifiedLink];
  const root = observedSkillWork(rootChecks, renames).closure;
  expect(root(rootBefore, rootAfter, 19)).toBe(true);
  expect(root(rootBefore, rootAfter, 19)).toBe(false);
  for (const missing of rootChecks) {
    expect(
      observedSkillWork(
        rootChecks.filter((r) => r !== missing),
        renames,
      ).closure(rootBefore, rootAfter, 19),
    ).toBe(false);
  }
  for (const altered of [
    { namespaceSourcePort: 2 },
    { directoryReads: 2 },
    { mutationIndex: 2 },
    { nativeStatus: "EACCES" },
  ]) {
    expect(
      observedSkillWork(rootChecks, renames).closure(
        rootBefore,
        { ...rootAfter, context: { ...rootAfter.context, ...altered } },
        19,
      ),
    ).toBe(false);
  }
  const nextTarget = target.replace("review", "lint");
  const nextRoot = installed.replace("review", "lint");
  const next = (r: FirstWorkRow, ordinal: number): FirstWorkRow => ({
    ...r,
    input: r.input.replace(target, nextTarget),
    sources: r.sources.map((file) => file.replace(target, nextTarget)),
    ordinals: [ordinal],
    context: {
      ...r.context,
      unit: "next",
      closure: "next",
      mutationIndex: 2,
      ...(r.context.scope ? { scope: 5 } : {}),
      ...(r.context.nativeLinkReferent ? { nativeLinkReferent: nextRoot + "/src" } : {}),
      ...(r.context.skillPlacementTarget ? { skillPlacementTarget: nextTarget } : {}),
    },
  });
  const nextChecks = [
    next(publish, 24),
    next(selected, 28),
    next(compare, 30),
    next(verifiedLink, 32),
  ];
  const secondRename = {
    ...rename,
    targets: [nextRoot + ".axm-staging", nextRoot],
    unit: "next",
    closure: "next",
  };
  const anotherRoot = next(rootBefore, 26);
  const across = (events: FirstWorkRow[], mutations = [rename, secondRename]) =>
    observedSkillWork([...rootChecks, ...events], mutations).closure;
  const acrossUnits = across(nextChecks);
  expect(acrossUnits(rootAfter, anotherRoot, 26)).toBe(true);
  expect(acrossUnits(rootAfter, anotherRoot, 26)).toBe(false);
  for (const omitted of nextChecks)
    expect(across(nextChecks.filter((r) => r !== omitted))(rootAfter, anotherRoot, 26)).toBe(false);
  expect(across(nextChecks, [rename])(rootAfter, anotherRoot, 26)).toBe(false);
  expect(across(nextChecks)(rootAfter, anotherRoot, 29)).toBe(false);
  expect(
    across(nextChecks)(
      rootAfter,
      { ...anotherRoot, context: { ...anotherRoot.context, directoryReads: 2 } },
      26,
    ),
  ).toBe(false);
  const match = observedSkillWork(facts).closure;
  expect(match(before, after, 20)).toBe(true);
  expect(match(before, after, 20)).toBe(false);
  expect(match(selected, link, 21)).toBe(true);
  for (const missing of [publish, selected, compare, link]) {
    expect(
      observedSkillWork(facts.filter((item) => item !== missing)).closure(before, after, 20),
    ).toBe(false);
  }
  for (const changed of [
    { ...publish, context: { ...publish.context, skillPlacementTarget: parent + "/other" } },
    { ...link, result: "other link" },
    { ...link, context: { ...link.context, scope: 4 } },
    { ...link, context: { ...link.context, unit: "other" } },
    { ...link, context: { ...link.context, nativeStatus: "EACCES" } },
    { ...compare, ordinals: [22] },
  ]) {
    const old =
      changed.operation === "promises.stat"
        ? compare
        : changed.context.owner === publish.context.owner
          ? publish
          : link;
    expect(
      observedSkillWork(facts.map((item) => (item === old ? changed : item))).closure(
        before,
        after,
        20,
      ),
    ).toBe(false);
  }
  expect(
    observedSkillWork(facts).closure(
      { ...before, sources: ["<workspace>/"] },
      { ...after, sources: ["<workspace>/"] },
      20,
    ),
  ).toBe(false);
});

it("joins a rollback-source version recheck to the completed copy of that closure's exact claimed entry", () => {
  const target = "<workspace>/axm.lock";
  const before: FirstWorkContext = {
    snapshot: "s",
    snapshotClaim: "physical-claim",
    snapshotEntry: target,
    snapshotStage: "capture",
    contentGuard: "before",
    holder: true,
    unit: "u",
    closure: "c",
    port: 1,
    version: 0,
    nativeStatus: "success",
  };
  const after: FirstWorkContext = {
    ...before,
    snapshotStage: "copied",
    contentGuard: undefined,
    copiedEntry: target,
  };
  const accounting = (after: FirstWorkContext, extra = false) => {
    const recorder = makeFirstWorkRecorder(() => before);
    recorder.metadata("promises.stat", target, "", "native version", before);
    recorder.metadata("promises.stat", target, "", "native version", after);
    if (extra) recorder.metadata("promises.stat", target, "", "native version", after);
    return reconcileFirstWork(recorder.rows(), []);
  };
  const cause = "confirmed-the-native-file-version-after-its-exact-closure-backup-completed";
  expect(accounting(after).causes[cause]).toBe(1);
  expect(accounting(after, true).unresolvedCount).toBe(1);
  for (const altered of [
    { copiedEntry: undefined },
    { copiedEntry: "other" },
    { snapshot: "other" },
    { snapshotClaim: "other" },
    { port: 2 },
    { closure: "another" },
    { version: 1 },
    { holder: false },
    { nativeStatus: "ENOENT" },
  ])
    expect(accounting({ ...after, ...altered }).causes[cause]).toBeUndefined();
});

it("credits a batch base only against its own recorded lockfile copy and subsequent locked publication", () => {
  const file = "<workspace>/axm.lock";
  const context: FirstWorkContext = {
    holder: true,
    port: 1,
    versionSourcePort: 1,
    byteReads: 1,
    version: 0,
    unit: "u",
    closure: "c",
    mutationIndex: 0,
    nativeStatus: "success",
  };
  const copied: FirstWorkContext = {
    ...context,
    snapshot: "s",
    snapshotClaim: "claim",
    copiedEntry: file,
    snapshotEntry: file,
    savedFileAt: 1,
    savedEntry: file,
    snapshotStage: "copied",
  };
  const batch: FirstWorkContext = {
    ...context,
    acceptedBatchBase: "batch",
    versionProbe: "base",
    contentGuard: "before",
  };
  const observed = (operation: string, ordinal: number, c: FirstWorkContext): FirstWorkRow => ({
    kind: "metadata",
    operation,
    input: file,
    options: "",
    sources: [file],
    result: operation,
    count: 1,
    ordinals: [ordinal],
    context: c,
  });
  const stat = observed("stat", 2, copied),
    access = observed("access", 3, copied);
  const selected = observed("stat", 4, batch),
    readable = observed("access", 5, batch);
  const events = [stat, access, selected, readable];
  const rename = {
    operation: "rename",
    targets: [file + ".tmp.1", file],
    unit: "u",
    closure: "c",
    fileWriteLock: "mutex",
  };
  const check = materializationDocumentChecks(events, [rename]);
  const reason = "selected-the-current-accepted-package-base-after-preserving-the-rollback-copy";
  expect(check(stat, selected)).toBe(reason);
  expect(check(access, readable)).toBe(reason);
  expect(check(stat, selected)).toBeUndefined();
  for (const omitted of [access, readable])
    expect(
      materializationDocumentChecks(
        events.filter((e) => e !== omitted),
        [rename],
      )(stat, selected),
    ).toBeUndefined();
  for (const wrong of [
    { fileWriteLock: undefined },
    { closure: "other" },
    { targets: [file + ".tmp.1", file + ".other"] },
  ])
    expect(
      materializationDocumentChecks(events, [{ ...rename, ...wrong }])(stat, selected),
    ).toBeUndefined();
  for (const altered of [
    { acceptedBatchBase: undefined },
    { port: 2 },
    { mutationIndex: 1 },
    { holder: false },
  ])
    expect(
      materializationDocumentChecks(events, [rename])(stat, {
        ...selected,
        context: { ...batch, ...altered },
      }),
    ).toBeUndefined();
});

it("credits a second document identity only across the actual inverse store lookup and authorized publication", () => {
  const owner = { unit: "u", closure: "c" };
  const file = "<workspace>/axm.json",
    root = "<workspace>/",
    store = root + ".axm/projection-containers.json";
  const event = (
    at: number,
    operation: string,
    input: string,
    extra: Partial<FirstWorkContext> = {},
  ) => {
    const row: FirstWorkRow = {
      kind: "metadata",
      operation,
      input,
      sources: [input],
      options: "",
      result: input,
      ordinals: [at],
      count: 1,
      context: {
        ...owner,
        holder: true,
        port: 1,
        mutationIndex: 0,
        nativeStatus: "success",
        ...(input === file ? { lastFileRead: 2 } : {}),
        ...extra,
      },
    };
    return { ordinal: at, row };
  };
  const before = [
    event(1, "lstat", file),
    event(2, "promises.realpath", file),
    event(3, "stat", root),
  ];
  const probe = event(4, "lstat", store);
  const repeated = [
    event(5, "lstat", file),
    event(6, "promises.realpath", file),
    event(7, "stat", root),
  ];
  const lease = event(10, "lstat", file, {
    claimHold: { entry: file, read: 9 },
    snapshotEntry: file,
    snapshotClaim: "l",
    claimOperation: "l",
    claimRelation: "entry",
    claimStage: "admit",
    claimAcquired: true,
    entryKind: "file",
    lastFileRead: 8,
  });
  const rows = [...before, probe, ...repeated, lease];
  const bytes: NativePayloadWitness = {
    ...owner,
    target: file,
    holder: true,
    operation: "readFile",
    ordinal: 8,
    unexplained: false,
    outcome: "present",
    sequence: 0,
  };
  const stage = { ...owner, operation: "writeFile", targets: [file + ".tmp.x"] };
  const rename = { ...owner, operation: "rename", targets: [file + ".tmp.x", file] };
  const classify = (events = rows, selected = bytes, writes = [stage, rename]) => {
    const uses = documentReceiptSelections(events, new Map([[8, selected]]), writes);
    return before.map((e) => uses(e.row, e.ordinal + 4));
  };
  expect(classify()).toEqual([true, true, true]);
  for (const missing of [...before, probe, ...repeated, lease]) {
    expect(classify(rows.filter((item) => item !== missing))).toEqual([false, false, false]);
  }
  expect(classify([...before, event(4, "lstat", store, { port: 2 }), ...repeated, lease])).toEqual([
    false,
    false,
    false,
  ]);
  expect(classify(rows, { ...bytes, target: store })).toEqual([false, false, false]);
  expect(classify(rows, { ...bytes, unexplained: true })).toEqual([false, false, false]);
  expect(
    classify(rows, bytes, [stage, { ...rename, targets: [file + ".tmp.other", file] }]),
  ).toEqual([false, false, false]);
});

it("document publication requires a new physical lease on the rendered input and its own temp-file rename", () => {
  const target = "<workspace>/axm.json";
  const context: FirstWorkContext = {
    holder: true,
    unit: "u",
    closure: "c",
    transaction: 1,
    port: 2,
    versionSourcePort: 2,
    version: 0,
    byteReads: 2,
    nativeStatus: "success",
    mutationIndex: 0,
    lastFileRead: 8,
    contentGuard: "before",
    versionProbe: "base",
  };
  const record = (
    operation: string,
    at: number,
    extra: Partial<FirstWorkContext>,
  ): FirstWorkRow => ({
    kind: "metadata",
    operation,
    input: target,
    sources: [target],
    ordinals: [at],
    count: 1,
    options: "",
    result: operation,
    context: { ...context, ...extra },
  });
  const prior = record("stat", 1, {});
  const access = record("access", 2, {});
  const lease = record("lstat", 4, {
    claimAcquired: true,
    claimStage: "admit",
    claimRelation: "entry",
    entryKind: "file",
    snapshotClaim: "lease",
    snapshotEntry: target,
    claimOperation: "lease",
    claimHold: { entry: target, read: 3 },
  });
  const current = {
    snapshotEntry: target,
    snapshotStage: "recheck" as const,
    snapshotClaim: "lease",
    versionProbe: "again",
  };
  const checked = record("stat", 5, current),
    readable = record("access", 6, current);
  const measurements = [prior, access, lease, checked, readable];
  const temp = target + ".tmp.4";
  const stage = { operation: "writeFile", targets: [temp], unit: "u", closure: "c" };
  const rename = { operation: "rename", targets: [temp, target], unit: "u", closure: "c" };
  const writes = [stage, rename];
  const captured: NativePayloadWitness = {
    holder: true,
    unit: "u",
    closure: "c",
    outcome: "present",
    unexplained: false,
    operation: "readFile",
    target,
    ordinal: 8,
    sequence: 0,
  };
  const classify = (rows = measurements, changes = writes, read = captured) =>
    materializationDocumentChecks(rows, changes, new Map([[8, read]]))(prior, checked);
  expect(classify()).toBe(
    "rechecked-the-rendered-document-at-its-native-claim-before-atomic-publication",
  );
  for (const mismatch of [
    { target: temp },
    { fileLock: "other" },
    { unit: "other" },
    { sequence: 1 },
    { unexplained: true },
  ])
    expect(classify(measurements, writes, { ...captured, ...mismatch })).toBeUndefined();
  const outside = { ...prior, context: { ...prior.context, transaction: undefined } };
  const afterGrant = { ...checked, context: { ...checked.context, transaction: undefined } };
  expect(
    materializationDocumentChecks(
      [outside, access, lease, afterGrant, readable],
      writes,
      new Map([[8, captured]]),
    )(outside, afterGrant),
  ).toBe("rechecked-the-rendered-document-at-its-native-claim-before-atomic-publication");
  const laterRead = { ...lease, context: { ...lease.context, lastFileRead: 9 } };
  expect(classify([prior, access, laterRead, checked, readable])).toBeUndefined();
  for (const omitted of [access, lease, readable])
    expect(classify(measurements.filter((r) => r !== omitted))).toBeUndefined();
  for (const mismatch of [{ port: 3 }, { snapshotEntry: temp }, { transaction: 2 }]) {
    const otherLease = { ...lease, context: { ...lease.context, ...mismatch } };
    expect(classify([prior, access, otherLease, checked, readable])).toBeUndefined();
  }
  for (const altered of [
    { unit: "foreign" },
    { operation: "unlink" },
    { targets: [temp + ".other", target] },
  ]) {
    expect(classify(measurements, [stage, { ...rename, ...altered }])).toBeUndefined();
  }
});

it("requires a new live lease and its actual journal copy before crediting a rollback document check", () => {
  const file = "<workspace>/axm.json";
  const stage: FirstWorkContext = {
    holder: true,
    port: 1,
    nativeStatus: "success",
    version: 2,
    byteReads: 1,
    versionSourcePort: 1,
    unit: "install",
    closure: "owned",
    snapshot: "copy",
    snapshotEntry: file,
    savedEntry: file,
    snapshotClaim: "admission",
  };
  const observed = (op: string, ordinal: number, context: FirstWorkContext): FirstWorkRow => ({
    kind: "metadata",
    operation: op,
    input: file,
    options: "native",
    result: op + " result",
    sources: [file],
    context,
    count: 1,
    ordinals: [ordinal],
  });
  const previous = observed("stat", 1, {
    holder: true,
    scope: 1,
    port: 7,
    versionSourcePort: 1,
    boundPort: true,
    active: true,
    observations: true,
    version: 2,
    byteReads: 1,
    nativeStatus: "success",
    contentGuard: "after",
  });
  const lease = observed("lstat", 4, {
    ...stage,
    transaction: 8,
    claimAcquired: true,
    claimRelation: "entry",
    claimStage: "admit",
    claimOperation: "admission",
    entryKind: "file",
    capturedKind: "file",
    claimGrant: { entry: file, read: 2, published: 3 },
  });
  const capturing: FirstWorkContext = {
    ...stage,
    snapshotStage: "capture",
    contentGuard: "before",
    versionProbe: "request",
    documentUse: "rollback",
    documentClaim: "admission",
  };
  const saved: FirstWorkContext = { ...stage, snapshotStage: "copied", copiedEntry: file };
  const capture = observed("stat", 5, capturing);
  const companion = observed("access", 6, capturing);
  const copied = observed("stat", 7, saved);
  const readable = observed("access", 8, saved);
  const facts = [lease, capture, companion, copied, readable];
  const credits = (rows: FirstWorkRow[], prior = previous) =>
    claimedDocumentCopies(rows)(prior, capture, 5);
  expect(credits(facts)).toBe(true);
  expect(
    credits([
      {
        ...lease,
        context: { ...lease.context, claimGrant: undefined, claimHold: { entry: file, read: 3 } },
      },
      ...facts.slice(1),
    ]),
  ).toBe(true);
  for (const row of facts) expect(credits(facts.filter((item) => item !== row))).toBe(false);
  const changes: [FirstWorkRow, Partial<FirstWorkContext>][] = [
    [lease, { claimGrant: { entry: file, read: 3, published: 2 } }],
    [lease, { claimGrant: { entry: "another", read: 2, published: 3 } }],
    [lease, { capturedKind: "directory" }],
    [lease, { holder: false }],
    [lease, { claimOperation: "another" }],
    [companion, { versionProbe: "another" }],
    [copied, { copiedEntry: "other" }],
    [copied, { savedEntry: undefined }],
    [readable, { closure: "other" }],
    [copied, { versionSourcePort: 2 }],
  ];
  for (const [row, change] of changes)
    expect(
      credits(
        facts.map((item) =>
          item === row ? { ...item, context: { ...item.context, ...change } } : item,
        ),
      ),
    ).toBe(false);
  expect(credits([...facts, companion])).toBe(false);
  expect(credits(facts, { ...previous, ordinals: [3] })).toBe(false);
  expect(
    credits(facts, { ...previous, context: { ...previous.context, versionSourcePort: 4 } }),
  ).toBe(false);
  expect(
    credits(facts.map((item) => (item === copied ? { ...item, result: "replacement" } : item))),
  ).toBe(false);
});

it("requires a saved rollback map and the same Skill's native acquisition to justify a first source selection", () => {
  const file = "<workspace>/axm.lock";
  const base: FirstWorkContext = {
    holder: true,
    port: 1,
    version: 0,
    byteReads: 1,
    versionSourcePort: 1,
    unit: "skill",
    closure: "unit",
    nativeStatus: "success",
  };
  const copied: FirstWorkContext = {
    ...base,
    snapshot: "copy",
    snapshotClaim: "claim",
    snapshotStage: "copied",
    copiedEntry: file,
    snapshotEntry: file,
  };
  const prepare: FirstWorkContext = {
    ...base,
    scope: 2,
    documentUse: "prepare",
    contentGuard: "before",
    versionProbe: "select",
    skillReader: "manager",
  };
  const run = (
    from: FirstWorkContext,
    to: FirstWorkContext,
    published?: string,
    guards = ["stat", "access"],
  ) => {
    const recorder = makeFirstWorkRecorder(() => base);
    recorder.material(file, "accepted lockfile");
    for (const op of guards) recorder.metadata(op, file, "", "native", from);
    for (const op of ["stat", "access"]) recorder.metadata(op, file, "", "native", to);
    if (published)
      recorder.metadata("stat", "<workspace>/other", "", "native", {
        ...base,
        publishedSkill: published,
      });
    return reconcileFirstWork(recorder.rows(), []).causes[
      "selected-current-skill-source-after-its-closure-preserved-the-rollback-file"
    ];
  };
  expect(run(copied, prepare, "manager")).toBe(2);
  expect(run(copied, prepare, "other")).toBeUndefined();
  expect(run(copied, prepare)).toBeUndefined();
  expect(run({ ...copied, copiedEntry: "other" }, prepare, "manager")).toBeUndefined();
  expect(run(copied, { ...prepare, versionSourcePort: 2 }, "manager")).toBeUndefined();
  expect(run(copied, { ...prepare, closure: "another" }, "manager")).toBeUndefined();
  expect(run(copied, prepare, "manager", ["stat"])).toBeUndefined();
});

it("only a lease whose published table gained the exact target can justify its first subsequent path check", () => {
  const root = "/fixture",
    entry = "<workspace>/native/output",
    target = root + "/native/output";
  const table = root + "/.axm-runtime/physical-boundaries/active.json";
  const token = randomUUID();
  const stage = table.replace("active.json", token + ".tmp");
  const image = (targets: readonly string[], owner = root) =>
    JSON.stringify([{ token, owner, targets }]);
  const run = (
    initial = image([]),
    published = image([target]),
    path = stage,
    repeated = false,
    late = false,
  ) => {
    const base: FirstWorkContext = { holder: true, transaction: 1 };
    const work = makeFirstWorkRecorder(() => base),
      grants = observeNativeClaimGrants(work.markBoundary);
    const input = "<workspace>/native";
    const lookup = () => work.metadata("lstat", input, "no-follow", "directory", base);
    if (!late) lookup();
    grants.read("claim", table, initial);
    grants.published("claim", path, table, published, target, entry);
    if (late) lookup();
    const admit = () =>
      work.metadata("lstat", input, "no-follow", "directory", {
        ...base,
        claimStage: "admit",
        claimOperation: "claim",
        claimAcquired: true,
        claimRelation: "ancestor",
        claimGrant: grants.grant("claim"),
      });
    admit();
    if (repeated) admit();
    return reconcileFirstWork(work.rows(), []).causes[
      "checked-the-current-route-after-its-physical-lease-gained-this-target"
    ];
  };
  expect(run()).toBe(1);
  expect(run(image([target]))).toBeUndefined();
  expect(run(image([]), image([target], "/other"))).toBeUndefined();
  expect(run(image([]), image([target + "-other"]))).toBeUndefined();
  expect(run(undefined, undefined, stage + ".other")).toBeUndefined();
  expect(run(undefined, undefined, undefined, true)).toBe(1);
  expect(run(undefined, undefined, undefined, false, true)).toBeUndefined();
});

it("the settings writer reselects its physical patch base once for its own logical change", () => {
  const run = (patch: Partial<FirstWorkContext> = {}, paired = true) => {
    const base: FirstWorkContext = {
      holder: true,
      transaction: 4,
      port: 1,
      versionSourcePort: 1,
      unit: "unit",
      closure: "held",
      contentGuard: "before",
      nativeStatus: "success",
      version: 0,
    };
    const file = "<workspace>/axm.json",
      work = makeFirstWorkRecorder(() => base);
    work.material(file, "current");
    for (const stage of ["selected", "patch"] as const) {
      const context = {
        ...base,
        versionProbe: stage,
        settingsMutation: { owner: "edit", stage },
        ...(stage === "patch" ? patch : {}),
      };
      work.metadata("promises.stat", file, "bigint", "same", context);
      if (paired || stage === "selected")
        work.metadata("promises.access", file, "4", "readable", context);
    }
    return reconcileFirstWork(work.rows(), []).causes[
      "confirmed-the-current-settings-patch-base-after-selecting-its-logical-edit"
    ];
  };
  expect(run()).toBe(2);
  expect(run({ settingsMutation: { owner: "other", stage: "patch" } })).toBeUndefined();
  expect(run({ transaction: 2 })).toBeUndefined();
  expect(run({ versionSourcePort: 9 })).toBeUndefined();
  expect(run({}, false)).toBeUndefined();
});

it("a settled Hook needs independently reread canonical bytes and the same native consumer across its two candidate gates", () => {
  let at: FirstWorkContext = { holder: true, scope: 1, treeOperand: "accepted" };
  const work = makeFirstWorkRecorder(() => at);
  const target = "<workspace>/hooks/sample/hook.json";
  const file = (n: number) => {
    const bytes = Buffer.from("actual");
    work.material(target, bytes, n);
    const hash = createHash("sha256");
    for (const part of ["frame", bytes]) {
      work.hashInput(hash, part, undefined);
      hash.update(part);
    }
    work.digest(hash, hash.digest("hex"), "hex");
  };
  file(2);
  at = { ...at, scope: 2 };
  file(4);
  const first = { id: "admit", candidate: "A", name: "axm.candidate.admission" };
  const last = { id: "verify", candidate: "A", name: "axm.verify.configured-agent-outcomes" };
  const payload = (ordinal: number, name: string, gate: typeof first, phase: number) => ({
    ordinal,
    target: name,
    scope: { id: phase },
    holder: true,
    operation: "readFile",
    outcome: "present",
    unexplained: false,
    materialGate: gate,
  });
  const native = "<workspace>/.agent/settings.json";
  const a = payload(2, target, first, 1),
    b = payload(4, target, last, 2);
  const consumerA = payload(1, native, first, 1),
    consumerB = payload(5, native, last, 2);
  const evaluate = (reads: (typeof a)[]) => reconcileFirstWork(work.rows(), [], reads);
  expect(
    evaluate([consumerA, a, b, consumerB]).causes[
      "verified-the-current-Hook-package-and-its-native-consumer-after-candidate-admission"
    ],
  ).toBe(1);
  for (const incomplete of [
    [a, b, consumerB],
    [consumerA, a, b],
    [consumerA, a, { ...b, materialGate: { ...last, candidate: "B" } }, consumerB],
    [consumerA, a, b, { ...consumerB, target: native + ".other" }],
    [consumerA, a, b, { ...consumerB, outcome: "failure" }],
    [consumerA, a, { ...b, scope: { id: 1 } }, consumerB],
    [consumerA, a, { ...b, materialGate: first }, consumerB],
  ])
    expect(evaluate(incomplete).unresolvedCount).toBe(1);
});

it("a final tree check follows only a settled output of the same package that the native consumer reopens", () => {
  const root = "<workspace>/accepted",
    selected = root + "/mcp.json",
    target = "<workspace>/.mcp.json";
  let at: FirstWorkContext = {
    holder: true,
    unit: "pkg",
    closure: "pkg",
    treeOperand: "native",
    mutationIndex: 0,
    scope: 1,
  };
  const record = makeFirstWorkRecorder(() => at);
  const frame = (n: number) => {
    const value = Buffer.from("current");
    record.material(selected, value, n);
    const hash = createHash("sha256");
    for (const p of ["frame", value]) {
      record.hashInput(hash, p, undefined);
      hash.update(p);
    }
    record.digest(hash, hash.digest("hex"), "hex");
  };
  frame(1);
  at = {
    holder: true,
    scope: 2,
    candidate: "verified",
    freshBoundary: "verification",
    treeOperand: "native",
    mutationIndex: 1,
  };
  frame(2);
  const gate = {
    name: "axm.verify.configured-agent-outcomes",
    candidate: "verified",
    id: "verify",
  };
  const earlier = {
    ordinal: 1,
    target: selected,
    scope: { id: 1 },
    holder: true,
    unit: "pkg",
    closure: "pkg",
    operation: "readFile",
    outcome: "present",
    unexplained: false,
  };
  const final = {
    ordinal: 2,
    target: selected,
    scope: { id: 2 },
    holder: true,
    materialGate: gate,
    operation: "readFile",
    outcome: "present",
    unexplained: false,
  };
  const consumer = { ...final, ordinal: 3, target };
  const publish = { targets: [target], operation: "writeFile", unit: "pkg", closure: "pkg" };
  const rows = record.rows();
  const cause = "verified-the-current-package-and-the-native-output-published-by-its-unit";
  const run = (writes: (typeof publish)[], reads: Array<typeof earlier | typeof final>) =>
    reconcileFirstWork(rows, writes, reads);
  expect(run([publish], [earlier, final, consumer]).causes[cause]).toBe(1);
  for (const result of [
    run([], [earlier, final, consumer]),
    run([{ ...publish, unit: "foreign" }], [earlier, final, consumer]),
    run([{ ...publish, targets: ["<workspace>/.mcp.other"] }], [earlier, final, consumer]),
    run([publish], [earlier, final]),
    run(
      [publish],
      [earlier, final, { ...consumer, materialGate: { ...gate, id: "another validation" } }],
    ),
    run([publish], [earlier, { ...final, outcome: "missing" }, consumer]),
  ])
    expect(result.unresolvedCount).toBe(1);
});

it("a held package digest needs the complete new tree after both physical documents of the same candidate admission", () => {
  const root = "<workspace>/accepted/package";
  const body = root + "/body";
  const unit = "accepted unit";
  let context: FirstWorkContext = { holder: false, scope: 1, active: true, treeOperand: "inode" };
  const recorder = makeFirstWorkRecorder(() => context);
  const digest = (ordinal: number) => {
    const bytes = Buffer.from("selected bytes");
    recorder.material(body, bytes, ordinal);
    const hash = createHash("sha256");
    for (const part of ["frame", bytes]) {
      recorder.hashInput(hash, part, undefined);
      hash.update(part);
    }
    recorder.digest(hash, hash.digest("hex"), "hex");
  };
  digest(2);
  context = { ...context, holder: true, scope: 3, unit, closure: unit };
  digest(6);
  const listing = {
    ordinal: 1,
    target: root,
    operation: "readdir",
    holder: false,
    treeRoot: true,
    treeOperand: "inode",
    scope: { id: 1 },
    outcome: "present",
    unexplained: false,
  };
  const file = {
    ...listing,
    ordinal: 2,
    target: body,
    treeRoot: false,
    operation: "readFile",
    cause: "stable observations",
  };
  const settings = {
    ordinal: 3,
    target: "<workspace>/axm.json",
    operation: "readFile",
    holder: true,
    admission: "admit",
    outcome: "present",
    cause: "axm.candidate.admission",
    unexplained: false,
  };
  const lock = { ...settings, ordinal: 4, target: "<workspace>/axm.lock" };
  const gate = { holder: true, scope: { id: 3 }, unit, closure: unit };
  const heldDir = { ...listing, ...gate, ordinal: 5 };
  const heldFile = { ...file, ...gate, ordinal: 6 };
  const inputs = [listing, file, settings, lock, heldDir, heldFile];
  const check = (evidence: typeof inputs) => reconcileFirstWork(recorder.rows(), [], evidence);
  const cause = "reselected-the-complete-canonical-tree-after-workspace-candidate-admission";
  expect(check(inputs).causes[cause]).toBe(1);
  for (const wrong of [
    [listing, file, settings, heldDir, heldFile],
    [listing, file, settings, { ...lock, admission: "second candidate" }, heldDir, heldFile],
    [listing, file, { ...settings, unexplained: true }, lock, heldDir, heldFile],
    [listing, file, settings, { ...lock, ordinal: 7 }, heldDir, heldFile],
    [listing, file, settings, lock, { ...heldDir, ordinal: 0 }, heldFile],
    [listing, file, settings, lock, heldDir, { ...heldFile, unit: "other unit" }],
    [listing, file, settings, lock, heldDir, { ...heldFile, outcome: "failure" }],
  ])
    expect(check(wrong).unresolvedCount).toBe(1);
  const original = recorder.rows().find((r) => r.context.scope === 1);
  const held = recorder.rows().find((r) => r.context.scope === 3);
  if (!original || !held) throw new Error("Expected both package digests");
  const manifest = root + "/manifest.json";
  const firstManifest = { ...file, ordinal: 3, target: manifest };
  const heldManifest = { ...heldFile, ordinal: 11, target: manifest, scope: { id: 2 } };
  const earlier = {
    ...original,
    sources: [manifest, body],
    context: { ...original.context, sourceReads: [3, 4], selectedThrough: 4 },
  };
  const current = {
    ...held,
    sources: [manifest, body],
    context: { ...held.context, sourceReads: [11, 12], selectedThrough: 12 },
  };
  const observed = new Map(
    [...inputs.map((r) => ({ ...r, ordinal: 2 * r.ordinal })), firstManifest, heldManifest].map(
      (r) => [r.ordinal, r],
    ),
  );
  const confirmations = ["promises.stat", "promises.access"].flatMap((operation) =>
    [2, 3].map((scope): FirstWorkRow => ({
      kind: "metadata",
      operation,
      input: manifest,
      sources: [manifest],
      options: "native",
      result: operation + "-unchanged",
      context: {
        holder: true,
        unit,
        closure: unit,
        scope,
        nativeStatus: "success",
        versionSourcePort: 4,
        owner: scope === 2 ? "axm.content.version-after-read" : "axm.content.version-before-read",
      },
      count: 1,
      ordinals: [scope * 3],
    })),
  );
  const confirmed = (native: FirstWorkRow[]) =>
    matchedDerivedInput(earlier, current, observed, { native, ordinal: 12 });
  expect(confirmed(confirmations)).toBe(cause);
  expect(confirmed(confirmations.slice(1))).toBeUndefined();
  expect(
    confirmed(confirmations.map((r) => (r.context.scope === 2 ? { ...r, result: "replaced" } : r))),
  ).toBeUndefined();
  expect(
    confirmed(
      confirmations.map((r) =>
        r.context.scope === 3 ? { ...r, context: { ...r.context, versionSourcePort: 5 } } : r,
      ),
    ),
  ).toBeUndefined();
});

it("counts a streamed package comparison once per selected directory and verified native file set", () => {
  let context: FirstWorkContext = { holder: true };
  const work = makeFirstWorkRecorder(() => context);
  const digest = (dir: string, base: number, scope: number) => {
    context = { holder: true, active: true, scope, treeOperand: dir };
    const input = Buffer.from("same");
    work.material(dir + "/body", input, base + 1);
    const sha = createHash("sha256");
    for (const part of ["frame", input]) {
      work.hashInput(sha, part, undefined);
      sha.update(part);
    }
    work.digest(sha, sha.digest("hex"), "hex");
  };
  const native = (dir: string, base: number, scope: number) => [
    {
      ordinal: base,
      target: dir,
      operation: "readdir",
      treeOperand: dir,
      treeRoot: true,
      holder: true,
      scope: { id: scope },
      unexplained: false,
      outcome: "present",
    },
    {
      ordinal: base + 1,
      target: dir + "/body",
      operation: "readFile",
      treeOperand: dir,
      treeRoot: false,
      holder: true,
      scope: { id: scope },
      unexplained: false,
      outcome: "present",
    },
  ];
  digest("one", 1, 1);
  digest("two", 5, 2);
  const reads = [...native("one", 1, 1), ...native("two", 5, 2)];
  const cause = "framed-independent-selected-physical-trees";
  const evaluate = (observed: typeof reads) => reconcileFirstWork(work.rows(), [], observed);
  expect(evaluate(reads).causes[cause]).toBe(1);
  for (const wrong of [
    reads.filter((r) => r.ordinal !== 5),
    reads.map((r) => (r.ordinal === 6 ? { ...r, treeOperand: "one" } : r)),
    reads.map((r) => (r.ordinal === 6 ? { ...r, unexplained: true } : r)),
    reads.map((r) => (r.ordinal === 5 ? { ...r, outcome: "missing" } : r)),
    reads.map((r) => (r.ordinal === 6 ? { ...r, scope: { id: 1 } } : r)),
  ])
    expect(evaluate(wrong).unresolvedCount).toBe(1);
  digest("one", 10, 3);
  expect(evaluate([...reads, ...native("one", 10, 3)]).unresolvedCount).toBe(1);
});

it("a second package hash consumes exactly its own freshly streamed physical tree digest", () => {
  let at: FirstWorkContext = { holder: false };
  const record = makeFirstWorkRecorder(() => at);
  const stream = (tree: string, base: number, scope: number) => {
    at = { holder: false, active: true, scope, treeOperand: tree, port: 1 };
    const bytes = Buffer.from("selected");
    record.material(tree + "/body", bytes, base + 1);
    const inner = createHash("sha256");
    for (const input of ["framing", bytes]) {
      record.hashInput(inner, input, undefined);
      inner.update(input);
    }
    const hex = inner.digest("hex");
    record.digest(inner, hex, "hex");
    const outer = createHash("sha256");
    record.hashInput(outer, hex, undefined);
    record.digest(outer, outer.update(hex).digest("hex"), "hex");
    return [
      {
        ordinal: base,
        target: tree,
        operation: "readdir",
        treeOperand: tree,
        treeRoot: true,
        holder: false,
        scope: { id: scope },
        outcome: "present",
        unexplained: false,
      },
      {
        ordinal: base + 1,
        target: tree + "/body",
        operation: "readFile",
        treeOperand: tree,
        holder: false,
        scope: { id: scope },
        outcome: "present",
        unexplained: false,
      },
    ];
  };
  const sources = [...stream("stage", 1, 1), ...stream("published", 5, 2)];
  const proof = reconcileFirstWork(record.rows(), [], sources);
  const cause = "framed-independent-selected-physical-trees";
  expect(proof.causes[cause]).toBe(2);
  expect(proof.unresolvedCount).toBe(0);
  for (const changed of [
    { framedDigest: undefined },
    { framedDigest: 0 },
    { port: 2 },
    { mutationIndex: 2 },
    { treeOperand: "stage" },
  ]) {
    const invalid = record
      .rows()
      .map((r) =>
        r.context.scope === 2 && r.context.framedDigest !== undefined
          ? { ...r, context: { ...r.context, ...changed } }
          : r,
      );
    expect(reconcileFirstWork(invalid, [], sources).unresolvedCount).toBe(1);
  }
  const repeated = [...sources, ...stream("stage", 9, 3)];
  expect(reconcileFirstWork(record.rows(), [], repeated).unresolvedCount).toBe(2);
});

it("requires matching directory versions around the two actual absent markers on the selected port", () => {
  const directory = "<workspace>/native";
  const measure = (change: "none" | "duplicate" | "changed" | "foreign" | "other" | "present") => {
    const at: FirstWorkContext = {
      holder: true,
      port: 1,
      versionSourcePort: 1,
      nativeStatus: "success",
      markerCapture: "selected",
    };
    const work = makeFirstWorkRecorder(() => at);
    work.metadata("promises.stat", directory, "bigint", "A", at);
    work.metadata("lstat", directory + "/axm.json", "", "missing", {
      ...at,
      nativeStatus: "ENOENT",
    });
    const missing = { ...at, nativeStatus: change === "present" ? "success" : "ENOENT" };
    work.metadata(
      "lstat",
      directory + (change === "other" ? "/elsewhere" : "/.axm"),
      "",
      "missing",
      missing,
    );
    work.metadata("promises.stat", directory, "bigint", change === "changed" ? "B" : "A", {
      ...at,
      port: change === "foreign" ? 2 : 1,
    });
    if (change === "duplicate") work.metadata("promises.stat", directory, "bigint", "A", at);
    return reconcileFirstWork(work.rows(), []).causes[
      "confirmed-the-directory-version-after-both-workspace-markers-were-absent"
    ];
  };
  expect(measure("none")).toBe(1);
  for (const change of ["duplicate", "changed", "foreign", "other", "present"] as const)
    expect(measure(change)).toBeUndefined();
});

it("only the admitted, independently identified and still-empty mkdir can authorize a directory journal readback", () => {
  const temporary = mkdtempSync(join(tmpdir(), "axm-observed-directory-"));
  try {
    const directory = join(temporary, "new");
    mkdirSync(directory);
    const original = lstatSync(directory);
    const received = readdirSync(directory);
    renameSync(directory, directory + "-old");
    mkdirSync(directory);
    const replacement = lstatSync(directory);
    writeFileSync(join(directory, "foreign"), "other");
    const entry = "<workspace>/new";
    const at: FirstWorkContext = {
      unit: "u",
      closure: "c",
      holder: true,
      port: 2,
      transaction: 1,
      directoryCreation: "mkdir",
      mutationIndex: 1,
      directoryEntry: entry,
      nativeStatus: "success",
    };
    const selected = { ...at, directoryStage: "created" as const };
    const recorded = { ...at, directoryStage: "recorded" as const };
    const claim = {
      ...at,
      mutationIndex: 0,
      claimOperation: "a",
      claimStage: "admit" as const,
      claimRelation: "entry" as const,
      claimAcquired: true,
      directoryClaimTarget: entry,
    };
    const write = {
      operation: "mkdir",
      unit: "u",
      closure: "c",
      transaction: 1,
      directoryCreation: "mkdir",
      targets: [entry],
    };
    const witness = (
      now: typeof original,
      listing: string[],
      different: Partial<FirstWorkContext> = {},
    ) => {
      const recorder = observeDirectoryPublications();
      recorder.observe(selected, "lstat", entry, original, undefined);
      recorder.observe({ ...recorded, ...different }, "lstat", entry, now, undefined);
      recorder.observe(recorded, "readdir", entry, listing, undefined);
      return recorder.confirmed(recorded);
    };
    const interleaved = (version: number) => {
      const recorder = observeDirectoryPublications();
      const capture = { ...selected, version: 1 };
      const check = { ...recorded, version: 1 };
      recorder.observe(capture, "lstat", entry, original, undefined);
      recorder.observe(check, "lstat", entry, original, undefined);
      recorder.observe(
        { ...check, mutationIndex: 2, version },
        "readdir",
        entry,
        received,
        undefined,
      );
      return recorder.confirmed(check);
    };
    expect(interleaved(1)).toBe(true);
    expect(interleaved(2)).toBe(false);
    const good = witness(original, received);
    expect(good).toBe(true);
    expect(witness(replacement, received)).toBe(false);
    expect(witness(original, readdirSync(directory))).toBe(false);
    expect(witness(original, received, { port: 4 })).toBe(false);
    const measure = (state: Partial<FirstWorkContext>, held = claim, performed = write) => {
      const first = makeFirstWorkRecorder(() => at);
      first.metadata("lstat", entry, "", "not-found", held);
      first.metadata("lstat", entry, "", "same-inode", selected);
      const current = { ...recorded, emptyDirectoryPublication: good, ...state };
      first.metadata("lstat", entry, "", "same-inode", current);
      first.metadata("lstat", entry, "", "same-inode", current);
      return reconcileFirstWork(first.rows(), [performed]);
    };
    const cause = "confirmed-the-exclusively-created-empty-directory-before-journaling-it";
    expect(measure({}).causes[cause]).toBe(1);
    for (const invalid of [
      measure({ emptyDirectoryPublication: false }),
      measure({ port: 7 }),
      measure({ mutationIndex: 2 }),
      measure({ unit: "other" }),
      measure({}, { ...claim, claimAcquired: false }),
      measure({}, claim, { ...write, targets: [entry + "2"] }),
    ])
      expect(invalid.causes[cause]).toBeUndefined();
    const final: FirstWorkContext = {
      ...at,
      directoryCreation: undefined,
      directoryEntry: undefined,
      directoryVerification: { entry, id: "final" },
    };
    const confirmed = (info: typeof original, receipt: boolean, verify = final) => {
      const observed = observeDirectoryPublications();
      observed.observe(selected, "lstat", entry, original, undefined);
      observed.observe(recorded, "lstat", entry, original, undefined);
      if (receipt) observed.observe(recorded, "readdir", entry, received, undefined);
      observed.observe(verify, "lstat", entry, info, undefined);
      return observed.verified(verify);
    };
    expect(confirmed(replacement, true)).toBeUndefined();
    expect(confirmed(original, false)).toBeUndefined();
    expect(confirmed(original, true, { ...final, port: 4 })).toBeUndefined();
    const checked = confirmed(original, true);
    expect(checked).toBe("mkdir");
    const afterJournal = (
      verify: Partial<FirstWorkContext>,
      hasGrant = true,
      source = "<workspace>/",
    ) => {
      const first = makeFirstWorkRecorder(() => at);
      first.metadata("lstat", entry, "", "missing", {
        ...claim,
        claimGrant: hasGrant ? { entry, read: 0, published: 1 } : undefined,
      });
      first.metadata("lstat", entry, "", "actual", selected);
      first.metadata("promises.realpath", source, "", "same", selected);
      first.metadata("lstat", entry, "", "actual", {
        ...recorded,
        emptyDirectoryPublication: good,
      });
      const fresh = { ...final, verifiedDirectoryCreation: checked, ...verify };
      first.metadata("promises.realpath", source, "", "same", fresh);
      first.metadata("promises.realpath", source, "", "same", fresh);
      return reconcileFirstWork(first.rows(), [write]);
    };
    const verifiedCause =
      "revalidated-the-complete-created-route-after-its-empty-directory-entered-the-journal";
    expect(afterJournal({}).causes[verifiedCause]).toBe(1);
    for (const wrong of [
      afterJournal({}, false),
      afterJournal({ port: 7 }),
      afterJournal({ verifiedDirectoryCreation: undefined }),
      afterJournal({ mutationIndex: 2 }),
      afterJournal({ unit: "other" }),
      afterJournal({}, true, "<workspace>/unrelated"),
      afterJournal({ directoryVerification: { entry: entry + "other", id: "final" } }),
    ])
      expect(wrong.causes[verifiedCause]).toBeUndefined();

    const creationRoute = (
      fault?:
        | "foreign port"
        | "ungranted"
        | "present"
        | "late"
        | "other tree"
        | "no journal"
        | "wrong mkdir",
    ) => {
      const work = makeFirstWorkRecorder(() => at);
      const parent = fault === "other tree" ? "<workspace>/unrelated" : "<workspace>/";
      const probe = {
        ...at,
        directoryCreation: undefined,
        directoryEntry: undefined,
        mutationIndex: 0,
      };
      work.metadata("promises.stat", parent, "", "same", probe);
      const read = work.markBoundary(),
        published = work.markBoundary();
      work.metadata("lstat", entry, "", "leaf", {
        ...claim,
        nativeStatus: fault === "present" ? "success" : "ENOENT",
        claimGrant:
          fault === "ungranted"
            ? undefined
            : { entry, read, published: fault === "late" ? 999 : published },
      });
      const before = {
        ...at,
        port: fault === "foreign port" ? 5 : at.port,
        directoryStage: "admit" as const,
        mutationIndex: 0,
      };
      work.metadata("promises.stat", parent, "", "same", before);
      work.metadata("promises.stat", parent, "", "same", before);
      work.metadata("lstat", entry, "", "same-inode", selected);
      work.metadata("promises.stat", parent, "", "same", { ...selected, port: before.port });
      work.metadata("lstat", entry, "", "same-inode", {
        ...recorded,
        emptyDirectoryPublication: fault !== "no journal" && good,
      });
      return reconcileFirstWork(work.rows(), [
        fault === "wrong mkdir" ? { ...write, targets: [entry + "-other"] } : write,
      ]);
    };
    const admission = "authorized-the-child-route-after-its-native-grant-observed-the-absent-entry";
    const identity = "captured-the-new-directory-route-for-its-confirmed-empty-rollback-receipt";
    expect(creationRoute().causes[admission]).toBe(1);
    expect(creationRoute().causes[identity]).toBe(1);
    expect(creationRoute().unresolvedCount).toBeGreaterThan(0);
    for (const fault of [
      "foreign port",
      "ungranted",
      "present",
      "late",
      "other tree",
      "no journal",
      "wrong mkdir",
    ] as const) {
      expect(creationRoute(fault).causes[admission]).toBeUndefined();
      expect(creationRoute(fault).causes[identity]).toBeUndefined();
    }

    const childSelection = (
      fault?:
        | "other child"
        | "other port"
        | "missing grant"
        | "changed parent"
        | "same path"
        | "unrelated marker",
    ) => {
      const work = makeFirstWorkRecorder(() => at);
      const child = fault === "same path" ? entry : entry + "/new-package";
      const marker = fault === "unrelated marker" ? "<workspace>/unrelated/.axm" : entry + "/.axm";
      work.metadata("lstat", entry, "", "absent", {
        ...claim,
        claimGrant: { entry, read: 0, published: 1 },
      });
      work.metadata("lstat", entry, "", "actual", selected);
      work.metadata("lstat", entry, "", "actual", { ...recorded, emptyDirectoryPublication: good });
      work.metadata("lstat", marker, "", "absent", {
        ...final,
        nativeStatus: "ENOENT",
        verifiedDirectoryCreation:
          fault === "changed parent" ? confirmed(replacement, true) : checked,
      });
      const decision: FirstWorkContext = {
        holder: true,
        transaction: at.transaction,
        port: fault === "other port" ? 4 : at.port,
        unit: at.unit,
        closure: at.closure,
        mutationIndex: 1,
        claimOperation: "child-claim",
        snapshot: "child-snapshot",
        snapshotEntry: child,
        claimAcquired: true,
        claimStage: "select",
        claimRelation: "marker",
        nativeStatus: "ENOENT",
      };
      work.metadata("lstat", marker, "", "absent", decision);
      work.metadata("lstat", marker, "", "absent", decision);
      const grant = {
        entry: fault === "other child" ? entry + "/sibling" : child,
        read: work.markBoundary(),
        published: work.markBoundary(),
      };
      work.metadata("lstat", child, "", "absent", {
        ...decision,
        claimStage: "admit",
        claimRelation: "entry",
        claimGrant: fault === "missing grant" ? undefined : grant,
      });
      return reconcileFirstWork(work.rows(), [write]);
    };
    const beforeChildGrant = (
      fault?: "late journal" | "wrong child" | "no child mkdir" | "no nomination" | "other port",
    ) => {
      const work = makeFirstWorkRecorder(() => at);
      const parentGrant = { entry, read: work.markBoundary(), published: work.markBoundary() };
      work.metadata("lstat", entry, "", "absent", {
        ...claim,
        nativeStatus: "ENOENT",
        claimGrant: parentGrant,
      });
      const shared = "<workspace>/";
      work.metadata("promises.stat", shared, "", "same", selected);
      const recordedAt = work.markBoundary();
      work.metadata("lstat", entry, "", "inode", {
        ...recorded,
        emptyDirectoryPublication: good,
        directoryJournaledAt: fault === "late journal" ? 500 : recordedAt,
      });
      const child = entry + "/child";
      const next = {
        ...at,
        directoryEntry: child,
        directoryCreation: "child",
        mutationIndex: 1,
        port: fault === "other port" ? 99 : at.port,
      };
      if (fault !== "no nomination")
        work.metadata("lstat", child, "", "absent", { ...next, nativeStatus: "ENOENT" });
      work.metadata("promises.stat", shared, "", "same", next);
      work.metadata("promises.stat", shared, "", "same", next);
      const granted = {
        entry: fault === "wrong child" ? entry + "/other" : child,
        read: work.markBoundary(),
        published: work.markBoundary(),
      };
      work.metadata("lstat", child, "", "absent", {
        ...claim,
        ...next,
        nativeStatus: "ENOENT",
        claimGrant: granted,
        claimOperation: "claim-child",
        directoryClaimTarget: child,
      });
      work.metadata("lstat", child, "", "inode", {
        ...recorded,
        ...next,
        mutationIndex: 2,
        emptyDirectoryPublication: good,
      });
      return reconcileFirstWork(
        work.rows(),
        fault === "no child mkdir"
          ? [write]
          : [
              write,
              {
                ...write,
                directoryCreation: "child",
                targets: [child],
              },
            ],
      );
    };
    const childCause = "selected-the-separately-granted-child-after-verifying-its-created-parent";
    expect(beforeChildGrant().causes[childCause]).toBe(1);
    for (const fault of [
      "late journal",
      "wrong child",
      "no child mkdir",
      "no nomination",
      "other port",
    ] as const)
      expect(beforeChildGrant(fault).causes[childCause]).toBeUndefined();
    expect(childSelection().causes[childCause]).toBe(1);
    for (const fault of [
      "other child",
      "other port",
      "missing grant",
      "changed parent",
      "same path",
      "unrelated marker",
    ] as const)
      expect(childSelection(fault).causes[childCause]).toBeUndefined();
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
});

it("a retained lease reauthorizes only the exact closure preimage with two live, distinct native holders", () => {
  const entry = "<workspace>/config",
    target = "/public/config",
    owner = "/public/.axm";
  const token = "12345678-1234-1234-1234-123456789abc";
  const table = "/local/.axm-runtime/physical-boundaries/active.json";
  const measured = (
    fault?: "foreign lease" | "same mutex" | "unowned" | "no capture" | "wrong entry" | "extra",
  ) => {
    const work = makeFirstWorkRecorder(() => undefined);
    const grants = observeNativeClaimGrants(work.markBoundary);
    const at: FirstWorkContext = {
      holder: true,
      transaction: 1,
      unit: "unit",
      closure: "closure",
      nativeStatus: "success",
      port: 1,
    };
    work.metadata("lstat", entry, "", "file", at);
    grants.read(
      "claim",
      table,
      JSON.stringify([{ token, owner: fault === "unowned" ? "/other" : owner, targets: [target] }]),
    );
    grants.confirm("claim", target, entry, owner, 14, (file) => {
      const admission = file.includes("/admission/");
      return JSON.stringify({
        command: "physical-boundary-claims",
        pid: !admission && fault === "foreign lease" ? 12 : 14,
        candidateId: token,
        token: admission || fault === "same mutex" ? "mutex" : "lease",
      });
    });
    const verify: FirstWorkContext = {
      ...at,
      snapshot: "journal",
      snapshotEntry: entry,
      claimStage: "admit",
      claimAcquired: true,
      claimRelation: "entry",
      claimOperation: "claim",
      claimHold: grants.hold("claim"),
    };
    work.metadata("lstat", entry, "", "file", verify);
    if (fault === "extra") work.metadata("lstat", entry, "", "file", verify);
    if (fault !== "no capture")
      work.metadata("lstat", fault === "wrong entry" ? "<workspace>/other" : entry, "", "file", {
        ...at,
        snapshot: "journal",
        snapshotClaim: "claim",
        snapshotEntry: entry,
        snapshotStage: "capture",
        entryKind: "file",
        capturedKind: "file",
      });
    return reconcileFirstWork(work.rows(), []).causes[
      "readmitted-the-held-entry-before-capturing-its-own-closure-preimage"
    ];
  };
  expect(measured()).toBe(1);
  for (const fault of [
    "foreign lease",
    "same mutex",
    "unowned",
    "no capture",
    "wrong entry",
  ] as const)
    expect(measured(fault)).toBeUndefined();
  expect(measured("extra")).toBe(1);
});

it("a repeated native link census needs two real directory entries and a later matching native version bracket", () => {
  const directory = "<workspace>/.agent/skills";
  const file = directory + "/selected";
  const row = (
    input: string,
    operation: string,
    ordinal: number,
    context: Partial<FirstWorkContext>,
  ): FirstWorkRow => ({
    kind: "metadata",
    input,
    operation,
    ordinals: [ordinal],
    sources: [input],
    options: "physical operand",
    result: "physical result",
    count: 1,
    context: {
      holder: true,
      unit: "second",
      closure: "second",
      nativeStatus: "success",
      ...context,
    },
  });
  const first = row(file, "readlink", 4, {
    unit: "first",
    closure: "first",
    linkCensus: { stage: "first", id: "live" },
    listedNativeLink: true,
    nativeLinkReferent: "<workspace>/source",
  });
  const before = row(directory, "promises.stat", 9, {
    contentGuard: "before-list",
    directoryReads: 2,
  });
  const retained = row(file, "readlink", 13, {
    linkCensus: { stage: "capture", id: "stamped" },
    listedNativeLink: true,
    nativeLinkReferent: "<workspace>/source",
  });
  const after = row(directory, "promises.stat", 16, {
    contentGuard: "after-list",
    directoryReads: 3,
  });
  const check = (a = first, b = retained, start = before, end = after) =>
    observedSkillWork([a, start, b, end]).census(a, b, 13);
  expect(check()).toBe(true);
  expect(check({ ...first, context: { ...first.context, listedNativeLink: false } })).toBe(false);
  expect(
    check(first, { ...retained, context: { ...retained.context, listedNativeLink: false } }),
  ).toBe(false);
  expect(
    check(first, { ...retained, context: { ...retained.context, nativeLinkReferent: "changed" } }),
  ).toBe(false);
  expect(check(first, { ...retained, context: { ...retained.context, closure: "first" } })).toBe(
    false,
  );
  expect(check(first, retained, before, { ...after, result: "changed stamp" })).toBe(false);
  expect(
    check(first, retained, before, { ...after, context: { ...after.context, directoryReads: 2 } }),
  ).toBe(false);
  expect(check(first, retained, { ...before, input: directory + "-other" })).toBe(false);
  expect(check(first, retained, { ...before, ordinals: [14] })).toBe(false);
  expect(
    check(first, retained, { ...before, context: { ...before.context, nativeStatus: "EACCES" } }),
  ).toBe(false);
  const consume = observedSkillWork([first, before, retained, after]).census;
  expect(consume(first, retained, 13)).toBe(true);
  expect(consume(first, retained, 13)).toBe(false);
});

it("rechecks a missing authored child only once after its physically observed parent version changed", () => {
  const measured = (
    fault?: "stable" | "foreign" | "no access" | "already listed" | "nested" | "duplicate",
  ) => {
    const work = makeFirstWorkRecorder(() => undefined);
    const dir = "<workspace>/",
      child = dir + (fault === "nested" ? "rules/nested" : "rules");
    const selected: FirstWorkContext = {
      holder: false,
      port: 1,
      nativeStatus: "success",
      namespaceProbe: "before",
      layoutNamespace: "selected",
    };
    const observed: FirstWorkContext = {
      ...selected,
      port: 2,
      boundPort: true,
      scope: 1,
      active: true,
      observations: true,
      namespaceProbe: "after",
      layoutNamespace: "confirmed",
      namespaceSourcePort: fault === "foreign" ? 3 : 1,
    };
    const lookup: FirstWorkContext = {
      holder: false,
      nativeStatus: "ENOENT",
      owner: "Workspace.validateAuthoredRoot",
      port: 1,
    };
    work.metadata("promises.stat", dir, "bigint", "original", selected);
    work.metadata("promises.access", dir, "5", "allowed", selected);
    work.metadata("lstat", child, "", "missing", lookup);
    work.metadata(
      "promises.stat",
      dir,
      "bigint",
      fault === "stable" ? "original" : "changed",
      observed,
    );
    if (fault !== "no access") work.metadata("promises.access", dir, "5", "allowed", observed);
    if (fault === "already listed") work.listed(dir, observed);
    const after = {
      ...observed,
      ...lookup,
      port: 2,
      namespaceProbe: undefined,
      layoutNamespace: undefined,
    };
    work.metadata("lstat", child, "", "missing", after);
    if (fault === "duplicate") work.metadata("lstat", child, "", "missing", after);
    return reconcileFirstWork(work.rows(), []).causes[
      "checked-the-previously-absent-authored-entry-after-its-parent-namespace-changed"
    ];
  };
  expect(measured()).toBe(1);
  for (const fault of ["stable", "foreign", "no access", "already listed", "nested"] as const)
    expect(measured(fault)).toBeUndefined();
  expect(measured("duplicate")).toBe(1);
});

it("live Skill ownership needs the selected link status or two current directory link returns for a competing source", () => {
  const root = "<workspace>/";
  const dirs = [root + ".agent/skills", root + ".other/skills"];
  const competing = root + "outside/src";
  const make = (
    unit: string,
    ordinal: number,
    op: string,
    input: string,
    values: Partial<FirstWorkContext> = {},
  ): FirstWorkRow => ({
    kind: "metadata",
    operation: op,
    input,
    options: "local",
    result: "same",
    count: 1,
    sources: [input],
    ordinals: [ordinal],
    context: { holder: true, unit, closure: unit, nativeStatus: "success", ...values },
  });
  const first: FirstWorkRow[] = [],
    next: FirstWorkRow[] = [];
  for (const [i, dir] of dirs.entries()) {
    first.push(
      make("one", i * 5 + 1, "promises.stat", dir, {
        contentGuard: "before-list",
        directoryReads: 1,
      }),
      make("one", i * 5 + 2, "readlink", dir + "/outside", {
        linkCensus: { stage: "capture", id: dir },
        listedNativeLink: true,
        nativeLinkReferent: competing,
      }),
      make("one", i * 5 + 3, "promises.stat", dir, {
        contentGuard: "after-list",
        directoryReads: 2,
      }),
    );
    next.push(
      make("two", 30 + i, "promises.stat", dir, { contentGuard: "before-list", directoryReads: 2 }),
    );
  }
  const selected = dirs[0] + "/selected";
  const wanted = root + "wanted/src";
  const place = make("one", 12, "readlink", selected, {
    skillPlacementTarget: selected,
    nativeLinkReferent: wanted,
  });
  const census = make("one", 13, "readlink", selected, {
    linkCensus: { stage: "capture", id: "one" },
    listedNativeLink: true,
    nativeLinkReferent: wanted,
  });
  const stat = make("one", 14, "lstat", selected, {
    selectingSkillEntries: "finite",
    selectedEntryIsLink: true,
  });
  const chosen = make("one", 15, "readlink", selected, {
    selectingSkillEntries: "finite",
    nativeLinkReferent: wanted,
  });
  const previous = make("one", 19, "lstat", competing, {
    inspectedCompetingSkill: "owner-one",
    nativeStatus: "ENOENT",
  });
  const placedNext = make("two", 24, "readlink", selected, {
    skillPlacementTarget: selected,
    nativeLinkReferent: root + "another/src",
  });
  const current = make("two", 38, "lstat", competing, {
    inspectedCompetingSkill: "owner-two",
    nativeStatus: "ENOENT",
  });
  const rows = [...first, place, census, stat, chosen, previous, placedNext, ...next, current];
  const match = observedSkillWork(rows).selection;
  expect(match(census, chosen, 15)).toBe(
    "rechecked-the-selected-native-symlink-after-its-directory-entry-was-enumerated",
  );
  expect(match(previous, current, 38)).toBe(
    "inspected-the-shared-competing-native-source-for-a-different-materialized-skill",
  );
  expect(match(previous, current, 38)).toBeUndefined();
  for (const required of [...first, placedNext, ...next])
    expect(
      observedSkillWork(rows.filter((row) => row !== required)).selection(previous, current, 38),
    ).toBeUndefined();
  for (const required of [stat, place, chosen])
    expect(
      observedSkillWork(rows.filter((row) => row !== required)).selection(census, chosen, 15),
    ).toBeUndefined();
  const changed = rows.map((row) =>
    row === next[1] ? { ...row, result: "different directory stamp" } : row,
  );
  expect(observedSkillWork(changed).selection(previous, current, 38)).toBeUndefined();
  const differentOptions = rows.map((row) =>
    row === next[1] ? { ...row, options: "different stat options" } : row,
  );
  expect(observedSkillWork(differentOptions).selection(previous, current, 38)).toBeUndefined();

  const denied = { ...current, context: { ...current.context, nativeStatus: "EACCES" } };
  expect(
    observedSkillWork([...rows.filter((row) => row !== current), denied]).selection(
      previous,
      denied,
      38,
    ),
  ).toBeUndefined();
});

it("allocating a closed-over quarantine separates its original target selection from rename admission", () => {
  const parent = "<workspace>/vendor",
    target = parent + "/pkg",
    store = "<workspace>/.axm-retired-r1";
  const base: FirstWorkContext = {
    holder: true,
    port: 1,
    unit: "unit",
    closure: "owner",
    retirement: "r1",
    nativeStatus: "success",
    mutationIndex: 0,
  };
  const at = (
    ordinal: number,
    file: string,
    operation: string,
    details: Partial<FirstWorkContext>,
  ): FirstWorkRow => ({
    kind: "metadata",
    input: file,
    sources: [file],
    operation,
    options: "native",
    result: "same",
    count: 1,
    ordinals: [ordinal],
    context: { ...base, ...details },
  });
  const held = at(5, parent, "promises.stat", {
    claimStage: "admit",
    claimAcquired: true,
    claimOperation: "c1",
    snapshot: "protected",
    snapshotEntry: target,
    claimGrant: { entry: target, read: 3, published: 4 },
  });
  const snap = at(6, target, "lstat", {
    snapshotStage: "verify",
    snapshot: "protected",
    snapshotEntry: target,
    snapshotClaim: "c1",
    entryKind: "directory",
    capturedKind: "directory",
    savedEntry: target,
  });
  const select = at(7, parent, "promises.stat", {});
  const rename = at(8, parent, "promises.stat", { mutationIndex: 1 });
  const allocate = { operation: "mkdtemp", targets: [store], retirement: "r1" };
  const moved = {
    operation: "rename",
    targets: [target, store + "/entry"],
    unit: "unit",
    closure: "owner",
  };
  const events = [allocate, moved];
  const first = "selected-where-to-allocate-quarantine-after-protecting-the-original-entry";
  const last = "readmitted-the-original-route-after-allocating-its-actual-quarantine";
  const checker = retirementRouteChecks([held, snap, select, rename], events);
  expect(checker(held, select, 7)).toBe(first);
  expect(checker(held, select, 7)).toBeUndefined();
  expect(checker(select, rename, 8)).toBe(last);
  expect(checker(select, rename, 8)).toBeUndefined();
  for (const invalid of [
    [moved],
    [allocate],
    [moved, allocate],
    [allocate, { ...moved, targets: [target, store + "/other"] }],
    [allocate, { ...moved, closure: "other" }],
    [{ ...allocate, retirement: "other" }, moved],
    [allocate, moved, moved],
    [allocate, { ...moved, targets: ["<workspace>/unrelated/leaf", store + "/entry"] }],
  ]) {
    const altered = retirementRouteChecks([snap], invalid);
    expect(altered(held, select, 7)).toBeUndefined();
    expect(altered(select, rename, 8)).toBeUndefined();
  }
  for (const altered of [
    { ...snap, ordinals: [9] },
    { ...snap, context: { ...snap.context, savedEntry: undefined } },
    { ...snap, context: { ...snap.context, snapshotClaim: "other" } },
    { ...snap, context: { ...snap.context, port: 2 } },
    { ...snap, context: { ...snap.context, entryKind: "file" as const } },
  ])
    expect(retirementRouteChecks([altered], events)(held, select, 7)).toBeUndefined();
  expect(
    retirementRouteChecks([snap], events)(
      select,
      { ...rename, context: { ...rename.context, mutationIndex: 0 } },
      8,
    ),
  ).toBeUndefined();
  expect(
    retirementRouteChecks([snap], events)(
      select,
      { ...rename, context: { ...rename.context, mutationIndex: 2 } },
      8,
    ),
  ).toBeUndefined();
});

it("a repeated file check requires the original selection, native preimage, reviewed bytes and independent seal for that same input", () => {
  const file = "<workspace>/.claude/settings.json";
  const read = (
    ordinal: number,
    scope: number | undefined,
    stage?: string,
  ): NativePayloadWitness => ({
    operation: "readFile",
    target: file,
    ordinal,
    holder: false,
    outcome: "present",
    unexplained: false,
    ...(scope === undefined ? {} : { scope: { id: scope } }),
    ...(stage ? { materialReview: { owner: "prepare", stage } } : {}),
  });
  const first = read(1, 3),
    pre = read(6, undefined, "axm.candidate.review-preimage");
  const during = read(11, 4, "executionExposureRisks"),
    final = read(15, undefined, "axm.candidate.seal");
  const inputs = [first, pre, during, final];
  const prior: FirstWorkRow = {
    kind: "metadata",
    operation: "lstat",
    input: file,
    sources: [file],
    options: "selected path",
    result: "regular",
    count: 1,
    context: {
      active: true,
      observations: true,
      holder: false,
      scope: 3,
      byteReads: 0,
      nativeStatus: "success",
    },
  };
  const current: FirstWorkRow = {
    ...prior,
    context: { ...prior.context, scope: 4, byteReads: 2, freshBoundary: "live-source" },
  };
  const classify = reviewedFileSelections(inputs);
  expect(classify(prior, current)).toBe(true);
  expect(classify(prior, current)).toBe(false);
  for (const required of inputs)
    expect(reviewedFileSelections(inputs.filter((r) => r !== required))(prior, current)).toBe(
      false,
    );
  for (const replacement of [
    { ...during, target: file + ".other" },
    { ...during, outcome: "missing" },
    { ...during, unexplained: true },
    { ...during, scope: { id: 3 } },
    { ...during, holder: true },
    { ...during, ordinal: 16 },
    { ...during, materialReview: { owner: "another selection", stage: "executionExposureRisks" } },
    { ...during, materialReview: { owner: "prepare", stage: "axm.candidate.seal" } },
  ])
    expect(reviewedFileSelections([first, pre, replacement, final])(prior, current)).toBe(false);
  for (const wrong of [
    { ...current, input: file + ".other" },
    { ...current, result: "absent" },
    { ...current, options: "other port" },
    { ...current, context: { ...current.context, byteReads: 4 } },
    { ...current, context: { ...current.context, scope: 5 } },
    { ...current, context: { ...current.context, freshBoundary: "verification" } },
  ])
    expect(reviewedFileSelections(inputs)(prior, wrong)).toBe(false);
});

it("only the scratch directories carrying the same native lock grant justify their before and after checks", () => {
  const workspace = realpathSync(mkdtempSync(join(tmpdir(), "axm-transition-")));
  try {
    const witness = observeLockDirectoryGrants(workspace);
    const runtime = join(workspace, ".axm"),
      scratch = join(runtime, "tmp");
    mkdirSync(scratch, { recursive: true });
    witness.created("attempt", "first", runtime);
    witness.created("attempt", "second", scratch);
    renameSync(scratch, scratch + "-original");
    mkdirSync(join(scratch, "workspace-transition.lock"), { recursive: true });
    const bytes = Buffer.from(JSON.stringify({ pid: process.pid, token: "1".repeat(32) }));
    writeFileSync(witness.holder, bytes);
    witness.stamped("other", witness.holder, bytes);
    witness.stamped("attempt", witness.holder, Buffer.from("different"));
    expect(witness.grantFor("first")).toBeUndefined();
    witness.stamped("attempt", witness.holder, bytes);
    expect(witness.grantFor("first")).toBe("attempt");
    expect(witness.grantFor("second")).toBeUndefined();

    const dir = "<workspace>/.axm",
      file = "<workspace>/";
    const mutation = {
      operation: "mkdir",
      targets: [dir],
      directoryCreation: "first",
      lockTransition: "attempt",
    };
    const admitted: FirstWorkContext = {
      holder: false,
      port: 1,
      lockTransition: "attempt",
      directoryCreation: "first",
      directoryStage: "admit",
      directoryEntry: dir,
      mutationIndex: 0,
      nativeStatus: "success",
    };
    const created: FirstWorkContext = { ...admitted, directoryStage: "created", mutationIndex: 1 };
    const cause = "checked-the-created-lock-directory-used-by-the-same-native-holder";
    const measure = (
      contexts: FirstWorkContext[],
      write: {
        operation: string;
        targets: string[];
        directoryCreation?: string | undefined;
        lockTransition?: string | undefined;
      } = mutation,
      source = file,
    ) => {
      const recorder = makeFirstWorkRecorder(() => admitted);
      for (const state of contexts) recorder.metadata("lstat", source, "", "same", state);
      return reconcileFirstWork(recorder.rows(), [write]);
    };
    expect(measure([admitted, created, created]).causes[cause]).toBe(1);
    expect(measure([admitted, created, created]).unresolvedCount).toBe(1);
    for (const missing of [
      { ...mutation, lockTransition: undefined },
      { ...mutation, targets: ["<workspace>/other"] },
      { ...mutation, operation: "rename" },
      { ...mutation, directoryCreation: undefined },
    ])
      expect(measure([admitted, created], missing).causes[cause]).toBeUndefined();
    for (const outside of [
      { ...created, port: 2 },
      { ...created, mutationIndex: 3 },
      { ...created, lockTransition: "different" },
      { ...created, holder: true },
      { ...created, directoryStage: "admit" as const },
    ])
      expect(measure([admitted, outside]).causes[cause]).toBeUndefined();
    expect(
      measure([admitted, created], mutation, "<workspace>/else").causes[cause],
    ).toBeUndefined();
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});

it("requires a confirmed native file copy and independent raw inputs for a rollback digest decision", () => {
  const file = "<workspace>/.mcp.json";
  const closure = "materialization";
  const projected = {
    holder: false,
    scope: 1,
    active: true,
    observations: true,
    nativeClaims: 0,
    contentHashCaller: "packages/core/workspace-kernel/src/projection/whole-file-decision.ts:36:9",
  };
  const capture = {
    holder: true,
    unit: closure,
    closure,
    port: 1,
    nativeClaims: 2,
    snapshot: "first",
    snapshotEntry: file,
    snapshotClaim: "first-claim",
    snapshotStage: "capture" as const,
    savedFileAt: 20,
    savedEntry: file,
  };
  const recheck = {
    holder: true,
    unit: closure,
    closure,
    port: 1,
    nativeClaims: 3,
    snapshot: "second",
    snapshotEntry: file,
    snapshotClaim: "next-claim",
    snapshotStage: "recheck" as const,
    fileLock: "lock",
  };
  const firstBackup =
    "live publication axm.publish.capture-rollback-preimage in axm.publish.snapshot";
  const locked = "axm.publish.read-locked-mcp-config";
  const firstLocked = "read the claimed native file under its exclusive lock";
  const run = (
    a: FirstWorkContext,
    b: FirstWorkContext,
    first: string,
    second: string,
    extra: Partial<NativePayloadWitness> = {},
    copies = 1,
  ) => {
    const row = (context: FirstWorkContext, sourceRead: number, order: number): FirstWorkRow => ({
      kind: "hash",
      operation: "Hash.digest",
      options: "sha256",
      input: "bytes",
      result: "digest",
      sources: [file],
      context: { ...context, sourceRead },
      ordinals: [order],
      count: copies,
    });
    const raw = (ordinal: number, c: FirstWorkContext, cause: string): NativePayloadWitness => ({
      target: file,
      operation: "promises.readFile",
      outcome: "present",
      ordinal,
      scope: c.scope === undefined ? undefined : { id: c.scope },
      unit: c.unit,
      closure: c.closure,
      holder: c.holder,
      unexplained: false,
      cause,
    });
    const prior = row(a, 7, 10),
      next = row(b, 9, 25);
    return matchedDerivedInput(
      prior,
      next,
      new Map([
        [7, raw(7, a, first)],
        [9, { ...raw(9, b, second), ...extra }],
      ]),
    );
  };
  const initial = { ...capture, savedFileAt: 29, fileLock: "lock" };
  const earlier = "stable observations";
  expect(run(projected, initial, earlier, firstLocked)).toBe(
    "independently-hashed-the-locked-rollback-copy-after-an-unlocked-output-comparison",
  );
  expect(run(capture, recheck, firstBackup, locked)).toBe(
    "rechecked-the-original-native-rollback-copy-against-the-current-locked-file",
  );
  for (const altered of [
    { savedFileAt: undefined },
    { savedFileAt: 19 },
    { savedEntry: "<workspace>/other" },
    { nativeClaims: 0 },
    { fileLock: undefined },
    { snapshotEntry: undefined },
  ])
    expect(run(projected, { ...initial, ...altered }, earlier, firstLocked)).toBeUndefined();
  for (const altered of [
    { port: 7 },
    { nativeClaims: 2 },
    { snapshot: capture.snapshot },
    { snapshotClaim: capture.snapshotClaim },
    { closure: "another" },
  ])
    expect(run(capture, { ...recheck, ...altered }, firstBackup, locked)).toBeUndefined();
  for (const altered of [
    { target: "<workspace>/other" },
    { outcome: "denied" },
    { unexplained: true },
    { ordinal: 7 },
    { holder: false },
    { operation: "promises.stat" },
  ])
    expect(run(capture, recheck, firstBackup, locked, altered)).toBeUndefined();
  expect(run({ ...capture, savedFileAt: 25 }, recheck, firstBackup, locked)).toBeUndefined();
  expect(run(capture, recheck, firstBackup, locked, {}, 2)).toBeUndefined();
  expect(run(projected, initial, earlier, "unlocked native file")).toBeUndefined();
});

it("reopens one directly placed link only when both operations check its entry, spelling and followed target", () => {
  const file = "<workspace>/.claude/skills/review";
  const referent = "<workspace>/skills/review/src";
  const make = (
    ordinal: number,
    operation: string,
    c: Partial<FirstWorkContext>,
  ): FirstWorkRow => ({
    kind: "metadata",
    operation,
    input: file,
    sources: [file],
    options: "host+options",
    count: 1,
    result: operation + "-result",
    ordinals: [ordinal],
    context: { holder: true, unit: "skill", closure: "skill", nativeStatus: "success", ...c },
  });
  const first = { owner: "axm.publish.skill-artifact", skillPlacementTarget: file };
  const second = {
    owner: "axm.projection.select-skill-entries",
    selectingSkillEntries: "inventory",
  };
  const lstat = make(1, "lstat", first);
  const spelling = make(2, "readlink", { ...first, nativeLinkReferent: referent });
  const followed = make(3, "stat", first);
  const current = make(4, "lstat", { ...second, selectedEntryIsLink: true });
  const literal = make(5, "readlink", { ...second, nativeLinkReferent: referent });
  const selected = make(6, "stat", second);
  const all = [lstat, spelling, followed, current, literal, selected];
  const cause = "reopened-the-placed-native-link-for-current-ownership-inspection";
  const accepted = observedSkillWork(all).selection;
  expect(accepted(lstat, current, 4)).toBe(cause);
  expect(accepted(spelling, literal, 5)).toBe(cause);
  expect(accepted(followed, selected, 6)).toBe(cause);
  expect(accepted(followed, selected, 6)).toBeUndefined();
  const check = (rows: FirstWorkRow[]) => observedSkillWork(rows).selection(lstat, current, 4);
  for (const missing of all) expect(check(all.filter((r) => r !== missing))).toBeUndefined();
  for (const alt of [
    { ...literal, context: { ...literal.context, nativeLinkReferent: file } },
    { ...literal, context: { ...literal.context, holder: false } },
    { ...literal, context: { ...literal.context, selectingSkillEntries: "other inventory" } },
    { ...literal, context: { ...literal.context, nativeStatus: "ENOENT" } },
    { ...literal, input: file + "-other" },
    { ...literal, options: "foreign host" },
    { ...literal, result: "changed" },
    { ...literal, count: 2 },
    { ...literal, ordinals: [3] },
  ])
    expect(check(all.map((r) => (r === literal ? alt : r)))).toBeUndefined();
  expect(check([...all, { ...selected, ordinals: [8] }])).toBeUndefined();
});

it("accepts one package verification only for its own physically published row, current namespace and current payload", () => {
  const privateId = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 24);
  const unit = privateId("pack:release"),
    candidate = privateId("accepted");
  const root = "<workspace>/agent_extensions/registry/@acme/packs/release",
    manifest = root + "/pack.json";
  const doc = "<workspace>/axm.json",
    tmp = doc + ".tmp.1";
  const writes = [
    { operation: "writeFile", targets: [tmp], unit, closure: unit },
    { operation: "rename", targets: [tmp, doc], unit, closure: unit },
  ];
  const before: FirstWorkRow = {
    kind: "hash",
    operation: "Hash.digest",
    input: "stream",
    options: "hex",
    result: "sha",
    sources: [manifest],
    count: 1,
    context: {
      holder: false,
      scope: 1,
      treeOperand: "disk-inode",
      workspaceTree: root,
      sourceReads: [2],
      selectedThrough: 2,
    },
  };
  const after: FirstWorkRow = {
    ...before,
    context: {
      ...before.context,
      active: true,
      holder: true,
      scope: 3,
      freshBoundary: "verification",
      candidate,
      mutationIndex: 2,
      sourceReads: [9],
      selectedThrough: 9,
    },
  };
  const physical: FirstWorkRow = {
    ...after,
    kind: "metadata",
    operation: "promises.stat",
    input: doc,
    context: {
      ...after.context,
      versionSourcePort: 2,
      nativeStatus: "success",
      owner: "axm.content.version-before-read",
    },
    ordinals: [3],
  };
  const checks = [physical, { ...physical, operation: "promises.access", ordinals: [4] }];
  const gate = {
    name: "axm.verify.configured-agent-outcomes",
    candidate: "accepted",
    id: "actual-final-gate",
  };
  const source: NativePayloadWitness = {
    operation: "readFile",
    target: manifest,
    treeOperand: "disk-inode",
    holder: false,
    scope: { id: 1 },
    ordinal: 2,
    outcome: "present",
    unexplained: false,
  };
  const directory: NativePayloadWitness = {
    ...source,
    target: root,
    treeRoot: true,
    operation: "readdir",
    scope: { id: 3 },
    ordinal: 8,
    holder: true,
    materialGate: gate,
  };
  const file: NativePayloadWitness = {
    ...directory,
    target: manifest,
    treeRoot: false,
    operation: "readFile",
    ordinal: 9,
  };
  const evidence = (data: NativePayloadWitness[]) =>
    new Map(data.flatMap((r) => (r.ordinal === undefined ? [] : [[r.ordinal, r] as const])));
  const received = [source, directory, file];
  const verified = publishedPackageVerification(writes, checks, evidence(received));
  expect(verified(before, after, 10)).toBe(true);
  expect(verified(before, after, 11)).toBe(false);
  for (const wrong of [
    [source, file],
    [source, { ...directory, target: root + "-alias" }, file],
    [source, { ...directory, materialGate: { ...gate, candidate: "unrelated" } }, file],
    [source, directory, { ...file, treeOperand: "replacement" }],
    [source, directory, { ...file, scope: { id: 1 } }],
    [source, directory, { ...file, unexplained: true }],
  ])
    expect(publishedPackageVerification(writes, checks, evidence(wrong))(before, after, 10)).toBe(
      false,
    );
  for (const wrong of [
    writes.slice(1),
    writes.map((w) => ({ ...w, unit: privateId("pack:another") })),
    writes.map((w) => (w.operation === "rename" ? { ...w, targets: [tmp + ".other", doc] } : w)),
  ])
    expect(publishedPackageVerification(wrong, checks, evidence(received))(before, after, 10)).toBe(
      false,
    );
  expect(
    publishedPackageVerification(writes, checks.slice(1), evidence(received))(before, after, 10),
  ).toBe(false);
  expect(publishedPackageVerification(writes, checks, evidence(received))(after, after, 10)).toBe(
    false,
  );
});

it("a structural inverse reselects the renamed file after the journal’s own physical read", () => {
  const file = "<workspace>/axm.lock",
    temporary = file + ".tmp.4",
    root = "<workspace>/";
  const ownership = { unit: "u", closure: "c", holder: true, fileLock: "w", port: 1 };
  const event = (
    ordinal: number,
    operation: string,
    input: string,
    extra: Partial<FirstWorkContext> = {},
  ) => {
    const row: FirstWorkRow = {
      kind: operation === "digest" ? "hash" : "metadata",
      operation,
      input,
      sources: [input],
      options: "",
      result: "value",
      count: 1,
      ordinals: [ordinal],
      context: { ...ownership, mutationIndex: 2, nativeStatus: "success", ...extra },
    };
    return { ordinal, row };
  };
  const stamp = event(1, "stat", temporary, { mutationIndex: 1 }),
    original = event(2, "lstat", file, { lastFileRead: 1 });
  const digest = event(3, "digest", file),
    receipt = event(4, "lstat", file, { lastFileRead: 5 });
  const spelling = event(5, "promises.realpath", file, { lastFileRead: 5 }),
    parent = event(6, "stat", root);
  const events = [stamp, original, digest, receipt, spelling, parent];
  const read: NativePayloadWitness = {
    ...ownership,
    target: file,
    operation: "readFile",
    sequence: 2,
    ordinal: 5,
    unexplained: false,
    outcome: "present",
  };
  const reads = [read, { ...read, ordinal: 6 }];
  const stage = { ...ownership, operation: "writeFile", targets: [temporary] };
  const rename = {
    ...ownership,
    fileWriteLock: "w",
    operation: "rename",
    targets: [temporary, file],
  };
  const classify = (rows = events, values = reads, writes = [stage, rename]) =>
    documentPublicationReadbacks(rows, values, writes)(original.row, 4);
  expect(classify()).toBe(true);
  for (const skip of events) expect(classify(events.filter((r) => r !== skip))).toBe(false);
  expect(classify(events, [read, { ...read, ordinal: 8 }])).toBe(false);
  for (const skip of reads)
    expect(
      classify(
        events,
        reads.filter((r) => r !== skip),
      ),
    ).toBe(false);
  expect(
    classify(events, reads, [stage, { ...rename, targets: [temporary, root + "foreign"] }]),
  ).toBe(false);
  expect(classify(events, [read, { ...read, ordinal: 6, closure: "foreign" }])).toBe(false);
});

it("an intervening document rename separates the early receipt-store read from its newly leased read", () => {
  const store = "<workspace>/.axm/projection-containers.json",
    file = "<workspace>/axm.json",
    temp = file + ".tmp.1";
  const common = { holder: true, closure: "c", unit: "u", port: 1, nativeStatus: "success" };
  const at = (ordinal: number, operation: string, context: Partial<FirstWorkContext>) => {
    const row: FirstWorkRow = {
      kind: "metadata",
      input: store,
      sources: [store],
      result: "present",
      options: "opts",
      count: 1,
      operation,
      ordinals: [ordinal],
      context: { ...common, ...context },
    };
    return { row, ordinal };
  };
  const pair = (start: number, context: Partial<FirstWorkContext>) =>
    ["lstat", "promises.stat", "promises.access"].map((operation, i) =>
      at(start + i, operation, context),
    );
  const before = pair(0, { mutationIndex: 0, versionProbe: "v1" }),
    after = pair(4, { mutationIndex: 2, versionProbe: "v2", fileLock: "receipts" });
  const events = [...before, ...after],
    lookup = new Map([[4, "native lease"]]);
  const stage = { operation: "writeFile", targets: [temp], ...common },
    rename = { operation: "rename", targets: [temp, file], ...common };
  const run = (rows = events, writes = [stage, rename], leases = lookup) =>
    receiptVersionsAcrossDocumentPublication(rows, writes, leases);
  const stat = before[1],
    access = before[2];
  if (!stat || !access) throw new Error("missing source observations");
  expect(run()(stat.row, 5)).toBe(true);
  expect(run()(access.row, 6)).toBe(true);
  for (const omit of events)
    expect(run(events.filter((event) => event !== omit))(stat.row, 5)).toBe(false);
  expect(run(events, [stage, { ...rename, targets: [temp, store] }])(stat.row, 5)).toBe(false);
  expect(run(events, [stage, rename], new Map())(stat.row, 5)).toBe(false);
  expect(run()(access.row, 5)).toBe(false);
});
