import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";
import { getDb } from "@/server/db/client";
import {
  DEMO_COOKIE_NAME,
  DEMO_TTL_MS,
  demoCookieSecure,
  readVisitorIp,
} from "@/server/demo/crypto";
import {
  DemoLimitError,
  DemoUnavailableError,
  startDemoStore,
} from "@/server/services/demo";

export async function POST(request: Request) {
  const env = getEnv();
  const cookieHeader = request.headers.get("cookie") ?? "";
  const existingToken = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${DEMO_COOKIE_NAME}=`))
    ?.slice(DEMO_COOKIE_NAME.length + 1);

  try {
    const result = await startDemoStore(getDb(), {
      ip: readVisitorIp(request.headers),
      rateLimitSecret: env.RATE_LIMIT_SECRET,
      existingToken: existingToken ? decodeURIComponent(existingToken) : null,
    });

    const response = NextResponse.redirect(new URL("/app/products", request.url), 303);
    response.cookies.set({
      name: DEMO_COOKIE_NAME,
      value: result.token,
      httpOnly: true,
      secure: demoCookieSecure(),
      sameSite: "lax",
      path: "/",
      maxAge: Math.floor(DEMO_TTL_MS / 1000),
    });
    return response;
  } catch (error) {
    const code =
      error instanceof DemoLimitError
        ? "demo-limit"
        : error instanceof DemoUnavailableError
          ? "demo-unavailable"
          : "demo-failed";
    return NextResponse.redirect(new URL(`/?error=${code}`, request.url), 303);
  }
}
