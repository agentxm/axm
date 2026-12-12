import * as Schema from "effect/Schema";
import * as HttpClientError from "effect/http/HttpClientError";
import type { SuggestedAction } from "@agentxm/registry-protocol/unstable/suggested-action";
import {
  carriedRegistryFailure,
  isAnyRegistryClientError,
  mapNetworkError,
} from "./error-mapping.js";
import {
  RegistryRequestFailed,
  isRegistryClientFailure,
  type RegistryClientFailure,
} from "./errors.js";
import { recoverRegistryResponseBodyText, retainedRegistryResponseBody } from "./response-body.js";
import { validatedResponseRequestId } from "./request-identity.js";
import { registryClientErrorToProblem, registryErrorToProblem } from "./translate.js";

export { captureRegistryErrorResponseBodies } from "./response-body.js";

export interface RegistryFailureContext {
  readonly baseUrl: string;
  readonly networkDetail: string;
  readonly incompatibleDetail: string;
  readonly requestConstructionDetail: string;
  readonly fallbackDetail: string;
  readonly suggestions?: ReadonlyArray<SuggestedAction>;
  readonly nowMillis?: number;
}

const incompatibleResponse = (
  error: unknown,
  context: RegistryFailureContext,
): RegistryRequestFailed => {
  if (!HttpClientError.isHttpClientError(error)) {
    return new RegistryRequestFailed({
      reason: "response-decode",
      category: "internal",
      detail: context.incompatibleDetail,
      ...(context.suggestions === undefined ? {} : { suggestions: context.suggestions }),
      cause: error,
    });
  }

  const response = error.response;
  const requestId = response === undefined ? undefined : validatedResponseRequestId(response);
  return new RegistryRequestFailed({
    reason: "response-decode",
    category: "internal",
    detail: context.incompatibleDetail,
    metadata: {
      request: {
        service: "registry",
        method: error.request.method,
        url: error.request.url,
      },
      ...(response === undefined
        ? {}
        : {
            response: {
              status: response.status,
              ...(requestId === undefined ? {} : { requestId }),
              body: retainedRegistryResponseBody(response, ""),
            },
          }),
    },
    ...(context.suggestions === undefined ? {} : { suggestions: context.suggestions }),
    cause: error,
  });
};

const requestConstructionError = (
  error: unknown,
  context: RegistryFailureContext,
): RegistryRequestFailed => {
  if (!HttpClientError.isHttpClientError(error)) {
    return new RegistryRequestFailed({
      reason: "request-construction",
      category: "internal",
      detail: context.requestConstructionDetail,
      cause: error,
    });
  }

  return new RegistryRequestFailed({
    reason: "request-construction",
    category: "internal",
    detail: context.requestConstructionDetail,
    metadata: {
      request: {
        service: "registry",
        method: error.request.method,
        url: error.request.url,
      },
    },
    cause: error,
  });
};

/** Translate one Registry boundary failure without discarding HTTP evidence. */
export const mapRegistryFailure = (
  error: unknown,
  context: RegistryFailureContext,
): RegistryClientFailure => {
  if (isRegistryClientFailure(error)) return error;

  if (isAnyRegistryClientError(error)) {
    return registryClientErrorToProblem(error, {
      ...(context.suggestions === undefined ? {} : { suggestions: context.suggestions }),
      ...(context.nowMillis === undefined ? {} : { nowMillis: context.nowMillis }),
    });
  }

  if (HttpClientError.isHttpClientError(error)) {
    switch (error.reason._tag) {
      case "StatusCodeError":
        return registryErrorToProblem(
          retainedRegistryResponseBody(
            error.reason.response,
            recoverRegistryResponseBodyText(error.reason.description ?? ""),
          ),
          error.reason.response,
          {
            ...(context.suggestions === undefined ? {} : { suggestions: context.suggestions }),
            ...(context.nowMillis === undefined ? {} : { nowMillis: context.nowMillis }),
            cause: error,
          },
        );
      case "DecodeError":
      case "EmptyBodyError":
        return incompatibleResponse(error, context);
      case "TransportError":
        return (
          carriedRegistryFailure(error) ??
          mapNetworkError(error, context.networkDetail, context.baseUrl)
        );
      case "EncodeError":
      case "InvalidUrlError":
        return requestConstructionError(error, context);
    }
  }

  if (Schema.isSchemaError(error)) {
    return new RegistryRequestFailed({
      reason: "response-decode",
      category: "internal",
      detail: context.incompatibleDetail,
      ...(context.suggestions === undefined ? {} : { suggestions: context.suggestions }),
      cause: error,
    });
  }

  return new RegistryRequestFailed({
    reason: "unclassified",
    category: "internal",
    detail: context.fallbackDetail,
    ...(context.suggestions === undefined ? {} : { suggestions: context.suggestions }),
    cause: error,
  });
};
