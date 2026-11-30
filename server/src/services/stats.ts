import { Prisma } from "@prisma/client";
import { prisma } from "../db/db.js";

export const RANGES = { "1h": 3600, "24h": 86_400, "7d": 7 * 86_400, "30d": 30 * 86_400 } as const;
export type RangeKey = keyof typeof RANGES;
export const isRange = (v: unknown): v is RangeKey => typeof v === "string" && v in RANGES;

const BUCKETS = 72;
/** At or below this many checks, a single monitor's chart plots every check instead of time buckets. */
export const RAW_POINT_LIMIT = 150;

export type Resolution = "check" | "bucket";

export interface Summary {
    total: number;
    failed: number;
    uptime: number | null;
    p50: number | null;
    p95: number | null;
    avg: number | null;
    max: number | null;
}
export interface SeriesPoint {
    t: string;
    count: number;
    failed: number;
    p50: number | null;
    p95: number | null;
}

const num = (v: unknown): number | null => (v == null ? null : Number(v));

function toSummary(row: Record<string, unknown> | undefined): Summary {
    const total = Number(row?.total ?? 0);
    const failed = Number(row?.failed ?? 0);
    return {
        total,
        failed,
        uptime: total ? ((total - failed) / total) * 100 : null,
        p50: num(row?.p50) == null ? null : Math.round(num(row?.p50)!),
        p95: num(row?.p95) == null ? null : Math.round(num(row?.p95)!),
        avg: num(row?.avg) == null ? null : Math.round(num(row?.avg)!),
        max: num(row?.max),
    };
}

const summarySql = (monitorIds: string[], from: Date, to: Date) => Prisma.sql`
    SELECT count(*)::int AS total,
           count(*) FILTER (WHERE NOT success)::int AS failed,
           percentile_cont(0.5) WITHIN GROUP (ORDER BY "responseTime") AS p50,
           percentile_cont(0.95) WITHIN GROUP (ORDER BY "responseTime") AS p95,
           avg("responseTime") AS avg,
           max("responseTime") AS max
    FROM "MonitorResult"
    WHERE "monitorId" IN (${Prisma.join(monitorIds)}) AND "checkedAt" >= ${from} AND "checkedAt" < ${to}`;

async function summary(monitorIds: string[], from: Date, to: Date): Promise<Summary> {
    if (!monitorIds.length) return toSummary(undefined);
    const rows = await prisma.$queryRaw<Record<string, unknown>[]>(summarySql(monitorIds, from, to));
    return toSummary(rows[0]);
}

async function series(monitorIds: string[], from: Date, to: Date): Promise<SeriesPoint[]> {
    const span = (to.getTime() - from.getTime()) / 1000;
    const size = span / BUCKETS;
    const rows = monitorIds.length
        ? await prisma.$queryRaw<{ b: number; count: number; failed: number; p50: unknown; p95: unknown }[]>(Prisma.sql`
            SELECT floor(extract(epoch FROM ("checkedAt" - ${from}::timestamp)) / ${size})::int AS b,
                   count(*)::int AS count,
                   count(*) FILTER (WHERE NOT success)::int AS failed,
                   percentile_cont(0.5) WITHIN GROUP (ORDER BY "responseTime") AS p50,
                   percentile_cont(0.95) WITHIN GROUP (ORDER BY "responseTime") AS p95
            FROM "MonitorResult"
            WHERE "monitorId" IN (${Prisma.join(monitorIds)}) AND "checkedAt" >= ${from} AND "checkedAt" < ${to}
            GROUP BY 1`)
        : [];
    const byBucket = new Map(rows.map((r) => [Math.min(BUCKETS - 1, r.b), r]));
    return Array.from({ length: BUCKETS }, (_, i) => {
        const r = byBucket.get(i);
        return {
            t: new Date(from.getTime() + (i + 0.5) * size * 1000).toISOString(),
            count: r?.count ?? 0,
            failed: r?.failed ?? 0,
            p50: r && num(r.p50) != null ? Math.round(num(r.p50)!) : null,
            p95: r && num(r.p95) != null ? Math.round(num(r.p95)!) : null,
        };
    });
}

/** Every check in the range as its own point (for sparse ranges). */
async function rawSeries(monitorId: string, from: Date, to: Date): Promise<SeriesPoint[]> {
    const rows = await prisma.monitorResult.findMany({
        where: { monitorId, checkedAt: { gte: from, lt: to } },
        orderBy: { checkedAt: "asc" },
        select: { checkedAt: true, responseTime: true, success: true },
    });
    return rows.map((r) => ({
        t: r.checkedAt.toISOString(),
        count: 1,
        failed: r.success ? 0 : 1,
        p50: r.responseTime,
        p95: r.responseTime,
    }));
}

