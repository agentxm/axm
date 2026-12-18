import * as path from "node:path";
import { expect, it } from "vitest";
import { fixtureEnvironment } from "./environment.js";

it("keeps terminal preferences and excludes host agents, credentials, proxies and tracing", () => {
  const parent = {
    HOME: "host",
    PATH: "host",
    AXM_USER_HOME: "host",
    AXM_TOKEN: "host",
    AXM_TOKEN_FILE: "host",
    HTTP_PROXY: "host",
    CI: "host",
    OTEL_EXPORTER_OTLP_ENDPOINT: "host",
    ACTIONS_ID_TOKEN_REQUEST_TOKEN: "host",
    GIT_DIR: "host",
    TERM: "screen",
    AXM_THEME: "dark",
    AXM_NO_ANIMATION: "1",
    FORCE_COLOR: "1",
  };
  const env = fixtureEnvironment("isolated", { ascii: true, plain: true }, parent);
  expect(Object.values(env)).not.toContain("host");
  expect(env).toMatchObject({
    HOME: "isolated",
    AXM_USER_HOME: "isolated",
    PATH: path.join("isolated", "bin"),
    TERM: "screen",
    AXM_THEME: "dark",
    AXM_NO_ANIMATION: "1",
    AXM_ASCII: "1",
    NO_COLOR: "1",
    AXM_TELEMETRY: "0",
    SSH_CLIENT: "fixture",
  });
  expect(env["FORCE_COLOR"]).toBeUndefined();
});
