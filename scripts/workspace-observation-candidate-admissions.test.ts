import { createHash, hash } from "node:crypto";
import { expect, it } from "vitest";
import { makeFirstWorkRecorder } from "../benchmarks/workspace-observation-first-work.js";
import { confirmedCandidateAdmissions } from "../benchmarks/workspace-observation-candidate-admissions.js";
import type { FirstWorkContext } from "../benchmarks/workspace-observation-first-receipt.js";
import type { NativePayloadWitness } from "../benchmarks/workspace-observation-derived-inputs.js";

it("a candidate rechecks a native operand once under the holder that read its sealed files", () => {
  const attempt = (change = "", withPreflight = false) => {
    const file = "<workspace>/axm.json",
      alias = "<workspace>/.agents/hooks.json";
    let at: FirstWorkContext = {
      holder: false,
      active: true,
      observations: true,
      scope: 1,
      readExecution: "preparing",
      syncPreparation: "sync",
      nativeOrigin: "inspect-alias[1]",
      nativeStatus: "ENOENT",
    };
    const work = makeFirstWorkRecorder(() => at);
    const digest = (...parts: (string | Uint8Array)[]) => {
      const native = createHash("sha256");
      work.hashCreated(native, "sha256");
      for (const part of parts) {
        work.hashInput(native, part, undefined);
        native.update(part);
      }
      const result = native.digest("hex");
      work.digest(native, result, "hex");
      return result;
    };
    const fingerprint = (bytes: Buffer) => {
      const parts = [file, "file", "0", bytes];
      return digest(
        ...parts.flatMap((part) => [
          String(Buffer.byteLength(part) + (change === "wrong material length" ? 1 : 0)) + "\0",
          part,
          "\0",
        ]),
      );
    };
    const bytes = Buffer.from('{"agents":[]}');
    work.metadata(
      "lstat",
      change === "never selected" ? alias + "-other" : alias,
      "",
      "ENOENT",
      at,
    );
    const domain = digest("the returned native config observations");
    at = {
      ...at,
      candidateStage: "axm.candidate.seal",
      candidateProof: "material",
      readExecution: change === "different preparation" ? "other" : "preparing",
    };
    work.metadata("lstat", file, "", "File", {
      ...at,
      scope: undefined,
      active: false,
      observations: false,
      nativeStatus: "success",
      candidateProof: change === "unrelated raw read" ? "other seal" : "material",
    });
    work.material(file, bytes, 1);
    const material = fingerprint(bytes);
    const id = digest(
      '{"name":"repair","jobs":[]}',
      "\0",
      material,
      change === "wrong separator" ? "not a separator" : "\0observed-input\0",
      change === "unobserved domain" ? "0".repeat(64) : domain,
    );
    if (change === "ambiguous preparation") digest('{"name":"other","jobs":[]}', "\0", material);
    if (withPreflight) {
      work.metadata("lstat", alias, "", "ENOENT", {
        holder: false,
        active: true,
        observations: true,
        scope: 3,
        readExecution: "preparing",
        syncPreparation: change === "other preflight" ? "other" : "sync",
        syncConfirmation: "preflight",
        freshBoundary: "verification",
        nativeStatus: "ENOENT",
        nativeOrigin: "inspect-alias[3]",
      });
    }
    at = {
      holder: true,
      scope: 2,
      readExecution: "preparing",
      active: true,
      observations: true,
      candidateStage: "axm.candidate.admission",
      candidateProof: hash("sha256", change === "different plan" ? "other" : id, "hex").slice(
        0,
        24,
      ),
      freshBoundary: "verification",
      nativeStatus: "ENOENT",
      nativeOrigin: change === "other reader" ? "other-wire" : "inspect-alias[2]",
    };
    const currentBytes = Buffer.from(change === "changed bytes" ? '{"agents":["changed"]}' : bytes);
    work.metadata("lstat", file, "", "File", { ...at, nativeStatus: "success" });
    work.material(file, currentBytes, 2);
    fingerprint(currentBytes);
    if (change === "redundant admitted digest") fingerprint(currentBytes);
    work.metadata("lstat", alias, "", "ENOENT", at);
    work.metadata("lstat", alias, "", "ENOENT", at);
    const payloads = new Map<number, NativePayloadWitness>([
      [
        1,
        {
          target: file,
          outcome: "present",
          operation: "readFile",
          holder: false,
          unexplained: false,
        },
      ],
      [
        2,
        {
          target: change === "wrong file" ? alias : file,
          outcome: "present",
          operation: "readFile",
          holder: change !== "unheld read",
          unexplained: false,
          scope: { id: change === "other input scope" ? 3 : 2 },
          materialGate: {
            id: "held-material-read",
            candidate: id,
            name: "axm.candidate.admission",
          },
        },
      ],
    ]);
    const events = work.rows().flatMap((row) => row.ordinals.map((ordinal) => ({ ordinal, row })));
    const check = confirmedCandidateAdmissions(events, payloads);
    const operand = (path: string) =>
      events.filter(({ row }) => row.kind === "metadata" && row.input === path);
    const [prior, next, extra] = operand(alias).slice(-3),
      [raw, admitted] = operand(file);
    if (!prior || !next || !extra || !raw || !admitted)
      throw new Error("missing native observations");
    return {
      selected: [
        check(prior.row, next.row, next.ordinal),
        check(prior.row, extra.row, extra.ordinal),
      ],
      material: check(raw.row, admitted.row, admitted.ordinal),
      digests: events
        .filter((e) => e.row.kind === "hash" && e.row.context.holder)
        .map((e) => {
          const previous = events.find(
            (item) =>
              !item.row.context.holder &&
              item.row.kind === "hash" &&
              item.row.input === e.row.input,
          );
          return previous !== undefined && check(previous.row, e.row, e.ordinal);
        }),
    };
  };
  expect(attempt()).toEqual({ selected: [true, false], material: true, digests: [true] });
  expect(attempt("", true).selected).toEqual([true, false]);
  for (const change of [
    "never selected",
    "other reader",
    "other preflight",
    "changed bytes",
    "different plan",
  ])
    expect(attempt(change, true).selected, change).toEqual([false, false]);
  for (const change of [
    "different preparation",
    "ambiguous preparation",
    "wrong separator",
    "unobserved domain",
    "different plan",
    "other reader",
    "changed bytes",
    "wrong file",
    "unheld read",
    "other input scope",
  ])
    expect(attempt(change).selected, change).toEqual([false, false]);
  expect(attempt("redundant admitted digest").digests).toEqual([false, false]);
  for (const change of [
    "wrong material length",
    "wrong separator",
    "ambiguous preparation",
    "different plan",
    "changed bytes",
    "wrong file",
    "unheld read",
    "other input scope",
  ])
    expect(attempt(change).digests, change).toEqual([false]);
  for (const change of [
    "unrelated raw read",
    "wrong separator",
    "changed bytes",
    "wrong file",
    "unheld read",
    "other input scope",
  ])
    expect(attempt(change).material, change).toBe(false);
});
