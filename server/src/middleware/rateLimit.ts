import rateLimit, { ipKeyGenerator, type Options } from "express-rate-limit";
import type { Request } from "express";
import type { AuthRequest } from "./authMiddleware.js";

// In-memory store: fine for a single server instance. For several instances,
// plug in a shared store (e.g. rate-limit-redis) so limits are global.

const disabled = () => process.env.RATE_LIMIT_DISABLED === "true";

const json = (message: string): Partial<Options> => ({
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: disabled,
    handler: (_req, res, _next, options) => {
        res.status(options.statusCode).json({ success: false, message });
    },
});

const ip = (req: Request) => ipKeyGenerator(req.ip ?? "unknown");

/** 10 login attempts per 15 min per IP+email (and 30 per IP overall). */
export const loginLimiter = [
    rateLimit({
        windowMs: 15 * 60_000,
        limit: 30,
        keyGenerator: ip,
        ...json("Too many login attempts from this network. Try again in 15 minutes."),
    }),
    rateLimit({
        windowMs: 15 * 60_000,
        limit: 10,
        keyGenerator: (req) => `${ip(req)}:${String(req.body?.email ?? "").trim().toLowerCase()}`,
        ...json("Too many login attempts for this account. Try again in 15 minutes."),
    }),
];

/** 5 signups per hour per IP. */
export const signupLimiter = rateLimit({
    windowMs: 60 * 60_000,
    limit: 5,
    keyGenerator: ip,
    ...json("Too many accounts created from this network. Try again later."),
});

/** Password reset emails: 5 per hour per IP. */
export const passwordResetLimiter = rateLimit({
    windowMs: 60 * 60_000,
    limit: 5,
    keyGenerator: ip,
    ...json("Too many password reset requests. Try again later."),
});

/** Refresh: 60 per 15 min per IP. */
export const refreshLimiter = rateLimit({
    windowMs: 15 * 60_000,
    limit: 60,
    keyGenerator: ip,
    ...json("Too many requests. Slow down."),
});

/** One-off requests (tester + run-check-now): 30 per minute per user. */
export const outboundLimiter = rateLimit({
    windowMs: 60_000,
    limit: 30,
    keyGenerator: (req) => {
        const userId = (req as AuthRequest).userId;
        return typeof userId === "number" ? `user:${userId}` : ip(req);
    },
    ...json("Too many test requests. Wait a minute and try again."),
});
