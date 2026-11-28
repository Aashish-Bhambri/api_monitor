import { MonitorStatus, type Monitor, type Prisma } from "@prisma/client";
import { prisma } from "../db/db.js";
import { performRequest } from "./httpCheck.js";

export interface ExecutionResult {
    statusCode: number | null;
    responseTime: number;
    success: boolean;
    error?: string;
}

const headersOf = (m: Monitor): Record<string, string> | null =>
    m.headers && typeof m.headers === "object" && !Array.isArray(m.headers) ? (m.headers as Record<string, string>) : null;

/** Runs the monitor's request with its configured method, headers, body, timeout and expected status. */
export const executeMonitor = async (monitor: Monitor): Promise<ExecutionResult> => {
    const r = await performRequest({
        url: monitor.url,
        method: monitor.method,
        headers: headersOf(monitor),
        body: monitor.body,
        timeoutMs: monitor.timeout,
        expectedStatus: monitor.expectedStatus,
    });
    const result: ExecutionResult = { statusCode: r.statusCode, responseTime: r.responseTime, success: r.ok };
    if (r.error) result.error = r.error;
    else if (!r.ok && r.statusCode != null) {
        result.error = `Unexpected status ${r.statusCode}${monitor.expectedStatus ? ` (expected ${monitor.expectedStatus})` : ""}`;
    }
    return result;
};

/** What we store in MonitorLog.requestDetails — header *names* only, never values (they may be secrets). */
const requestDetailsOf = (m: Monitor) => ({
    url: m.url,
    method: m.method,
    timeout: m.timeout,
    ...(m.expectedStatus && { expectedStatus: m.expectedStatus }),
    ...(headersOf(m) && { headers: Object.keys(headersOf(m)!) }),
    ...(m.body && { bodyBytes: Buffer.byteLength(m.body) }),
});

/**
 * Executes a check and records it: result + log, monitor status, and incident open/close.
 * `force` runs even when the monitor is paused (manual "Run check now"); a paused monitor stays paused.
 */
export const runMonitorCheck = async (monitorId: string, opts: { force?: boolean } = {}): Promise<ExecutionResult> => {
    const monitor = await prisma.monitor.findUnique({ where: { id: monitorId } });

    if (!monitor) {
        throw new Error(`Monitor not found: ${monitorId}`);
    }

    if (monitor.status === MonitorStatus.PAUSED && !opts.force) {
        return { statusCode: null, responseTime: 0, success: false, error: "Monitor is paused" };
    }

    const result = await executeMonitor(monitor);
    const now = new Date();

    // Independent writes — no transaction. A batch transaction must grab a connection within
    // Prisma's 2s start limit, which fails (P2028) on a busy, high-latency hosted database.
    await Promise.all([
        prisma.monitorResult.create({
            data: {
                monitorId: monitor.id,
                responseTime: result.responseTime,
                statusCode: result.statusCode,
                success: result.success,
                checkedAt: now,
            },
        }),
        prisma.monitorLog.create({
            data: {
                monitorId: monitor.id,
                requestDetails: requestDetailsOf(monitor) as Prisma.InputJsonValue,
                error: result.error ?? null,
                executionResult: JSON.stringify(result),
                createdAt: now,
            },
        }),
        ...(monitor.status === MonitorStatus.PAUSED
            ? []
            : [
                  prisma.monitor.update({
                      where: { id: monitor.id },
                      data: { status: result.success ? MonitorStatus.UP : MonitorStatus.DOWN },
                  }),
              ]),
    ]);

    // Incident detection & auto-resolution
    try {
        if (!result.success) {
            const existing = await prisma.incident.findFirst({ where: { monitorId: monitor.id, status: "ONGOING" } });
            if (!existing) {
                await prisma.incident.create({
                    data: {
                        monitorId: monitor.id,
                        status: "ONGOING",
                        cause: result.error || `HTTP ${result.statusCode ?? 500} - Failure detected during interval check`,
                        startedAt: now,
                    },
                });
            }
        } else {
            const ongoing = await prisma.incident.findMany({ where: { monitorId: monitor.id, status: "ONGOING" } });
            for (const inc of ongoing) {
                await prisma.incident.update({
                    where: { id: inc.id },
                    data: {
                        status: "RESOLVED",
                        resolvedAt: now,
                        duration: Math.round((now.getTime() - inc.startedAt.getTime()) / 1000),
                    },
                });
            }
        }
    } catch (incidentErr) {
        console.error("Incident tracking error:", incidentErr);
    }

    return result;
};
