import { inject } from "vitest";

// Runs before each test file, before the app (and Prisma) are imported.
process.env.DATABASE_URL = inject("dbUrl");
process.env.DATABASE_POOL_MAX ??= "1";
process.env.JWT_SECRET = "test-secret-not-for-production";
process.env.NODE_ENV = "test";
process.env.RATE_LIMIT_DISABLED = "true";
process.env.ALLOW_PRIVATE_TARGETS = "false";
process.env.APP_URL = "http://app.test";
// Empty (not deleted): dotenv never overrides existing keys, so .env values can't leak in.
process.env.REDIS_URL = ""; // no queue/worker in tests
process.env.SENTRY_DSN = "";
process.env.RESEND_API_KEY = "";
process.env.MAIL_FROM = "";
