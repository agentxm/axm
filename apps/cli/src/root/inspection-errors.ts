import type {
  ExtensionNotInstalled,
  PublishedMetadataUnavailable,
} from "@agentxm/workspace-features/inspection";
import { extensionTypeSentenceLabels } from "@agentxm/extension-model/unstable/extensions";

import { makeAppError, type AppError } from "../app-error/index.js";
import type { HttpRegistryEndpoint } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { registryAction } from "./shared/registry-action.js";
import { extensionTypePresentation } from "./extension-type-presentation.js";

/**
 * The named extension is not installed: offer the type's inspection command
 * from the presentation table. The workspace boundary the command ran in
 * addresses it to that scope.
 */
export const extensionNotInstalledToAppError = (failure: ExtensionNotInstalled): AppError =>
  makeAppError({
    code: "not_found",
    detail: `${extensionTypeSentenceLabels[failure.type]} "${failure.name}" is not installed`,
    suggestions: [extensionTypePresentation(failure.type).inspect],
  });

/**
 * The recovery a signed-out reader is offered when a Registry answers as if an
 * extension were absent: it hides what the caller may not see behind absence.
 */
export const signInIfPrivateSuggestion = (endpoint: HttpRegistryEndpoint) =>
  registryAction(endpoint, ["login"], "Sign in if this extension is private.");

/**
 * Only a signed-out HTTP Registry can offer sign-in after a miss.
 *
 * A read hides an extension the caller may not see behind the same not-found
 * as one that does not exist, so a signed-out reader is told that signing in
 * may change the answer. For someone already signed in it cannot, and saying
 * so would send them round a loop that ends where it started.
 */
export const publishedMetadataUnavailableToAppError = (
  failure: PublishedMetadataUnavailable,
  signedOutRegistry?: HttpRegistryEndpoint,
): AppError => {
  switch (failure.reason) {
    case "registry-not-configured":
      return makeAppError({ code: "not_found", detail: failure.detail });
    case "type-required":
      return makeAppError({
        code: "usage",
        detail: failure.detail,
        suggestions: [
          {
            description: "Specify --type or use a fully qualified extension name",
            cmd: "axm view --help",
          },
        ],
      });
    case "unqualified-name":
      return makeAppError({
        code: "validation",
        detail: failure.detail,
        suggestions: [
          {
            description:
              "Use a fully-qualified handle like @owner/skills/name, or pass --type for a bare name.",
          },
        ],
      });
    case "not-found":
      return makeAppError({
        code: "not_found",
        detail: failure.detail,
        ...(signedOutRegistry !== undefined
          ? {
              suggestions: [signInIfPrivateSuggestion(signedOutRegistry)],
            }
          : {}),
      });
    case "unknown-field":
      return makeAppError({ code: "not_found", detail: failure.detail });
    case "field-unavailable":
      return makeAppError({ code: "validation", detail: failure.detail });
  }
};
