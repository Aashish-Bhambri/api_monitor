import { Queue } from "bullmq";
import { redisOptions } from "./redisConnection.js";

export interface MonitorJobData {
    monitorId: string;
}

export const MONITOR_QUEUE = "monitor-checks";
export const MAINTENANCE_QUEUE = "maintenance";

let _monitorQueue: Queue<MonitorJobData> | null = null;
let _maintenanceQueue: Queue | null = null;

/** Null on Vercel (no persistent sockets in serverless) or when REDIS_URL is not set. */
export const getMonitorQueue = (): Queue<MonitorJobData> | null => {
    if (process.env.VERCEL || !redisOptions) return null;
    _monitorQueue ??= new Queue<MonitorJobData>(MONITOR_QUEUE, {
        connection: redisOptions,
        defaultJobOptions: {
            attempts: 1,
            removeOnComplete: true,
            removeOnFail: { count: 50 },
        },
    });
    return _monitorQueue;
};

export const getMaintenanceQueue = (): Queue | null => {
    if (process.env.VERCEL || !redisOptions) return null;
    _maintenanceQueue ??= new Queue(MAINTENANCE_QUEUE, {
        connection: redisOptions,
        defaultJobOptions: { attempts: 3, backoff: { type: "exponential", delay: 60_000 }, removeOnComplete: true, removeOnFail: { count: 20 } },
    });
    return _maintenanceQueue;
};
