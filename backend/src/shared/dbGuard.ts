const ALLOWED_LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

function parsePostgresUrl(rawUrl: string | undefined, label: string): URL {
  if (!rawUrl || !rawUrl.trim()) {
    throw new Error(`${label} is required`);
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Refusing to continue: ${label} is not a valid URL`);
  }

  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error(
      `Refusing to continue: unsupported database protocol "${parsed.protocol}"`
    );
  }

  return parsed;
}

export function isLocalDatabaseHost(rawUrl: string | undefined): boolean {
  try {
    const parsed = parsePostgresUrl(rawUrl, 'DATABASE_URL');
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_LOCAL_HOSTS.has(host)) {
      return false;
    }

    const queryHost = parsed.searchParams.get('host');
    if (queryHost) {
      const normalized = queryHost.toLowerCase();
      if (!ALLOWED_LOCAL_HOSTS.has(normalized) && !normalized.startsWith('/')) {
        return false;
      }
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Guards destructive test helpers (truncate, migrate deploy in tests) so they
 * can never accidentally run against a remote or non-test database.
 */
export function assertSafeTestDatabaseUrl(rawUrl: string | undefined): string {
  const parsed = parsePostgresUrl(rawUrl, 'TEST_DATABASE_URL');

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_LOCAL_HOSTS.has(host) || !isLocalDatabaseHost(rawUrl)) {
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

  return rawUrl!;
}

/**
 * Guards the destructive dev seed (prisma/seed.ts). It must NEVER run against
 * a non-local database host, regardless of NODE_ENV or any override flag.
 */
export function assertSafeDevSeedDatabaseUrl(
  rawUrl: string | undefined,
  env: NodeJS.ProcessEnv = process.env
): string {
  if (env.NODE_ENV === 'production') {
    throw new Error('Refusing to run prisma/seed.ts when NODE_ENV is production');
  }

  const parsed = parsePostgresUrl(rawUrl, 'DATABASE_URL');

  if (!isLocalDatabaseHost(rawUrl)) {
    throw new Error(
      `Refusing to run destructive dev seed against non-local database host "${parsed.hostname}". prisma/seed.ts only allows localhost/127.0.0.1/::1 regardless of NODE_ENV.`
    );
  }

  return rawUrl!;
}

/**
 * Guards demo seeding (src/scripts/seed-demo.ts).
 * - Always refuses invalid/missing DATABASE_URL.
 * - Refuses any non-local database host by default, whatever NODE_ENV says,
 *   unless CONFIRM_DEMO_SEED=YES is explicitly provided.
 * - Also refuses NODE_ENV=production unless CONFIRM_DEMO_SEED=YES is set.
 */
export function assertCanRunDemoSeed(env: NodeJS.ProcessEnv = process.env): void {
  const parsed = parsePostgresUrl(env.DATABASE_URL, 'DATABASE_URL');
  const isLocal = isLocalDatabaseHost(env.DATABASE_URL);
  const confirmed = env.CONFIRM_DEMO_SEED === 'YES';

  if (!isLocal && !confirmed) {
    throw new Error(
      `Refusing to run demo seed against non-local database host "${parsed.hostname}". Set CONFIRM_DEMO_SEED=YES only if you explicitly intend to seed this remote database.`
    );
  }

  if (env.NODE_ENV === 'production' && !confirmed) {
    throw new Error(
      'Refusing to run demo seed in production. Set CONFIRM_DEMO_SEED=YES only if you explicitly intend to populate demo data.'
    );
  }
}
