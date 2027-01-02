import * as Sentry from "@sentry/browser";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

/** Sends browser errors to Sentry when a DSN is set at build time; otherwise does nothing. */
export function startMonitoring() {
  if (!dsn || Sentry.isInitialized()) return;
  Sentry.init({
    dsn,
    environment: process.env.NEXT_PUBLIC_APP_ENV ?? "local",
    release: process.env.NEXT_PUBLIC_APP_VERSION,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    beforeBreadcrumb: () => null,
    beforeSend: scrubEvent,
  });
}

/** Removes personal data: what people typed, searched for or were looking at. */
export function scrubEvent(event: Sentry.ErrorEvent): Sentry.ErrorEvent {
  delete event.user;
  delete event.breadcrumbs;
  delete event.extra;
  if (event.request?.url) {
    event.request = { url: event.request.url.split(/[?#]/)[0] };
  } else {
    delete event.request;
  }
  return event;
}

export function reportError(error: unknown) {
  Sentry.captureException(error);
}
