const TEST_DATABASE_NAME = "storehand_test";

export function databaseNameFromUrl(connectionString: string): string {
  const url = new URL(connectionString);
  return decodeURIComponent(url.pathname.replace(/^\//, ""));
}

export function withDatabaseName(
  connectionString: string,
  databaseName: string,
): string {
  const url = new URL(connectionString);
  url.pathname = `/${databaseName}`;
  return url.toString();
}

export function assertSafeTestDatabaseUrl(
  testDatabaseUrl: string,
  developmentDatabaseUrl?: string,
): void {
  const testName = databaseNameFromUrl(testDatabaseUrl);
  if (testName !== TEST_DATABASE_NAME) {
    throw new Error(
      `Tests must use the ${TEST_DATABASE_NAME} database. Refusing to run against ${testName || "an unnamed database"}.`,
    );
  }

  if (
    developmentDatabaseUrl &&
    databaseNameFromUrl(developmentDatabaseUrl) === TEST_DATABASE_NAME
  ) {
    throw new Error(
      "DATABASE_URL must not point at the test database.",
    );
  }

  if (developmentDatabaseUrl && testDatabaseUrl === developmentDatabaseUrl) {
    throw new Error(
      "TEST_DATABASE_URL must not be the same as DATABASE_URL.",
    );
  }
}

export function getTestDatabaseUrl(): string {
  const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
  if (!testDatabaseUrl) {
    throw new Error(
      "Missing TEST_DATABASE_URL. Tests use a separate database so development data is never erased.",
    );
  }

  assertSafeTestDatabaseUrl(testDatabaseUrl, process.env.DATABASE_URL?.trim());
  return testDatabaseUrl;
}

export function getTestMigrationUrl(): string {
  const directUrl = process.env.DATABASE_URL_DIRECT?.trim();
  if (!directUrl) {
    throw new Error("Missing DATABASE_URL_DIRECT.");
  }

  getTestDatabaseUrl();
  const migrationUrl = withDatabaseName(directUrl, TEST_DATABASE_NAME);
  assertSafeTestDatabaseUrl(migrationUrl, process.env.DATABASE_URL?.trim());
  return migrationUrl;
}
