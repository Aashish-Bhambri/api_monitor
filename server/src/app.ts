import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import * as Sentry from "@sentry/node";
import authRoute from "./route/authRoute.js";
import projectRoute from "./route/projectRoute.js";
import monitorRoute from "./route/monitorRoute.js";
import { sentryEnabled } from "./instrument.js";

/** The Express app without side effects (no listen, no workers) — imported by tests. */
export function createApp() {
    const app = express();

    // Behind Vercel / a reverse proxy: trust the first hop so req.ip (rate limits) is the client.
    app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS ?? 1));
    app.disable("x-powered-by");

    app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: "cross-origin" } }));
    app.use(express.json({ limit: "200kb" }));
    app.use(cookieParser());

    // Allowed browser origins: CLIENT_URL and CLIENT_URL_2 (e.g. production + preview frontend).
    const allowedOrigins = [process.env.CLIENT_URL, process.env.CLIENT_URL_2]
        .filter((origin): origin is string => Boolean(origin))
        .map((origin) => origin.replace(/\/$/, ""));
    app.use(
        cors({
            origin: allowedOrigins,
            credentials: true,
        }),
    );

    app.get("/", (_req, res) => {
        res.status(200).json({ status: "ok", message: "API Monitor Server is running" });
    });

    app.get("/api/health", (_req, res) => {
        res.status(200).json({
            status: "ok",
            isVercel: !!process.env.VERCEL,
            hasDbUrl: !!(process.env.DATABASE_URL || process.env.STORAGE_DATABASE_URL_POOLED),
            hasRedisUrl: !!process.env.REDIS_URL,
        });
    });

    app.use("/api/auth", authRoute);
    app.use("/api/projects", projectRoute);
    app.use("/api/monitors", monitorRoute);

    app.use("/api", (_req, res) => {
        res.status(404).json({ success: false, message: "Not found" });
    });

    if (sentryEnabled) Sentry.setupExpressErrorHandler(app);

    // Last-resort error handler: JSON, never a stack trace.
    app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
        if (err?.type === "entity.parse.failed") {
            res.status(400).json({ success: false, message: "Invalid JSON body" });
            return;
        }
        if (err?.type === "entity.too.large") {
            res.status(413).json({ success: false, message: "Request body too large" });
            return;
        }
        console.error("Unhandled error:", err);
        res.status(500).json({ success: false, message: "Internal server error" });
    });

    return app;
}
