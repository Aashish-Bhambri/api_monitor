import { afterEach, describe, expect, it } from "vitest";
import { assertPublicUrl, BlockedTargetError, isPrivateIp } from "../../src/lib/netGuard.js";

describe("isPrivateIp", () => {
    it.each([
        "127.0.0.1",
        "127.255.0.9",
        "10.1.2.3",
        "172.16.0.1",
        "172.31.255.255",
        "192.168.1.1",
        "169.254.169.254", // cloud metadata
        "100.64.0.1",
        "0.0.0.0",
        "224.0.0.1",
        "255.255.255.255",
        "::1",
        "::",
        "fc00::1",
        "fd12:3456::1",
        "fe80::1",
        "ff02::1",
        "::ffff:127.0.0.1",
        "::ffff:7f00:1",
        "::ffff:169.254.169.254",
        "64:ff9b::a9fe:a9fe", // NAT64 of 169.254.169.254
        "2001:db8::1",
    ])("blocks %s", (ip) => {
        expect(isPrivateIp(ip)).toBe(true);
    });

    it.each(["8.8.8.8", "1.1.1.1", "172.32.0.1", "192.169.0.1", "100.128.0.1", "2606:4700:4700::1111", "::ffff:8.8.8.8"])("allows %s", (ip) => {
        expect(isPrivateIp(ip)).toBe(false);
    });

    it("treats non-IPs as blocked", () => {
        expect(isPrivateIp("not-an-ip")).toBe(true);
    });
});

describe("assertPublicUrl", () => {
    afterEach(() => {
        process.env.ALLOW_PRIVATE_TARGETS = "false";
    });

    it.each([
        "http://localhost:5000/api",
        "http://api.localhost/",
        "http://127.0.0.1/",
        "http://[::1]:8080/",
        "http://169.254.169.254/latest/meta-data/",
        "http://[::ffff:127.0.0.1]/",
        "http://10.0.0.5/admin",
        "http://metadata.google.internal/",
        "http://printer.local/",
    ])("rejects %s", async (url) => {
        await expect(assertPublicUrl(url)).rejects.toBeInstanceOf(BlockedTargetError);
    });

    it.each(["ftp://example.com/file", "file:///etc/passwd", "javascript:alert(1)", "not a url"])("rejects non-http URL %s", async (url) => {
        await expect(assertPublicUrl(url)).rejects.toBeInstanceOf(BlockedTargetError);
    });

    it("rejects URLs with embedded credentials", async () => {
        await expect(assertPublicUrl("https://user:pass@8.8.8.8/")).rejects.toThrow(/credentials/);
    });

    it("allows public IP literals", async () => {
        await expect(assertPublicUrl("https://8.8.8.8/dns-query")).resolves.toBeInstanceOf(URL);
    });

    it("can be disabled for local development", async () => {
        process.env.ALLOW_PRIVATE_TARGETS = "true";
        await expect(assertPublicUrl("http://127.0.0.1:3000/")).resolves.toBeInstanceOf(URL);
    });
});
