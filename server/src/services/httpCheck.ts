import axios, { type Method } from "axios";
import net from "node:net";
import { assertPublicUrl, BlockedTargetError, guardedHttpAgent, guardedHttpsAgent, isPrivateIp, privateTargetsAllowed } from "../lib/netGuard.js";
import { isExpectedStatus, MAX_TIMEOUT_MS } from "../lib/validation.js";

export const DEFAULT_TIMEOUT_MS = 10_000;

const MAX_BODY_CHARS = 100_000;

export interface HttpRequestSpec {
    url: string;
    method: string;
    headers?: Record<string, string> | null;
    body?: string | null;
    timeoutMs?: number | null;
    expectedStatus?: string | null;
}

export interface HttpResult {
    ok: boolean;
    statusCode: number | null;
    statusText: string;
    responseTime: number;
    size: number;
    headers: Record<string, string>;
    body: string;
    truncated: boolean;
    error?: string;
}

/**
 * Performs one HTTP request through the SSRF-guarded agents.
 * Never throws: network failures come back as { ok: false, error }.
 */
export async function performRequest(spec: HttpRequestSpec, opts: { keepBody?: boolean } = {}): Promise<HttpResult> {
    const timeout = Math.min(Math.max(spec.timeoutMs ?? DEFAULT_TIMEOUT_MS, 1000), MAX_TIMEOUT_MS);
    const method = spec.method.toUpperCase();
    const start = performance.now();
    try {
        // IP-literal hosts skip DNS (and so the agent's guarded lookup) — check every request up front.
        // This also covers monitors saved before the SSRF guard existed.
        await assertPublicUrl(spec.url);
        const response = await axios({
            url: spec.url,
            method: method as Method,
            headers: { "user-agent": "api-monitor/1.0", ...(spec.headers ?? {}) },
            data: method === "GET" || method === "HEAD" || !spec.body ? undefined : spec.body,
            timeout,
            validateStatus: () => true,
            responseType: "text",
            transformResponse: (d) => d,
            maxContentLength: 5 * 1024 * 1024,
            maxRedirects: 5,
            httpAgent: guardedHttpAgent,
            httpsAgent: guardedHttpsAgent,
            proxy: false,
            // Redirects to IP literals skip DNS, so check them here too.
            beforeRedirect: (options: Record<string, any>) => {
                const host = String(options.hostname ?? "").replace(/^\[|\]$/g, "");
                if (!privateTargetsAllowed() && net.isIP(host) && isPrivateIp(host)) {
                    throw new BlockedTargetError(`Redirect to private address ${host} blocked`);
                }
            },
        });
        const responseTime = Math.round(performance.now() - start);
        const text = typeof response.data === "string" ? response.data : "";
        const headers: Record<string, string> = {};
        for (const [k, v] of Object.entries(response.headers ?? {})) if (v != null) headers[k] = Array.isArray(v) ? v.join(", ") : String(v);
        const keep = opts.keepBody ?? false;
        return {
            ok: isExpectedStatus(response.status, spec.expectedStatus ?? null),
            statusCode: response.status,
            statusText: response.statusText ?? "",
            responseTime,
            size: Buffer.byteLength(text),
            headers,
            body: keep ? text.slice(0, MAX_BODY_CHARS) : "",
            truncated: keep && text.length > MAX_BODY_CHARS,
        };
    } catch (error: any) {
        const cause = error?.cause instanceof BlockedTargetError ? error.cause : error;
        return {
            ok: false,
            statusCode: error?.response?.status ?? null,
            statusText: "",
            responseTime: Math.round(performance.now() - start),
            size: 0,
            headers: {},
            body: "",
            truncated: false,
            error: cause instanceof BlockedTargetError
                ? cause.message
                : error?.code
                  ? `${error.code}: ${error.message}`
                  : error?.message || "Request failed",
        };
    }
}
