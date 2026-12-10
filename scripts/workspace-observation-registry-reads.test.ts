import type { FirstWorkContext } from "../benchmarks/workspace-observation-first-receipt.js";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import {
  makeFirstWorkRecorder,
  reconcileFirstWork,
} from "../benchmarks/workspace-observation-first-work.js";
import {
  observeRegistryArchiveReads,
  registryExtractions,
  observeRegistryPublicationLocks,
} from "../benchmarks/workspace-observation-registry-reads.js";

it("Registry integrity requires every returned native chunk of a freshly opened archive in each specified stage", async () => {
  const fixture = fs.mkdtempSync(path.join(tmpdir(), "axm-archive-observation-"));
  const selected = path.join(fixture, "selected.zip"),
    other = path.join(fixture, "other.zip");
  fs.writeFileSync(selected, "abcdefghi");
  fs.writeFileSync(other, "abcdefghi");
  const observed = { ...fs };
  let stage: string | undefined = "before-acquisition";
  let scope: number | undefined;
  let boundary: string | undefined;
  let callback: string | undefined;
  let decision: FirstWorkContext["archiveDecision"];
  const context = (): FirstWorkContext => ({
    holder: false,
    scope,
    freshBoundary: boundary,
    registryStage: stage,
    archiveCallback: callback,
    archiveDecision: decision,
  });
  const work = makeFirstWorkRecorder(context);
  observeRegistryArchiveReads(observed, fixture, context, work);
  const read = async (target: string, stopEarly = false) => {
    const fd = await new Promise<number>((resolve, reject) =>
      observed.open(target, "r", (error, fd) => (error ? reject(error) : resolve(fd))),
    );
    const chunks: Buffer[] = [];
    try {
      while (true) {
        const buffer = Buffer.alloc(3);
        const n = await new Promise<number>((resolve, reject) =>
          observed.read(fd, { buffer, position: null }, (error, n) =>
            error ? reject(error) : resolve(n),
          ),
        );
        if (n === 0) break;
        chunks.push(buffer.subarray(0, n));
        if (stopEarly) break;
      }
    } finally {
      await new Promise<void>((resolve, reject) =>
        observed.close(fd, (error) => (error ? reject(error) : resolve())),
      );
    }
    return Buffer.concat(chunks);
  };
  const hash = (bytes: Buffer) => {
    const sha = createHash("sha512");
    work.hashCreated(sha, "sha512");
    work.hashInput(sha, bytes, undefined);
    work.digest(sha, sha.update(bytes).digest("hex"), "hex");
  };
  try {
    const earlier = await read(selected);
    hash(earlier);
    stage = "after-confirmation";
    const current = await read(selected);
    hash(earlier);
    expect(
      reconcileFirstWork(work.rows(), []).causes["fresh-Registry-archive-after-confirmation"],
    ).toBeUndefined();
    stage = "before-acquisition";
    hash(earlier);
    stage = "after-confirmation";
    hash(current);
    const joined = () => reconcileFirstWork(work.rows(), []);
    expect(joined().causes["fresh-Registry-archive-after-confirmation"]).toBe(1);
    hash(current);
    expect(joined().unresolvedCount).toBe(3);
    await read(other, true);
    expect(joined().causes["fresh-Registry-archive-after-confirmation"]).toBe(1);
    stage = "before-acquisition";
    hash(await read(other));
    stage = "after-confirmation";
    hash(await read(other));
    expect(joined().causes["fresh-Registry-archive-after-confirmation"]).toBe(1);
    fs.writeFileSync(selected, "callback-selected");
    stage = undefined;
    decision = "admit";
    callback = "callback-one";
    hash(await read(selected));
    decision = "consume";
    hash(await read(selected));
    expect(joined().causes["fresh-Registry-archive-in-admitted-callback"]).toBe(1);
    decision = "admit";
    hash(await read(selected));
    callback = "callback-two";
    decision = "consume";
    hash(await read(selected));
    expect(joined().causes["fresh-Registry-archive-in-admitted-callback"]).toBe(1);
    fs.writeFileSync(selected, "planning-selection");
    stage = "planning-acquisition";
    scope = 1;
    callback = undefined;
    decision = "admit";
    hash(await read(selected));
    stage = "planning-review";
    scope = 2;
    hash(await read(selected));
    expect(joined().causes["fresh-Registry-planning-exposure"]).toBeUndefined();
    stage = "planning-acquisition";
    scope = 3;
    hash(await read(selected));
    stage = "planning-review";
    scope = 4;
    boundary = "live-source";
    hash(await read(selected));
    expect(joined().causes["fresh-Registry-planning-exposure"]).toBe(1);
    hash(await read(selected));
    expect(joined().causes["fresh-Registry-planning-exposure"]).toBe(1);
    stage = "before-acquisition";
    callback = "exact-admission";
    boundary = undefined;
    scope = undefined;
    hash(await read(selected));
    expect(joined().causes["fresh-Registry-acquisition-after-planning"]).toBe(1);
    fs.writeFileSync(selected, "different");
    hash(await read(selected));
    expect(
      work
        .rows()
        .filter((row) => row.kind === "hash")
        .at(-1)?.result,
    ).not.toBe(work.rows()[0]?.result);
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true });
  }
});

