/** Historical hook execution evidence is local state, separate from accepted package resolution. */
import { createHash } from "node:crypto";
import { makeSelectedSourceHash } from "@agentxm/workspace-kernel/workspace-state";
import { arch, platform } from "node:os";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import type { PlatformError } from "effect/PlatformError";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import {
  makeWorkspaceObservation,
  HookEvidenceStatusSchema,
  HookTestResultSchema,
  type HookTestResult,
} from "@agentxm/workspace-kernel/operations";

/**
 * Locate hook fixture receipts below the runtime directory without accessing the filesystem.
 */
export const hookReceiptDirectory = (path: Path.Path, runtimeDir: string): string =>
  path.join(runtimeDir, "hook-tests");

const configurationHash = makeSelectedSourceHash();
const proposedConfigurationHash = makeSelectedSourceHash();
const receiptLocationHash = makeSelectedSourceHash();

const configurationBytes = (values: Readonly<Record<string, unknown>>) =>
  JSON.stringify(Object.entries(values).sort(([left], [right]) => left.localeCompare(right)));

/**
 * Fingerprint the effective hook settings. A package root enables reuse within the selected
 * observation source.
 */
export const observeHookConfigurationHash = (
  values: Readonly<Record<string, unknown>>,
  packageRoot?: string,
  source: "configured" | "proposed" = "configured",
) =>
  (source === "proposed" ? proposedConfigurationHash : configurationHash)(
    configurationBytes(values),
    packageRoot,
  );

/**
 * Derive a stable receipt filename from the package root.
 *
 * @example
 * ```ts
 * import { hookReceiptFilename } from "@agentxm/extension-kinds/hooks"
 *
 * hookReceiptFilename("/workspace/review")
 * ```
 */
export const hookReceiptFilename = (root: string): string =>
  `${createHash("sha256").update(root).digest("hex")}.json`;

const receiptAt = makeWorkspaceObservation<"absent" | "invalid" | HookTestResult, PlatformError>();
const captureReceipt = (runtimeDir: string, packageRoot: string) =>
  receiptAt(
    JSON.stringify([runtimeDir, packageRoot]),
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const name = yield* receiptLocationHash(packageRoot, packageRoot);
      const file = path.join(hookReceiptDirectory(path, runtimeDir), name + ".json");
      if (!(yield* fs.exists(file))) return "absent" as const;
      const raw = yield* fs.readFileString(file);
      const decoded = Schema.decodeUnknownResult(Schema.fromJsonString(HookTestResultSchema))(raw);
      return Result.isFailure(decoded) ? ("invalid" as const) : decoded.success;
    }),
  );

/**
 * Compare recorded fixture evidence with current inputs. Missing, invalid and stale receipts
 * remain distinct, and filesystem errors propagate.
 */
export const readHookEvidence = Effect.fn("Hook.readEvidence")(function* (args: {
  readonly runtimeDir: string;
  readonly packageRoot: string;
  readonly contentHash: string;
  readonly configurationHash: string;
  readonly scope: "project" | "user";
}): Effect.fn.Return<
  typeof HookEvidenceStatusSchema.Type,
  PlatformError,
  FileSystem.FileSystem | Path.Path
> {
  const captured = yield* captureReceipt(args.runtimeDir, args.packageRoot);
  if (captured === "absent")
    return {
      state: "absent",
      reason: "No fixture execution has been recorded for this package location",
    };
  if (captured === "invalid")
    return { state: "invalid", reason: "The local fixture receipt is invalid" };
  const receipt = structuredClone(captured);
  if (
    receipt.contentHash !== args.contentHash ||
    receipt.configurationHash !== args.configurationHash ||
    receipt.scope !== args.scope ||
    receipt.platform.os !== platform() ||
    receipt.platform.architecture !== arch()
  ) {
    return {
      state: "stale",
      receipt,
      reason:
        "Package content, effective configuration, scope, or execution platform changed after fixture execution",
    };
  }
  return {
    state: "historical",
    receipt,
    reason:
      "Content and configuration match; runtime environment and native host invocation have not been reverified",
  };
});
