import { HttpMethod } from "@prisma/client";

/* ---------- Auth ---------- */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(v: unknown): string | null {
    if (typeof v !== "string") return null;
    const e = v.trim().toLowerCase();
    return e.length <= 254 && EMAIL_RE.test(e) ? e : null;
}

/** Returns an error message, or null when the password is acceptable. */
export function passwordProblem(v: unknown): string | null {
    if (typeof v !== "string") return "Password is required";
    if (v.length < 8) return "Password must be at least 8 characters";
    if (Buffer.byteLength(v) > 72) return "Password must be at most 72 bytes";
    if (!/[A-Za-z]/.test(v) || !/\d/.test(v)) return "Password must contain at least one letter and one number";
    if (/^(.)\1+$/.test(v)) return "Password is too simple";
    return null;
}

/* ---------- Monitor settings ---------- */
export const MIN_TIMEOUT_MS = 1000;
export const MAX_TIMEOUT_MS = 30_000;
export const MIN_INTERVAL_S = 30;
export const MAX_INTERVAL_S = 24 * 3600;
const MAX_HEADERS = 20;
const MAX_BODY_BYTES = 64 * 1024;
const FORBIDDEN_HEADERS = new Set(["host", "content-length", "connection", "transfer-encoding", "upgrade", "proxy-authorization", "te", "trailer", "keep-alive"]);

/**
 * Expected status spec: comma-separated codes, ranges or classes.
 *   "200"  "200,204"  "200-299"  "2xx,301"
 * Empty / null means the default: 200–399.
 */
export function parseExpectedStatus(spec: string): [number, number][] | null {
    const out: [number, number][] = [];
    for (const raw of spec.split(",")) {
        const t = raw.trim().toLowerCase();
        if (!t) continue;
        let m: RegExpMatchArray | null;
        if ((m = t.match(/^([1-5])xx$/))) out.push([Number(m[1]) * 100, Number(m[1]) * 100 + 99]);
        else if ((m = t.match(/^(\d{3})\s*-\s*(\d{3})$/))) {
            const a = Number(m[1]), b = Number(m[2]);
            if (a < 100 || b > 599 || a > b) return null;
            out.push([a, b]);
        } else if ((m = t.match(/^(\d{3})$/))) {
            const c = Number(m[1]);
            if (c < 100 || c > 599) return null;
            out.push([c, c]);
        } else return null;
    }
    return out.length ? out : null;
}

export function isExpectedStatus(code: number, spec: string | null): boolean {
    const ranges = spec ? parseExpectedStatus(spec) : null;
    if (!ranges) return code >= 200 && code < 400;
    return ranges.some(([a, b]) => code >= a && code <= b);
}

export interface MonitorSettingsInput {
    method?: HttpMethod;
    interval?: number;
    timeout?: number;
    expectedStatus?: string | null;
    headers?: Record<string, string> | null;
    body?: string | null;
}

type Result<T> = { ok: true; value: T } | { ok: false; message: string };

/** Validates the optional monitor settings in a create/update body. Only keys present are returned. */
export function parseMonitorSettings(body: Record<string, unknown>): Result<MonitorSettingsInput> {
    const v: MonitorSettingsInput = {};

    if (body.method !== undefined) {
        const m = typeof body.method === "string" ? body.method.toUpperCase() : "";
        if (!Object.values(HttpMethod).includes(m as HttpMethod)) {
            return { ok: false, message: `Invalid HTTP method. Allowed: ${Object.values(HttpMethod).join(", ")}` };
        }
        v.method = m as HttpMethod;
    }
    if (body.interval !== undefined) {
        const n = body.interval;
        if (typeof n !== "number" || !Number.isInteger(n) || n < MIN_INTERVAL_S || n > MAX_INTERVAL_S) {
            return { ok: false, message: `interval must be a whole number of seconds between ${MIN_INTERVAL_S} and ${MAX_INTERVAL_S}` };
        }
        v.interval = n;
    }
    if (body.timeout !== undefined) {
        const n = body.timeout;
        if (typeof n !== "number" || !Number.isInteger(n) || n < MIN_TIMEOUT_MS || n > MAX_TIMEOUT_MS) {
            return { ok: false, message: `timeout must be between ${MIN_TIMEOUT_MS} and ${MAX_TIMEOUT_MS} ms` };
        }
        v.timeout = n;
    }
    if (body.expectedStatus !== undefined) {
        if (body.expectedStatus === null || body.expectedStatus === "") v.expectedStatus = null;
        else if (typeof body.expectedStatus !== "string" || body.expectedStatus.length > 100 || !parseExpectedStatus(body.expectedStatus)) {
            return { ok: false, message: 'expectedStatus must look like "200", "200,204", "200-299" or "2xx"' };
        } else v.expectedStatus = body.expectedStatus.replace(/\s+/g, "");
    }
    if (body.headers !== undefined) {
        if (body.headers === null) v.headers = null;
        else {
            const h = parseHeaders(body.headers);
            if (!h.ok) return h;
            v.headers = Object.keys(h.value).length ? h.value : null;
        }
    }
    if (body.body !== undefined) {
        if (body.body === null || body.body === "") v.body = null;
        else if (typeof body.body !== "string") return { ok: false, message: "body must be a string" };
        else if (Buffer.byteLength(body.body) > MAX_BODY_BYTES) return { ok: false, message: "body must be at most 64 KB" };
        else v.body = body.body;
    }
    return { ok: true, value: v };
}

export function parseHeaders(raw: unknown): Result<Record<string, string>> {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return { ok: false, message: "headers must be an object of name → value" };
    const out: Record<string, string> = {};
    const entries = Object.entries(raw as Record<string, unknown>);
    if (entries.length > MAX_HEADERS) return { ok: false, message: `At most ${MAX_HEADERS} headers are allowed` };
    for (const [k, val] of entries) {
        const name = k.trim();
        if (!name) continue;
        if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name)) return { ok: false, message: `Invalid header name: ${name}` };
        if (FORBIDDEN_HEADERS.has(name.toLowerCase())) return { ok: false, message: `Header ${name} cannot be set` };
        if (typeof val !== "string" || /[\r\n]/.test(val) || val.length > 4096) return { ok: false, message: `Invalid value for header ${name}` };
        out[name] = val;
    }
    return { ok: true, value: out };
}
