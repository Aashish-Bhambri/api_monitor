import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import { getApp, getPrisma, newProject, newUser } from "../helpers.js";
import type { SchedulerQueue } from "../../src/queues/syncSchedules.js";

/** In-memory stand-in for BullMQ's job schedulers. */
function fakeQueue(initial: Record<string, number> = {}) {
    const jobs = new Map(Object.entries(initial));
    const q: SchedulerQueue & { jobs: Map<string, number> } = {
        jobs,
        async getJobSchedulers() {
            return [...jobs].map(([key, every]) => ({ key, every }));
        },
        async upsertJobScheduler(id, repeat) {
            jobs.set(id, repeat.every);
        },
        async removeJobScheduler(id) {
            jobs.delete(id);
        },
    };
    return q;
}

let app: Express;
beforeAll(async () => {
    app = await getApp();
});

describe("syncSchedules", () => {
    it("schedules active monitors, fixes changed intervals, and removes paused/deleted ones", async () => {
        process.env.ALLOW_PRIVATE_TARGETS = "true";
        const u = await newUser(app);
        const p = await newProject(app, u.auth);
        const create = (interval: number) =>
            request(app).post("/api/monitors").set(u.auth).send({ projectId: p.id, url: "http://127.0.0.1:9/x", interval }).then((r) => r.body.monitor.id as string);
        const a = await create(60); // never scheduled (e.g. created via the Vercel API)
        const b = await create(120); // scheduled with a stale interval
        const c = await create(30); // will be paused
        process.env.ALLOW_PRIVATE_TARGETS = "false";
        await request(app).patch(`/api/monitors/${c}/pause`).set(u.auth).expect(200);

        const prisma = await getPrisma();
        // Only look at this test's monitors: other tests share the database.
        const mine = { monitor: { findMany: (args: object) => prisma.monitor.findMany({ ...args, where: { projectId: p.id } }) } } as unknown as typeof prisma;

        const queue = fakeQueue({ [`monitor-${b}`]: 60_000, [`monitor-${c}`]: 30_000, "monitor-deleted-123": 60_000, "retention-daily": 0 });
        const { syncSchedules } = await import("../../src/queues/syncSchedules.js");
        const result = await syncSchedules(queue, mine);

        expect(result).toEqual({ active: 2, added: 1, updated: 1, removed: 2 });
        expect(queue.jobs.get(`monitor-${a}`)).toBe(60_000);
        expect(queue.jobs.get(`monitor-${b}`)).toBe(120_000);
        expect(queue.jobs.has(`monitor-${c}`)).toBe(false); // paused
        expect(queue.jobs.has("monitor-deleted-123")).toBe(false); // monitor no longer exists
        expect(queue.jobs.has("retention-daily")).toBe(true); // non-monitor schedulers untouched

        // Running again changes nothing
        expect(await syncSchedules(queue, mine)).toEqual({ active: 2, added: 0, updated: 0, removed: 0 });
    });
});
