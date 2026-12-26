/**
 * @vitest-environment node
 */
import { describe, expect, it } from "vitest";
import { decryptApiKey, encryptApiKey } from "@/server/crypto/keys";

describe("AI key encryption", () => {
  it("uses AES-256-GCM with a fresh IV and can decrypt", () => {
    const secret = "sk-live-example-key-9876";
    const first = encryptApiKey(secret);
    const second = encryptApiKey(secret);

    expect(first.lastFour).toBe("9876");
    expect(first.iv).not.toBe(second.iv);
    expect(first.encryptedKey).not.toBe(secret);
    expect(first.encryptedKey).not.toContain(secret);
    expect(decryptApiKey(first)).toBe(secret);
    expect(decryptApiKey(second)).toBe(secret);
  });
});
