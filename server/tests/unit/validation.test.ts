import { describe, expect, it } from "vitest";
import { isExpectedStatus, normalizeEmail, parseExpectedStatus, parseMonitorSettings, passwordProblem } from "../../src/lib/validation.js";

describe("passwordProblem", () => {
    it("accepts a reasonable password", () => expect(passwordProblem("hunter22abc")).toBeNull());
    it.each([
        [undefined, /required/],
        ["short1", /at least 8/],
        ["onlyletters", /letter and one number/],
        ["1234567890", /letter and one number/],
        ["a1".repeat(40), /72 bytes/],
    ])("rejects %s", (pw, msg) => expect(passwordProblem(pw)).toMatch(msg));
});

describe("normalizeEmail", () => {
    it("lowercases and trims", () => expect(normalizeEmail("  Jo@Example.COM ")).toBe("jo@example.com"));
    it("rejects garbage", () => {
        expect(normalizeEmail("nope")).toBeNull();
        expect(normalizeEmail(42)).toBeNull();
    });
});

describe("expected status", () => {
    it("defaults to 200–399", () => {
        expect(isExpectedStatus(200, null)).toBe(true);
        expect(isExpectedStatus(302, null)).toBe(true);
        expect(isExpectedStatus(404, null)).toBe(false);
    });
    it("supports codes, ranges and classes", () => {
        expect(parseExpectedStatus("200, 204")).toEqual([[200, 200], [204, 204]]);
        expect(isExpectedStatus(201, "200-299")).toBe(true);
        expect(isExpectedStatus(404, "2xx,404")).toBe(true);
        expect(isExpectedStatus(500, "2xx,404")).toBe(false);
    });
    it("rejects invalid specs", () => {
        expect(parseExpectedStatus("abc")).toBeNull();
        expect(parseExpectedStatus("299-200")).toBeNull();
        expect(parseExpectedStatus("700")).toBeNull();
    });
});

describe("parseMonitorSettings", () => {
    it("parses a full settings object", () => {
        const r = parseMonitorSettings({ method: "post", interval: 60, timeout: 5000, expectedStatus: "2xx", headers: { "X-Key": "1" }, body: "{}" });
        expect(r).toEqual({ ok: true, value: { method: "POST", interval: 60, timeout: 5000, expectedStatus: "2xx", headers: { "X-Key": "1" }, body: "{}" } });
    });
    it.each([
        [{ method: "TRACE" }, /Invalid HTTP method/],
        [{ interval: 5 }, /interval/],
        [{ timeout: 100 }, /timeout/],
        [{ timeout: 60_000 }, /timeout/],
        [{ expectedStatus: "nope" }, /expectedStatus/],
        [{ headers: ["x"] }, /headers/],
        [{ headers: { Host: "evil" } }, /cannot be set/],
        [{ headers: { "X-A": "line\r\nInjected: 1" } }, /Invalid value/],
        [{ body: "x".repeat(70_000) }, /64 KB/],
    ])("rejects %j", (input, msg) => {
        const r = parseMonitorSettings(input as Record<string, unknown>);
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.message).toMatch(msg);
    });
    it("clears optional values with null", () => {
        expect(parseMonitorSettings({ expectedStatus: null, headers: null, body: "" })).toEqual({ ok: true, value: { expectedStatus: null, headers: null, body: null } });
    });
});
