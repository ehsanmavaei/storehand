export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    try {
      const { getEnv } = await import("./lib/env");
      getEnv();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Invalid environment variables.";
      console.error(message);
      process.exit(1);
    }
  }
}
