/**
 * `RetirePublishedVersion`: excluding published versions from fresh
 * resolution, and restoring one.
 *
 * A yank is a Registry write that a signed-in publisher with the permission
 * may simply make: excluding a version from fresh resolution leaves every
 * exact install working, so nothing here asks a person to prove themselves
 * again. Each form reports the honest remote outcome — never a workspace
 * operation resolution.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import * as Result from "effect/Result";

import { toExtensionTypePlural } from "@agentxm/extension-model/unstable/extensions";
import {
  type RegistryExtensionVersionReference,
  type YankCategory,
} from "@agentxm/registry-client";
import { registryTransition } from "./remote-outcome.js";
import { parseExtensionReference, selectedLifecycleRegistry } from "./registry.js";
import type { OperationRefused } from "@agentxm/workspace-kernel/operations";
import { publishRefused } from "../errors.js";
import { parseExactReleaseParts } from "../exact-reference.js";

/** Reject ranges and tags before a write could affect more than one release. */
const parseExactVersionReference = (
  input: string,
): Result.Result<RegistryExtensionVersionReference, OperationRefused> => {
    const parsed = parseExactReleaseParts(input);
    if (Result.isSuccess(parsed)) {
      const { owner, type, name, version } = parsed.success;
      return Result.succeed({ owner, type: toExtensionTypePlural(type), name, version });
    }
    const issue = parsed.failure;
    switch (issue.reason) {
      case "missing-version":
        return Result.fail(
          publishRefused({
            category: "validation",
            detail: `Expected an exact version in ${input}`,
            suggestions: [{ description: "Use @owner/<plural-type>/name@1.2.3." }],
          }),
        );
      case "invalid-name":
        return Result.fail(
          publishRefused({
            category: "validation",
            detail: `Invalid fully qualified name: ${issue.name}`,
            cause: issue.cause,
          }),
        );
      case "inexact-version":
        return Result.fail(
          publishRefused({
            category: "validation",
            detail: `Expected an exact semantic version in ${input}`,
            cause: issue.cause,
          }),
        );
    }
};

export interface YankRequest {
  readonly ref: string;
  readonly allVersions: boolean;
  readonly category?: YankCategory;
  readonly message?: string;
}

const yank = Effect.fn("RetirePublishedVersion.yank")(function* (request: YankRequest) {
  const input = {
    ...(request.category === undefined ? {} : { category: request.category }),
    ...(request.message === undefined ? {} : { message: request.message }),
  };

  if (request.allVersions) {
    const ref = yield* Effect.fromResult(parseExtensionReference(request.ref));
    const target = `${ref.owner}/${ref.type}/${ref.name}`;
    const { registry, lifecycle } = yield* selectedLifecycleRegistry("Yanking versions");
    const result = yield* lifecycle.yankAvailableExtensionVersions(ref, input);
    const affected = result.affectedVersions;
    return registryTransition({
      action: "yank",
      registry,
      fqn: target,
      before: result.before,
      after: result.after,
      disposition: result.disposition,
      revision: result.revision,
      affectedVersions: affected,
      message: `Yanked ${affected.length} available version${affected.length === 1 ? "" : "s"} of ${target}. Future versions are unaffected.`,
    });
  }

  const ref = yield* Effect.fromResult(parseExactVersionReference(request.ref));
  const { registry, lifecycle } = yield* selectedLifecycleRegistry("Yanking a version");
  const result = yield* lifecycle.yankExtensionVersion(ref, input);
  return registryTransition({
    action: "yank",
    registry,
    fqn: `${ref.owner}/${ref.type}/${ref.name}`,
    version: ref.version,
    before: result.before,
    after: {
      yankedAt: result.yankedAt,
      yankCategory: result.yankCategory,
      yankMessage: result.yankMessage,
    },
    disposition: result.disposition,
    revision: result.revision,
    message:
      result.disposition === "already-current"
        ? `${request.ref} is already yanked. Exact installs remain available with a warning.`
        : `Yanked ${request.ref}. Exact installs remain available with a warning.`,
  });
});

const unyank = Effect.fn("RetirePublishedVersion.unyank")(function* (ref: string) {
  const parsed = yield* Effect.fromResult(parseExactVersionReference(ref));
  const { registry, lifecycle } = yield* selectedLifecycleRegistry("Unyanking a version");
  const result = yield* lifecycle.unyankExtensionVersion(parsed);
  return registryTransition({
    action: "unyank",
    registry,
    fqn: `${parsed.owner}/${parsed.type}/${parsed.name}`,
    version: parsed.version,
    before: result.before,
    after: {
      yankedAt: result.yankedAt,
      yankCategory: result.yankCategory,
      yankMessage: result.yankMessage,
    },
    disposition: result.disposition,
    revision: result.revision,
    message:
      result.disposition === "already-current"
        ? `${ref} is already available to fresh resolution.`
        : `Restored ${ref} to fresh resolution.`,
  });
});

/**
 * Yank or restore one release by exact reference. Only `yank` accepts
 * a whole extension with `allVersions`. Invalid references and rejected registry writes fail
 * through the Effect.
 *
 * @example
 * ```ts
 * import { RetirePublishedVersion } from "@agentxm/workspace-features/publishing"
 * const restore = RetirePublishedVersion.unyank("@owner/skills/review@1.0.0")
 * ```
 */
export const RetirePublishedVersion = { yank, unyank } as const;
