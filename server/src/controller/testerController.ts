import type { Response } from "express";
import type { AuthRequest } from "../middleware/authMiddleware.js";
import { assertPublicUrl, BlockedTargetError } from "../lib/netGuard.js";
import { parseMonitorSettings } from "../lib/validation.js";
import { performRequest } from "../services/httpCheck.js";

// POST /api/monitors/test-url
// Sends a one-off request (nothing is saved). Used by the API tester and the
// "Send test request" button in the monitor dialog. SSRF-guarded + rate limited.
export const testUrl = async (req: AuthRequest, res: Response): Promise<void> => {
    if (typeof req.userId !== "number") {
        res.status(401).json({ success: false, message: "Unauthorized" });
        return;
    }
    const body = req.body ?? {};
    const settings = parseMonitorSettings({
        method: body.method ?? "GET",
        ...(body.headers !== undefined && { headers: body.headers }),
        ...(body.body !== undefined && { body: body.body }),
        ...(body.timeout !== undefined && { timeout: body.timeout }),
        ...(body.expectedStatus !== undefined && { expectedStatus: body.expectedStatus }),
    });
    if (!settings.ok) {
        res.status(400).json({ success: false, message: settings.message });
        return;
    }

    let url: URL;
    try {
        url = await assertPublicUrl(String(body.url ?? ""));
    } catch (e) {
        res.status(400).json({ success: false, message: e instanceof BlockedTargetError ? e.message : "A valid http(s) URL is required" });
        return;
    }

    const s = settings.value;
    const result = await performRequest(
        {
            url: url.toString(),
            method: s.method ?? "GET",
            headers: s.headers ?? null,
            body: s.body ?? null,
            timeoutMs: s.timeout ?? null,
            expectedStatus: s.expectedStatus ?? null,
        },
        { keepBody: true },
    );
    res.status(200).json({ success: true, result });
};
