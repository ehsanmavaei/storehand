import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { getEnv } from "@/lib/env";

const IV_BYTES = 12;

function encryptionKey(): Buffer {
  return createHash("sha256").update(getEnv().KEY_ENCRYPTION_SECRET).digest();
}

export function lastFourOfKey(apiKey: string): string {
  const trimmed = apiKey.trim();
  if (trimmed.length < 4) {
    throw new Error("The AI key is too short.");
  }
  return trimmed.slice(-4);
}

export function encryptApiKey(apiKey: string): {
  encryptedKey: string;
  iv: string;
  authTag: string;
  lastFour: string;
} {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(apiKey.trim(), "utf8"),
    cipher.final(),
  ]);

  return {
    encryptedKey: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"),
    lastFour: lastFourOfKey(apiKey),
  };
}

export function decryptApiKey(input: {
  encryptedKey: string;
  iv: string;
  authTag: string;
}): string {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    encryptionKey(),
    Buffer.from(input.iv, "base64"),
  );
  decipher.setAuthTag(Buffer.from(input.authTag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(input.encryptedKey, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

export function redactSecret(text: string, secret: string): string {
  if (!secret) {
    return text;
  }
  return text.split(secret).join("[redacted]");
}
