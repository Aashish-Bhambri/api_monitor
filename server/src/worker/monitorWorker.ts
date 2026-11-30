import { Worker } from "bullmq";
import * as Sentry from "@sentry/node";
import { redisOptions } from "../queues/redisConnection.js";
import { getMaintenanceQueue, getMonitorQueue, MAINTENANCE_QUEUE, MONITOR_QUEUE, type MonitorJobData } from "../queues/monitorQueue.js";
import { syncSchedules } from "../queues/syncSchedules.js";
import { runMonitorCheck } from "../services/monitorservice.js";
import { runRetention } from "../services/retention.js";

let started: Worker[] | null = null;
let syncTimer: ReturnType<typeof setInterval> | null = null;

/**
 * Starts the check worker and the daily maintenance worker.
 * No-op on Vercel (serverless) or without REDIS_URL. Safe to call twice.
 */
export function startWorkers(): Worker[] {
    if (started) return started;
    if (process.env.VERCEL || !redisOptions) {
        if (!process.env.VERCEL) console.warn("REDIS_URL not set: monitor checks and maintenance jobs are disabled.");
        started = [];
        return started;
    }

    const checks = new Worker<MonitorJobData>(
        MONITOR_QUEUE,
        async (job) => {
            const result = await runMonitorCheck(job.data.monitorId);
            return { monitorId: job.data.monitorId, success: result.success, statusCode: result.statusCode, responseTime: result.responseTime };
        },
        {
            connection: redisOptions,
            concurrency: Number(process.env.WORKER_CONCURRENCY ?? 5),
            drainDelay: 30,
            stalledInterval: 120_000,
        },
    );
    checks.on("failed", (job, error) => {
        console.error(`Check job ${job?.id} failed:`, error.message);
        Sentry.captureException(error, { tags: { queue: MONITOR_QUEUE }, extra: { jobId: job?.id, data: job?.data } });
    });
    checks.on("error", (error) => console.error("Check worker error:", error.message));

    const maintenance = new Worker(
        MAINTENANCE_QUEUE,
        async (job) => {
            if (job.name === "retention") return runRetention();
            return null;
        },
        { connection: redisOptions, concurrency: 1 },
    );
    maintenance.on("failed", (job, error) => {
        console.error(`Maintenance job ${job?.name} failed:`, error.message);
        Sentry.captureException(error, { tags: { queue: MAINTENANCE_QUEUE } });
    });
    maintenance.on("error", (error) => console.error("Maintenance worker error:", error.message));

    // Daily at 03:15 UTC. upsert = idempotent across restarts / multiple processes.
    getMaintenanceQueue()
        ?.upsertJobScheduler("retention-daily", { pattern: "15 3 * * *", tz: "UTC" }, { name: "retention" })
        .catch((err) => console.warn("Could not schedule retention job:", err.message));

    // Keep Redis schedules in line with the database: on start, then every 5 minutes. This picks up
    // monitors created/resumed/paused through an API that couldn't schedule them (e.g. on Vercel).
    const runSync = () => {
        const queue = getMonitorQueue();
        if (!queue) return;
        syncSchedules(queue)
            .then((r) => {
                if (r.added || r.updated || r.removed) console.log("Schedules synced:", r);
            })
            .catch((err) => {
                console.warn("Schedule sync failed:", err.message);
                Sentry.captureException(err, { tags: { task: "sync-schedules" } });
            });
    };
    runSync();
    syncTimer = setInterval(runSync, 5 * 60_000);

    console.log("Workers started: monitor checks + daily retention + schedule sync");
    started = [checks, maintenance];
    return started;
}

export async function stopWorkers() {
    if (syncTimer) clearInterval(syncTimer);
    syncTimer = null;
    if (!started) return;
    await Promise.allSettled(started.map((w) => w.close()));
    started = null;
}
