import { describe, expect, it } from "vitest";
import { isAllowedMutatingRequest } from "@/lib/csrf";
import { hashDemoToken, hashIpAddress } from "@/server/demo/crypto";

describe("cross-site request checks", () => {
  it("allows a changing request from this site", () => {
    const headers = new Headers({ origin: "http://localhost:3000" });
    expect(
      isAllowedMutatingRequest("POST", headers, "http://localhost:3000"),
    ).toBe(true);
  });

  it("blocks a changing request from another site", () => {
    const headers = new Headers({ origin: "https://evil.example" });
    expect(
      isAllowedMutatingRequest("POST", headers, "http://localhost:3000"),
    ).toBe(false);
  });
});

describe("demo hashes", () => {
  it("stores a hash of the demo token, not the token itself", () => {
    const token = "demo-token-value";
    expect(hashDemoToken(token)).not.toBe(token);
    expect(hashDemoToken(token)).toHaveLength(64);
  });

  it("stores a keyed hash of the IP address", () => {
    const hash = hashIpAddress("203.0.113.10", "c".repeat(32));
    expect(hash).not.toContain("203.0.113.10");
    expect(hash).toHaveLength(64);
  });
});
