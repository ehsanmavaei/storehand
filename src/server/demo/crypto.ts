import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const DEMO_COOKIE_NAME = "storehand_demo";
export const DEMO_TTL_MS = 24 * 60 * 60 * 1000;
export const DEMO_CLEANUP_BATCH = 8;
export const DEMO_CREATION_DAILY_LIMIT = 20;

export function createDemoToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashDemoToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function hashIpAddress(ip: string, secret: string): string {
  return createHmac("sha256", secret).update(ip).digest("hex");
}

export function hashesMatch(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }
  return timingSafeEqual(leftBuffer, rightBuffer);
}

export function utcDay(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function readVisitorIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) {
      return first;
    }
  }

  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp;
  }

  return "unknown";
}

export function demoCookieSecure(): boolean {
  return process.env.NODE_ENV === "production";
}
