import { MonitorStatus } from "@prisma/client";
import { prisma } from "../db/db.js";

/** The subset of a BullMQ Queue that schedule syncing needs (lets tests pass a fake). */
export interface SchedulerQueue {
    getJobSchedulers(start?: number, end?: number): Promise<{ key?: string; id?: string | null; every?: number | null }[]>;
    upsertJobScheduler(id: string, repeat: { every: number }, template: { name: string; data: { monitorId: string } }): Promise<unknown>;
    removeJobScheduler(id: string): Promise<unknown>;
}

const PREFIX = "monitor-";

/**
 * Makes Redis match the database: every non-paused monitor has a repeat job at its interval,
 * and no job exists for paused or deleted monitors.
 *
 * Needed because the API may run where it can't schedule (e.g. Vercel skips BullMQ), so
 * monitors created or resumed there would otherwise never be checked.
 */
export async function syncSchedules(queue: SchedulerQueue, db = prisma) {
    const monitors = await db.monitor.findMany({ select: { id: true, interval: true, status: true } });
    const active = new Map(monitors.filter((m) => m.status !== MonitorStatus.PAUSED).map((m) => [m.id, m.interval]));

    const existing = new Map<string, number | null>();
    for (const s of await queue.getJobSchedulers(0, -1)) {
        const id = s.key ?? s.id ?? "";
        if (id.startsWith(PREFIX)) existing.set(id.slice(PREFIX.length), s.every ?? null);
    }

    let added = 0;
    let updated = 0;
    let removed = 0;
    for (const [monitorId, interval] of active) {
        const every = interval * 1000;
        const current = existing.get(monitorId);
        if (current === every) continue;
        await queue.upsertJobScheduler(`${PREFIX}${monitorId}`, { every }, { name: "check-monitor", data: { monitorId } });
        if (current === undefined) added++;
        else updated++;
    }
    for (const monitorId of existing.keys()) {
        if (!active.has(monitorId)) {
            await queue.removeJobScheduler(`${PREFIX}${monitorId}`);
            removed++;
        }
    }
    return { active: active.size, added, updated, removed };
}
