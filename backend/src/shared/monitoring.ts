import * as Sentry from '@sentry/node';

/** Sends unexpected errors to Sentry when SENTRY_DSN is set; otherwise does nothing. */
export function startMonitoring(config: {
  SENTRY_DSN?: string;
  APP_ENV: string;
  APP_VERSION: string;
}): void {
  if (!config.SENTRY_DSN) return;
  Sentry.init({
    dsn: config.SENTRY_DSN,
    environment: config.APP_ENV,
    release: config.APP_VERSION,
    // Everything is collected unless it is switched off here.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
    },
    beforeSend: scrubEvent,
    beforeBreadcrumb: () => null,
  });
}

/** Keeps the error type and the place in the code, and drops everything about people. */
export function scrubEvent(event: Sentry.ErrorEvent): Sentry.ErrorEvent {
  delete event.user;
  delete event.request;
  delete event.breadcrumbs;
  delete event.extra;
  delete event.server_name;
  for (const exception of event.exception?.values ?? []) {
    // Database messages can contain the values that were being saved.
    if (!exception.value?.startsWith('Nightly stock check')) exception.value = '[redacted]';
    for (const frame of exception.stacktrace?.frames ?? []) delete frame.vars;
  }
  return event;
}

export function reportError(err: unknown, requestId?: string | null): void {
  Sentry.captureException(err, requestId ? { tags: { requestId } } : undefined);
}

/** Waits for errors still being sent, before the process ends. */
export async function flushMonitoring(): Promise<void> {
  await Sentry.flush(2_000);
}