async function incidentStats(monitorIds: string[], from: Date, now: Date) {
    if (!monitorIds.length) return { count: 0, open: 0, mttr: null as number | null, longest: null as { id: string; duration: number; startedAt: string } | null };
    const incidents = await prisma.incident.findMany({
        where: { monitorId: { in: monitorIds }, OR: [{ status: "ONGOING" }, { resolvedAt: { gte: from } }, { startedAt: { gte: from } }] },
        select: { id: true, startedAt: true, resolvedAt: true, duration: true, status: true },
    });
    const dur = (i: (typeof incidents)[number]) => i.duration ?? Math.round(((i.resolvedAt ?? now).getTime() - i.startedAt.getTime()) / 1000);
    const resolved = incidents.filter((i) => i.status === "RESOLVED");
    const longest = incidents.reduce<(typeof incidents)[number] | null>((a, i) => (!a || dur(i) > dur(a) ? i : a), null);
    return {
        count: incidents.length,
        open: incidents.filter((i) => i.status === "ONGOING").length,
        mttr: resolved.length ? Math.round(resolved.reduce((n, i) => n + dur(i), 0) / resolved.length) : null,
        longest: longest ? { id: longest.id, duration: dur(longest), startedAt: longest.startedAt.toISOString() } : null,
    };
}

export async function monitorStats(monitorId: string, range: RangeKey, now = new Date()) {
    const from = new Date(now.getTime() - RANGES[range] * 1000);
    const prevFrom = new Date(from.getTime() - RANGES[range] * 1000);
    // Sequential on purpose: one connection per request. Running these in parallel multiplied
    // connections and hit the hosted database's per-role connection limit.
    const current = await summary([monitorId], from, now);
    const previous = await summary([monitorId], prevFrom, from);
    // Few checks → plot each one, so every range shows the same points on its own time scale.
    // Many checks → 72 time buckets with p50/p95 per bucket.
    const resolution: Resolution = current.total <= RAW_POINT_LIMIT ? "check" : "bucket";
    const points = resolution === "check" ? await rawSeries(monitorId, from, now) : await series([monitorId], from, now);
    const codes = await prisma.$queryRaw<{ code: number | null; count: number }[]>(Prisma.sql`
            SELECT "statusCode" AS code, count(*)::int AS count FROM "MonitorResult"
            WHERE "monitorId" = ${monitorId} AND "checkedAt" >= ${from} AND "checkedAt" < ${now}
            GROUP BY 1 ORDER BY 2 DESC`);
    const incidents = await incidentStats([monitorId], from, now);
    return {
        range,
        from: from.toISOString(),
        to: now.toISOString(),
        ...current,
        previous,
        resolution,
        bucketSeconds: resolution === "bucket" ? RANGES[range] / BUCKETS : null,
        series: points,
        statusCodes: codes,
        incidents,
    };
}

export async function projectStats(projectId: string, range: RangeKey, now = new Date()) {
    const from = new Date(now.getTime() - RANGES[range] * 1000);
    const prevFrom = new Date(from.getTime() - RANGES[range] * 1000);
    const monitors = await prisma.monitor.findMany({ where: { projectId }, select: { id: true } });
    const ids = monitors.map((m) => m.id);

    const perMonitor = ids.length
        ? await prisma.$queryRaw<Record<string, unknown>[]>(Prisma.sql`
            SELECT "monitorId" AS id,
                   count(*)::int AS total,
                   count(*) FILTER (WHERE NOT success)::int AS failed,
                   percentile_cont(0.5) WITHIN GROUP (ORDER BY "responseTime") AS p50,
                   percentile_cont(0.95) WITHIN GROUP (ORDER BY "responseTime") AS p95,
                   avg("responseTime") AS avg,
                   max("responseTime") AS max
            FROM "MonitorResult"
            WHERE "monitorId" IN (${Prisma.join(ids)}) AND "checkedAt" >= ${from} AND "checkedAt" < ${now}
            GROUP BY 1`)
        : [];

    // Sequential: one connection per request (see monitorStats).
    const current = await summary(ids, from, now);
    const previous = await summary(ids, prevFrom, from);
    const points = await series(ids, from, now);
    const incidents = await incidentStats(ids, from, now);
    return {
        range,
        from: from.toISOString(),
        to: now.toISOString(),
        ...current,
        previous,
        resolution: "bucket" as Resolution,
        bucketSeconds: RANGES[range] / BUCKETS,
        series: points,
        incidents,
        monitors: Object.fromEntries(perMonitor.map((r) => [String(r.id), toSummary(r)])),
    };
}