it("a file Registry upload proves its current index under its own physical claim exactly once", async () => {
  const fixture = fs.mkdtempSync(path.join(tmpdir(), "axm-publication-claim-"));
  const observed = { ...fs };
  const claim = observeRegistryPublicationLocks(observed, fixture);
  const link = promisify(observed.link);
  const access = promisify(observed.access);
  const unlink = promisify(observed.unlink);
  const read = promisify(observed.readFile);
  const a = path.join(fixture, "first"),
    b = path.join(fixture, "second");
  const lock = (entry: string) => path.join(entry, ".publish.lock");
  const index = (entry: string) => path.join(entry, "index.json");
  const owner = (entry: string) => path.join(entry, ".publication-held", "owner.json");
  try {
    for (const dir of [a, b]) {
      fs.mkdirSync(path.dirname(owner(dir)), { recursive: true });
      fs.writeFileSync(owner(dir), "held");
    }
    fs.writeFileSync(index(a), "{}");
    await link(owner(b), lock(a));
    await read(index(a));
    expect(claim(a)).toBeUndefined();
    await unlink(lock(a));

    await link(owner(a), lock(a));
    await access(index(a));
    expect(claim(a)).toBeUndefined();
    await read(index(a));
    const aClaim = claim(a);
    expect(aClaim).toBeTypeOf("number");
    expect(claim(b)).toBeUndefined();
    await link(owner(b), lock(b));
    await expect(access(index(b))).rejects.toMatchObject({ code: "ENOENT" });
    expect(claim(b)).toBeTypeOf("number");
    expect(claim(b)).not.toBe(aClaim);

    let gate: "preview" | "upload" = "preview";
    let entry = a;
    const work = makeFirstWorkRecorder(() => ({
      holder: false,
      publicationCondition: { entry, gate, claim: gate === "upload" ? claim(entry) : undefined },
    }));
    const hash = () => {
      const sha = createHash("sha256");
      const input = "fixed public index condition";
      work.hashCreated(sha, "sha256");
      work.hashInput(sha, input, undefined);
      work.digest(sha, sha.update(input).digest("hex"), "hex");
    };
    const accounted = () =>
      reconcileFirstWork(work.rows(), []).causes["fresh-file-Registry-publication-condition"] ?? 0;
    hash();
    gate = "upload";
    entry = b;
    hash();
    expect(accounted()).toBe(0);
    gate = "preview";
    entry = a;
    hash();
    gate = "upload";
    hash();
    expect(accounted()).toBe(1);
    gate = "preview";
    hash();
    gate = "upload";
    hash();
    expect(accounted()).toBe(1);
    await unlink(lock(a));
    await read(index(a));
    expect(claim(a)).toBeUndefined();
    gate = "preview";
    hash();
    gate = "upload";
    hash();
    expect(accounted()).toBe(1);
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true });
  }
});

it("matches extraction writes to the actual allocated staging root and keeps independent stages and names separate", () => {
  const fixture = fs.mkdtempSync(path.join(tmpdir(), "axm-extraction-oracle-"));
  try {
    const prefix = path.join(fixture, "axm-registry-package-");
    const first = fs.mkdtempSync(prefix);
    const second = fs.mkdtempSync(prefix);
    const observation = registryExtractions();
    observation.allocated(prefix, first, "planning-acquisition");
    observation.allocated(prefix, second, "standalone");
    observation.allocated(prefix, path.join(first, "other"), "planning-review");
    const nested = path.join(first, "src");
    fs.mkdirSync(nested);
    const write = (dir: string, name: string) => {
      const file = path.join(dir, name);
      fs.writeFileSync(file, "source");
      observation.written(file, fs.lstatSync(file).size);
    };
    expect(observation.listing(first, [])).toEqual({ root: first, state: "empty" });
    expect(observation.listing(nested, [])).toBeUndefined();
    expect(observation.listing(first, ["foreign"])).toBeUndefined();
    write(nested, "manifest");
    expect(observation.listing(nested, fs.readdirSync(nested))).toEqual({
      root: first,
      state: "written",
    });
    expect(observation.listing(nested, ["unwritten"])).toBeUndefined();
    write(nested, "body");
    expect(observation.listing(nested, ["manifest", "manifest"])).toBeUndefined();
    expect(observation.listing(first, [])).toBeUndefined();
    write(second, "manifest");
    write(fixture, "manifest");
    expect(observation.rows()).toEqual([
      { stage: "planning-acquisition", files: 2, bytes: 12 },
      { stage: "standalone", files: 1, bytes: 6 },
    ]);
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true });
  }
});
