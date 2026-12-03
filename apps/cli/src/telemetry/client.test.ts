import * as HttpClient from "effect/http/HttpClient";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { telemetryIngestResponse } from "../test-support/telemetry-harness.js";
import { at, expectRecord } from "../test-support/test-helpers.js";
import { TelemetryClient, TelemetryClientLive, type TelemetryClientService } from "./client.js";
import type { TelemetryFailureReport } from "./payloads.js";

const failure: TelemetryFailureReport = {
  phase: "command",
  kind: "not_found",
  operation: "runtime.command",
  category: "not_found",
  errorClass: "user",
  handled: true,
  command: "setup",
};

const makeMockHttpClient = () => {
  const captured: Array<{ readonly body: unknown }> = [];
  const client = HttpClient.make((request) =>
    Effect.sync(() => {
      const bodyText =
        request.body._tag === "Uint8Array" ? new TextDecoder().decode(request.body.body) : "";
      const body: unknown = bodyText.length > 0 ? JSON.parse(bodyText) : undefined;
      captured.push({ body });
      return telemetryIngestResponse(request, body);
    }),
  );
  return { client, captured };
};

/** One invocation's reporter; it releases, flushing its sends, before this returns. */
const withReporter = (
  client: HttpClient.HttpClient,
  use: (telemetry: TelemetryClientService) => Effect.Effect<void>,
) =>
  TelemetryClient.use(use).pipe(
    Effect.provide(
      Layer.provide(
        TelemetryClientLive({
          mode: "all",
          detectCaller: Effect.succeed("unknown"),
          client: { name: "cli", version: "1.2.3" },
          eventIdFactory: () => "00000000-0000-4000-8000-000000000002",
          deliverInTest: true,
          installationId: "00000000-0000-4000-8000-000000000001",
        }),
        Layer.mergeAll(
          NodeServices.layer,
          Layer.succeed(HttpClient.HttpClient, client),
          ConfigProvider.layer(ConfigProvider.fromEnv({ env: {} })),
        ),
      ),
    ),
  );

describe("TelemetryClientLive error reports", () => {
  it.effect("omits a command that is not a canonical command identity", () =>
    Effect.gen(function* () {
      const mock = makeMockHttpClient();
      yield* withReporter(mock.client, (telemetry) =>
        telemetry.reportError({ ...failure, command: "install --source=/home/operator" }),
      );

      expect(expectRecord(at(mock.captured, 0).body)).not.toHaveProperty("command");
    }),
  );

  it.effect("sends nothing for a report outside the contract's bounds", () =>
    Effect.gen(function* () {
      const mock = makeMockHttpClient();
      yield* withReporter(mock.client, (telemetry) =>
        telemetry.reportError({ ...failure, kind: "Free text from /home/operator" }),
      );

      expect(mock.captured).toEqual([]);
    }),
  );
});
