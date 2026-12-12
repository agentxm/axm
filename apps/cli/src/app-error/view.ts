import * as textFormat from "../screen/paint-text.js";
import {
  collectSensitiveStrings,
  redactCredentialText,
  redactCredentialValue,
} from "@agentxm/host-primitives";
import { type ErrorCode, type FailureSuggestedAction } from "@agentxm/workspace-kernel/operations";

import {
  exitPhrase,
  factParts,
  paintText,
  type Lines,
  type FormatLine,
  type Field,
  type SummaryPart,
  type Text,
} from "../screen/index.js";
import { type AppError, effectiveSuggestionsFor, exitCodeFor } from "./app-error.js";
import { serializeErrorCauseChain } from "./cause-chain.js";
import { redactSuggestedAction } from "./secret-redaction.js";

const defaultRenderOptions: { readonly verbose: boolean; readonly debug: boolean } = {
  verbose: false,
  debug: false,
};

const getStringField = (value: unknown, field: string): string | undefined => {
  if (value === null || value === undefined || typeof value !== "object") {
    return undefined;
  }

  const fieldValue: unknown = Reflect.get(value, field);
  return typeof fieldValue === "string" ? fieldValue : undefined;
};

const getRequestId = (error: AppError): string | undefined =>
  error.metadata?.response?.requestId ??
  getStringField(error.metadata?.response?.body, "requestId");

const getRegistryUrl = (error: AppError): string | undefined =>
  error.metadata?.request?.service === "registry" ? error.metadata.request.url : undefined;

const formatRegistryLocation = (url: string, secrets: ReadonlyArray<string>): string => {
  try {
    return redactCredentialText(new URL(url).origin, { secrets });
  } catch {
    return redactCredentialText(url, { secrets });
  }
};

const formatRegistryRequest = (
  error: AppError,
  secrets: ReadonlyArray<string>,
): string | undefined => {
  const request = error.metadata?.request;
  if (request === undefined || request.service !== "registry") {
    return undefined;
  }
  return redactCredentialText(
    request.method === undefined ? request.url : `${request.method} ${request.url}`,
    { secrets },
  );
};

const formatResponseBody = (
  body: unknown,
  secrets: ReadonlyArray<string>,
): ReadonlyArray<string> => {
  try {
    return JSON.stringify(redactCredentialValue(body, { secrets }), null, 2).split("\n");
  } catch {
    return ["[unserializable response body]"];
  }
};

const suggestionsNode = (
  suggestions: ReadonlyArray<FailureSuggestedAction>,
  secrets: ReadonlyArray<string>,
): FormatLine | undefined =>
  suggestions.length === 0
    ? undefined
    : textFormat.next({
        actions: suggestions.map((suggestion) => redactSuggestedAction(suggestion, secrets)),
      });

const formatCause = (
  error: AppError,
  options: { readonly verbose: boolean; readonly debug: boolean },
  secrets: ReadonlyArray<string>,
): Lines => {
  const chain = serializeErrorCauseChain(error.cause, { debug: options.debug, secrets });
  const detail = redactCredentialText(error.detail, { secrets });
  const evidence: Array<FormatLine> = [];
  const traces: Array<FormatLine> = [];
  for (const item of chain) {
    const code = item.code === undefined ? "" : ` (${item.code})`;
    const message =
      item.message === detail || item.message === item._tag ? "" : `: ${item.message}`;
    evidence.push(textFormat.paragraph({ text: `Cause: ${item._tag}${message}${code}` }));
    if (item.stack !== undefined) {
      traces.push(
        ...item.stack.split("\n").map((line) => textFormat.paragraph({ text: line.trim() })),
      );
    }
  }
  if (traces.length > 0) evidence.push(textFormat.section({ title: "Stack:", children: traces }));
  return evidence;
};

/**
 * The dim aside every problem title carries at the value column: the stable
 * code a script matches on and the process exit code it will see.
 */
