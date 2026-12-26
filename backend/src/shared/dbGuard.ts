const ALLOWED_LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/**
 * Guards destructive test helpers (truncate, migrate deploy in tests) so they
 * can never accidentally run against a remote or non-test database.
 */
export function assertSafeTestDatabaseUrl(rawUrl: string | undefined): string {
  if (!rawUrl || !rawUrl.trim()) {
    throw new Error('TEST_DATABASE_URL is required to run tests against a local *_test database');
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Refusing to run tests: TEST_DATABASE_URL is not a valid URL');
  }

  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error(
      `Refusing to run tests: unsupported database protocol "${parsed.protocol}"`
    );
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_LOCAL_HOSTS.has(host)) {
    throw new Error(
      `Refusing to run tests against non-local database host "${parsed.hostname}". Only localhost/127.0.0.1/::1 is allowed.`
    );
  }

  const dbName = parsed.pathname.replace(/^\/+/, '');
  if (!dbName.endsWith('_test')) {
    throw new Error(
      `Refusing to run tests against database "${dbName || '(empty)'}". Database name must end with "_test".`
    );
  }

  return rawUrl;
}
