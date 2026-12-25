const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function isMutatingMethod(method: string): boolean {
  return MUTATING_METHODS.has(method.toUpperCase());
}

export function allowedAppOrigin(baseUrl: string): string {
  return new URL(baseUrl).origin;
}

export function requestOrigin(headers: Headers): string | null {
  const origin = headers.get("origin")?.trim();
  if (origin) {
    return origin;
  }

  const referer = headers.get("referer")?.trim();
  if (!referer) {
    return null;
  }

  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}

export function isAllowedMutatingRequest(
  method: string,
  headers: Headers,
  baseUrl: string,
): boolean {
  if (!isMutatingMethod(method)) {
    return true;
  }

  const origin = requestOrigin(headers);
  return origin === allowedAppOrigin(baseUrl);
}
