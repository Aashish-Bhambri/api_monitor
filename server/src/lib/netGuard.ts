import dns from "node:dns";
import net from "node:net";
import http from "node:http";
import https from "node:https";
import type { LookupFunction } from "node:net";

/**
 * SSRF protection: monitors and the API tester must only reach the public internet.
 * Requests to loopback, private, link-local, CGNAT, multicast and other reserved
 * ranges are refused — both up front (assertPublicUrl) and at connect time via a
 * guarded DNS lookup, so DNS rebinding and redirects can't sneak through.
 *
 * Set ALLOW_PRIVATE_TARGETS=true to disable (local development only).
 */

export class BlockedTargetError extends Error {
    code = "BLOCKED_TARGET";
    constructor(message: string) {
        super(message);
    }
}

export const privateTargetsAllowed = () => process.env.ALLOW_PRIVATE_TARGETS === "true";

function ipv4ToInt(ip: string) {
    return ip.split(".").reduce((n, o) => (n << 8) + Number(o), 0) >>> 0;
}
function inV4(ip: string, cidr: string) {
    const [base, bits] = cidr.split("/") as [string, string];
    const mask = Number(bits) === 0 ? 0 : (~0 << (32 - Number(bits))) >>> 0;
    return (ipv4ToInt(ip) & mask) === (ipv4ToInt(base) & mask);
}

const BLOCKED_V4 = [
    "0.0.0.0/8", // "this" network
    "10.0.0.0/8", // private
    "100.64.0.0/10", // carrier-grade NAT
    "127.0.0.0/8", // loopback
    "169.254.0.0/16", // link-local (cloud metadata lives here)
    "172.16.0.0/12", // private
    "192.0.0.0/24", // IETF protocol assignments
    "192.0.2.0/24", // TEST-NET-1
    "192.88.99.0/24", // 6to4 relay
    "192.168.0.0/16", // private
    "198.18.0.0/15", // benchmarking
    "198.51.100.0/24", // TEST-NET-2
    "203.0.113.0/24", // TEST-NET-3
    "224.0.0.0/4", // multicast
    "240.0.0.0/4", // reserved + broadcast
];

/** Expand an IPv6 address to 8 hextets. */
function expandV6(ip: string): number[] | null {
    let addr = ip.toLowerCase().split("%")[0]!;
    // embedded IPv4 (e.g. ::ffff:1.2.3.4)
    const v4 = addr.match(/(\d+\.\d+\.\d+\.\d+)$/);
    if (v4) {
        const n = ipv4ToInt(v4[1]!);
        addr = addr.replace(v4[1]!, `${(n >>> 16).toString(16)}:${(n & 0xffff).toString(16)}`);
    }
    const halves = addr.split("::");
    if (halves.length > 2) return null;
    const head = halves[0] ? halves[0].split(":") : [];
    const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
    const fill = halves.length === 2 ? 8 - head.length - tail.length : 0;
    const parts = [...head, ...Array(fill).fill("0"), ...tail].map((h) => parseInt(h || "0", 16));
    return parts.length === 8 && parts.every((p) => p >= 0 && p <= 0xffff) ? parts : null;
}

export function isPrivateIp(ip: string): boolean {
    const family = net.isIP(ip);
    if (family === 4) return BLOCKED_V4.some((c) => inV4(ip, c));
    if (family === 6) {
        const p = expandV6(ip);
        if (!p) return true;
        if (p.every((x) => x === 0)) return true; // ::
        if (p.slice(0, 7).every((x) => x === 0) && p[7] === 1) return true; // ::1
        // IPv4-mapped (::ffff:a.b.c.d) and IPv4-compatible / NAT64 (64:ff9b::/96) → check the embedded v4
        const isMapped = p.slice(0, 5).every((x) => x === 0) && p[5] === 0xffff;
        const isNat64 = p[0] === 0x64 && p[1] === 0xff9b && p.slice(2, 6).every((x) => x === 0);
        if (isMapped || isNat64) {
            const v4 = `${p[6]! >> 8}.${p[6]! & 0xff}.${p[7]! >> 8}.${p[7]! & 0xff}`;
            return isPrivateIp(v4);
        }
        const first = p[0]!;
        if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
        if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
        if ((first & 0xffc0) === 0xfec0) return true; // fec0::/10 site-local (deprecated)
        if ((first & 0xff00) === 0xff00) return true; // ff00::/8 multicast
        if (first === 0x2001 && p[1] === 0x0db8) return true; // 2001:db8::/32 documentation
        if (first === 0x0100 && p.slice(1, 4).every((x) => x === 0)) return true; // 100::/64 discard
        return false;
    }
    return true; // not an IP at all
}

const BLOCKED_HOSTNAMES = /^(localhost|.*\.localhost|.*\.local|.*\.internal|metadata\.google\.internal)$/i;

function stripBrackets(host: string) {
    return host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;
}

/** Throws BlockedTargetError if the hostname is (or resolves to) a non-public address. */
export async function assertPublicHost(hostname: string): Promise<void> {
    if (privateTargetsAllowed()) return;
    const host = stripBrackets(hostname);
    if (BLOCKED_HOSTNAMES.test(host)) throw new BlockedTargetError(`Requests to ${host} are not allowed`);
    if (net.isIP(host)) {
        if (isPrivateIp(host)) throw new BlockedTargetError(`Requests to private or reserved address ${host} are not allowed`);
        return;
    }
    let addrs: dns.LookupAddress[];
    try {
        addrs = await dns.promises.lookup(host, { all: true, verbatim: true });
    } catch {
        throw new BlockedTargetError(`Could not resolve host ${host}`);
    }
    const bad = addrs.find((a) => isPrivateIp(a.address));
    if (bad) throw new BlockedTargetError(`${host} resolves to a private or reserved address (${bad.address})`);
}

/** Validates scheme + host. Returns the normalized URL. */
export async function assertPublicUrl(raw: string): Promise<URL> {
    let u: URL;
    try {
        u = new URL(raw);
    } catch {
        throw new BlockedTargetError("A valid http(s) URL is required");
    }
    if (u.protocol !== "http:" && u.protocol !== "https:") throw new BlockedTargetError("Only http and https URLs are supported");
    if (u.username || u.password) throw new BlockedTargetError("URLs with embedded credentials are not supported; use headers instead");
    await assertPublicHost(u.hostname);
    return u;
}

/** DNS lookup used by the HTTP agents: refuses to connect to private addresses. */
const guardedLookup: LookupFunction = (hostname, options, callback) => {
    dns.lookup(hostname, { ...options, all: true, verbatim: true }, (err, addresses) => {
        if (err) return (callback as any)(err);
        const list = addresses as dns.LookupAddress[];
        if (!privateTargetsAllowed()) {
            const bad = list.find((a) => isPrivateIp(a.address));
            if (bad) return (callback as any)(new BlockedTargetError(`${hostname} resolves to a private or reserved address (${bad.address})`));
        }
        if ((options as any)?.all) return (callback as any)(null, list);
        const first = list[0];
        if (!first) return (callback as any)(new Error(`No addresses for ${hostname}`));
        (callback as any)(null, first.address, first.family);
    });
};

export const guardedHttpAgent = new http.Agent({ lookup: guardedLookup, keepAlive: false });
export const guardedHttpsAgent = new https.Agent({ lookup: guardedLookup, keepAlive: false });
