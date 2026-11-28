import type { Response } from "express";
import axios, { type Method } from "axios";
import type { AuthRequest } from "../middleware/authMiddleware.js";

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"] as const;
const MAX_BODY_CHARS = 100_000;

// POST /api/monitors/test-url
// Sends a one-off request (nothing is saved). Used by the API tester and the
// "Send test request" button in the new-monitor dialog.
export const testUrl = async (req: AuthRequest, res: Response): Promise<void> => {
    if (typeof req.userId !== "number") { res.status(401).json({ success: false, message: "Unauthorized" }); return; }

    const { url, method = "GET", headers, body } = req.body ?? {};
    const upperMethod = typeof method === "string" ? method.toUpperCase() : "";

    let parsed: URL;
    try {
        parsed = new URL(String(url));
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("protocol");
    } catch {
        res.status(400).json({ success: false, message: "A valid http(s) URL is required" });
        return;
    }
    if (!METHODS.includes(upperMethod as (typeof METHODS)[number])) {
        res.status(400).json({ success: false, message: `method must be one of ${METHODS.join(", ")}` });
        return;
    }

    const safeHeaders: Record<string, string> = {};
    if (headers && typeof headers === "object") {
        for (const [k, v] of Object.entries(headers)) if (typeof v === "string" && k.trim()) safeHeaders[k.trim()] = v;
    }

    const start = performance.now();
    try {
        const response = await axios({
            url: parsed.toString(),
            method: upperMethod as Method,
            headers: { "user-agent": "api-monitor/1.0", ...safeHeaders },
            data: body === undefined || body === "" ? undefined : body,
            timeout: 10000,
            validateStatus: () => true,
            responseType: "text",
            transformResponse: (d) => d,
            maxContentLength: 5 * 1024 * 1024,
        });
        const responseTime = Math.round(performance.now() - start);
        const text = typeof response.data === "string" ? response.data : "";

        res.status(200).json({
            success: true,
            result: {
                ok: response.status >= 200 && response.status < 400,
                statusCode: response.status,
                statusText: response.statusText,
                responseTime,
                size: Buffer.byteLength(text),
                headers: response.headers,
                body: text.length > MAX_BODY_CHARS ? text.slice(0, MAX_BODY_CHARS) : text,
                truncated: text.length > MAX_BODY_CHARS,
            },
        });
    } catch (error: any) {
        res.status(200).json({
            success: true,
            result: {
                ok: false,
                statusCode: null,
                statusText: "",
                responseTime: Math.round(performance.now() - start),
                size: 0,
                headers: {},
                body: "",
                truncated: false,
                error: error?.code ? `${error.code}: ${error.message}` : error?.message || "Request failed",
            },
        });
    }
};
