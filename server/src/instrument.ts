// Must be imported before anything else so Sentry can instrument Express/HTTP.
import "dotenv/config";
import * as Sentry from "@sentry/node";

export const sentryEnabled = !!process.env.SENTRY_DSN;

if (sentryEnabled) {
    Sentry.init({
        dsn: process.env.SENTRY_DSN,
        environment: process.env.SENTRY_ENVIRONMENT || process.env.VERCEL_ENV || process.env.NODE_ENV || "development",
        release: process.env.SENTRY_RELEASE || process.env.VERCEL_GIT_COMMIT_SHA,
        tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0.1),
        beforeSend(event) {
            // Never ship credentials to Sentry
            if (event.request?.headers) {
                delete event.request.headers.authorization;
                delete event.request.headers.cookie;
            }
            if (event.request?.data && typeof event.request.data === "object") {
                for (const k of ["password", "currentPassword", "newPassword", "token"]) delete (event.request.data as Record<string, unknown>)[k];
            }
            return event;
        },
    });
}
