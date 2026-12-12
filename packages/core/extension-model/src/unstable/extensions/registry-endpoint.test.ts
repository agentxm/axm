import { describe, expect, expectTypeOf, it } from "vitest";
import {
  decodeRegistryEndpointSync,
  isHttpRegistryEndpoint,
  registryRequestUrl,
  type HttpRegistryEndpoint,
} from "./registry-endpoint.js";

describe("Registry request URLs", () => {
  it("narrows to HTTP origins and preserves encoded path segments", () => {
    const endpoints = [
      decodeRegistryEndpointSync("file:///srv/registry"),
      decodeRegistryEndpointSync("https://Registry.Example.org:443/"),
    ];
    const origins = endpoints.filter(isHttpRegistryEndpoint);
    expectTypeOf(origins).toEqualTypeOf<Array<HttpRegistryEndpoint>>();
    expect(origins.map((endpoint) => registryRequestUrl(endpoint, "/v1/@acme%2Fskills"))).toEqual([
      "https://registry.example.org/v1/@acme%2Fskills",
    ]);
  });

  it("joins a relative API path beneath a local Registry directory", () => {
    const local = decodeRegistryEndpointSync("file:///srv/team%20packages/");
    expect(registryRequestUrl(local, "v1/index")).toBe("file:///srv/team%20packages/v1/index");
  });
});