const problemAside = (code: ErrorCode): ReadonlyArray<SummaryPart> =>
  factParts([code, exitPhrase(exitCodeFor(code))]);

/** The reason, with how many attempts it took when a retry policy ran out. */
const reasonText = (error: AppError, secrets: ReadonlyArray<string>): Text => {
  const detail = redactCredentialText(error.detail, { secrets });
  const attempts = error.metadata?.requestPolicy?.attemptCount;
  return attempts === undefined || attempts < 2
    ? detail
    : [{ text: detail }, { text: ` (${String(attempts)} attempts)`, tone: "dim" }];
};

/**
 * One problem shape for every error kind: a title with its code and exit code
 * as an aside, the reason, the inputs and identifiers as fields, and every
 * recovery as a copyable `next` command. Verbose and debug levels add the
 * request, the response, and the cause chain beneath the fields.
 */
export const appErrorDoc = (
  error: AppError,
  options: { readonly verbose: boolean; readonly debug: boolean } = defaultRenderOptions,
): Lines => {
  const secrets = collectSensitiveStrings(error.metadata);
  const requestId = getRequestId(error);
  const registryUrl = getRegistryUrl(error);
  const detailed = options.verbose || options.debug;
  const title = redactCredentialText(error.title, { secrets });
  const fields: Array<Field> = (error.inputs ?? []).map((input) => ({
    label: redactCredentialText(input.label, { secrets }),
    value: redactCredentialText(input.value, { secrets }),
  }));
  const children: Array<FormatLine> = [];
  if (error.diagnosticId !== undefined)
    fields.push({
      label: "Diagnostic ID",
      value: [{ text: error.diagnosticId, kind: "identifier" }],
    });

  if (registryUrl !== undefined) {
    fields.push({ label: "Registry", value: formatRegistryLocation(registryUrl, secrets) });
  }

  if (detailed) {
    const registryRequest = formatRegistryRequest(error, secrets);
    if (registryRequest !== undefined) {
      fields.push({ label: "Request", value: registryRequest });
    }
  }

  if (requestId !== undefined && (detailed || error.code === "internal")) {
    fields.push({
      label: "Request ID",
      value: [{ text: redactCredentialText(requestId, { secrets }), kind: "identifier" }],
    });
  }

  // A failure about its inputs states them as fields, which say more than
  // the sentence its detail spells for the machine envelope.
  const unexpected =
    error.code === "internal" &&
    error.cause instanceof Error &&
    error.detail === error.cause.message;
  if (unexpected && !options.debug) {
    children.push(
      textFormat.paragraph({
        text: "AXM stopped unexpectedly. Use --debug for technical details.",
      }),
    );
  } else if (
    error.inputs === undefined &&
    redactCredentialText(error.detail, { secrets }) !== title
  ) {
    children.push(textFormat.paragraph({ text: reasonText(error, secrets) }));
  }
  if (fields.length > 0) children.push(textFormat.fields({ fields }));

  const next = suggestionsNode(effectiveSuggestionsFor(error), secrets);
  const evidence: Array<FormatLine> = [];
  if (detailed) {
    const responseBody = error.metadata?.response?.body;
    if (responseBody !== undefined) {
      evidence.push(
        textFormat.section({
          title: "Response",
          children: [
            textFormat.raw({ content: formatResponseBody(responseBody, secrets).join("\n") }),
          ],
        }),
      );
    }
    evidence.push(...formatCause(error, options, secrets));
  }

  return [
    textFormat.callout({
      tone: "error",
      title,
      aside: problemAside(error.code),
      ...(children.length === 0 ? {} : { children }),
    }),
    ...(next === undefined ? [] : [next]),
    ...evidence,
  ];
};

export const renderAppError = (
  error: AppError,
  options: { readonly verbose: boolean; readonly debug: boolean } = defaultRenderOptions,
): string => paintText(appErrorDoc(error, options), { width: 160, colors: false }).join("\n");
