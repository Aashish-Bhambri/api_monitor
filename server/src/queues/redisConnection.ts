import "dotenv/config";
import { Redis, type RedisOptions } from "ioredis";
import type { ConnectionOptions } from "bullmq";

/**
 * Redis connection for BullMQ. Configure with REDIS_URL, e.g.
 *   redis://localhost:6379
 *   rediss://default:<password>@<host>.upstash.io:6379
 *
 * No credentials are hard-coded: without REDIS_URL the queue and worker are
 * disabled and the API still runs (checks just won't be scheduled).
 */
function parseRedisConfig(): { options: RedisOptions; url: string } | null {
    let raw = (process.env.REDIS_URL || "").trim();
    if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) raw = raw.slice(1, -1).trim();
    if (!raw) return null;
    if (raw.startsWith("http://") || raw.startsWith("https://")) {
        console.error("REDIS_URL must be a redis:// or rediss:// URL (not the Upstash REST URL). Queue disabled.");
        return null;
    }
    if (!raw.includes("://")) raw = `rediss://${raw}`;

    try {
        const parsed = new URL(raw);
        const host = parsed.hostname;
        const options: RedisOptions = {
            host,
            port: Number(parsed.port || 6379),
            connectTimeout: 4000,
            maxRetriesPerRequest: null,
        };
        if (parsed.username) options.username = decodeURIComponent(parsed.username);
        if (parsed.password) options.password = decodeURIComponent(parsed.password);
        if (parsed.protocol === "rediss:" || host.endsWith("upstash.io")) options.tls = { servername: host };
        return { options, url: raw };
    } catch (err) {
        console.error("Invalid REDIS_URL, queue disabled:", err instanceof Error ? err.message : err);
        return null;
    }
}

const config = parseRedisConfig();

export const redisEnabled = config !== null;
export const redisOptions = (config?.options ?? null) as ConnectionOptions | null;

/** Lazily created connection for the standalone worker process. */
let _workerConn: Redis | null = null;
export function getWorkerRedisConnection(): Redis | null {
    if (!config) return null;
    _workerConn ??= new Redis(config.url, { maxRetriesPerRequest: null, lazyConnect: true, connectTimeout: 4000 });
    return _workerConn;
}
