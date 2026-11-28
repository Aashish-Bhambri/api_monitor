import { HttpMethod, MonitorStatus, Prisma } from "@prisma/client";
import type { Response } from "express";
import { prisma } from "../db/db.js";
import type { AuthRequest } from "../middleware/authMiddleware.js";
import { runMonitorCheck } from "../services/monitorservice.js";
import { removeMonitorSchedule, scheduleMonitor } from "../queues/monitorScheduler.js";
import { assertPublicUrl, BlockedTargetError } from "../lib/netGuard.js";
import { parseMonitorSettings } from "../lib/validation.js";
import { isRange, monitorStats } from "../services/stats.js";

const unauthorized = (res: Response) => res.status(401).json({ success: false, message: "Unauthorized" });
const serverError = (res: Response, label: string, error: unknown) => {
    console.error(`${label}:`, error);
    res.status(500).json({ success: false, message: "Server error" });
};

/** Monitors owned by the user. */
const findOwnedMonitor = (id: string, userId: number) => prisma.monitor.findFirst({ where: { id, project: { userId } } });

async function checkUrl(res: Response, url: unknown): Promise<string | null> {
    if (typeof url !== "string" || !url.trim()) {
        res.status(400).json({ success: false, message: "A valid URL is required" });
        return null;
    }
    try {
        return (await assertPublicUrl(url.trim())).toString();
    } catch (e) {
        res.status(400).json({ success: false, message: e instanceof BlockedTargetError ? e.message : "A valid http(s) URL is required" });
        return null;
    }
}

const settingsData = (v: ReturnType<typeof parseMonitorSettings> & { ok: true }) => {
    const s = v.value;
    const data: Prisma.MonitorUncheckedUpdateInput = {};
    if (s.method !== undefined) data.method = s.method;
    if (s.interval !== undefined) data.interval = s.interval;
    if (s.timeout !== undefined) data.timeout = s.timeout;
    if (s.expectedStatus !== undefined) data.expectedStatus = s.expectedStatus;
    if (s.headers !== undefined) data.headers = s.headers === null ? Prisma.DbNull : s.headers;
    if (s.body !== undefined) data.body = s.body;
    return data;
};

// CREATE MONITOR
export const createMonitor = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        if (typeof req.userId !== "number") return void unauthorized(res);
        const { projectId } = req.body ?? {};
        if (!projectId || typeof projectId !== "string") {
            res.status(400).json({ success: false, message: "Project ID and valid URL are required" });
            return;
        }
        const project = await prisma.project.findFirst({ where: { id: projectId, userId: req.userId } });
        if (!project) {
            res.status(404).json({ success: false, message: "Project not found or you do not have permission to add monitors to it" });
            return;
        }

        const settings = parseMonitorSettings(req.body);
        if (!settings.ok) {
            res.status(400).json({ success: false, message: settings.message });
            return;
        }
        const url = await checkUrl(res, req.body.url);
        if (!url) return;

        const data = settingsData(settings);
        const interval = settings.value.interval ?? 60;
        const monitor = await prisma.monitor.create({
            data: {
                ...(data as Prisma.MonitorUncheckedCreateInput),
                projectId,
                url,
                method: settings.value.method ?? HttpMethod.GET,
                interval,
                status: MonitorStatus.PENDING,
            },
        });
        scheduleMonitor(monitor.id, interval).catch((err) => console.warn("Could not schedule in BullMQ:", err));
        res.status(201).json({ success: true, message: "Monitor created successfully", monitor });
    } catch (error) {
        serverError(res, "Create monitor error", error);
    }
};

// GET ALL MONITORS (latest 100 results each)
export const getMonitors = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        if (typeof req.userId !== "number") return void unauthorized(res);
        const projectId = typeof req.query.projectId === "string" ? req.query.projectId : undefined;
        const monitors = await prisma.monitor.findMany({
            where: { project: { userId: req.userId }, ...(projectId && { projectId }) },
            include: {
                project: { select: { id: true, name: true } },
                results: { take: 100, orderBy: { checkedAt: "desc" } },
            },
            orderBy: { createdAt: "desc" },
        });
        res.status(200).json({ success: true, count: monitors.length, monitors });
    } catch (error) {
        serverError(res, "Get monitors error", error);
    }
};

// GET SINGLE MONITOR
export const getMonitorById = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        if (typeof req.userId !== "number") return void unauthorized(res);
        const id = String(req.params.id);
        const monitor = await prisma.monitor.findFirst({
            where: { id, project: { userId: req.userId } },
            include: {
                project: { select: { id: true, name: true } },
                results: { orderBy: { checkedAt: "desc" }, take: 100 },
                incidents: { orderBy: { startedAt: "desc" }, take: 5 },
                logs: { orderBy: { createdAt: "desc" }, take: 20 },
            },
        });
        if (!monitor) {
            res.status(404).json({ success: false, message: "Monitor not found" });
            return;
        }
        res.status(200).json({ success: true, monitor });
    } catch (error) {
        serverError(res, "Get monitor by ID error", error);
    }
};

// GET MONITOR STATS  ?range=1h|24h|7d|30d — computed in Postgres over the full range
export const getMonitorStats = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        if (typeof req.userId !== "number") return void unauthorized(res);
        const range = req.query.range ?? "24h";
        if (!isRange(range)) {
            res.status(400).json({ success: false, message: "range must be one of 1h, 24h, 7d, 30d" });
            return;
        }
        const monitor = await findOwnedMonitor(String(req.params.id), req.userId);
        if (!monitor) {
            res.status(404).json({ success: false, message: "Monitor not found" });
            return;
        }
        res.status(200).json({ success: true, stats: await monitorStats(monitor.id, range) });
    } catch (error) {
        serverError(res, "Monitor stats error", error);
    }
};

// UPDATE MONITOR
export const updateMonitor = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        if (typeof req.userId !== "number") return void unauthorized(res);
        const id = String(req.params.id);
        const existing = await findOwnedMonitor(id, req.userId);
        if (!existing) {
            res.status(404).json({ success: false, message: "Monitor not found" });
            return;
        }

        const settings = parseMonitorSettings(req.body ?? {});
        if (!settings.ok) {
            res.status(400).json({ success: false, message: settings.message });
            return;
        }
        const data = settingsData(settings);

        if (req.body?.url !== undefined) {
            const url = await checkUrl(res, req.body.url);
            if (!url) return;
            data.url = url;
        }

        const { status } = req.body ?? {};
        if (status !== undefined) {
            const s = typeof status === "string" ? (status.toUpperCase() as MonitorStatus) : undefined;
            if (!s || !Object.values(MonitorStatus).includes(s)) {
                res.status(400).json({ success: false, message: `Invalid status. Allowed statuses: ${Object.values(MonitorStatus).join(", ")}` });
                return;
            }
            data.status = s;
        }

        const monitor = await prisma.monitor.update({ where: { id }, data });

        if (monitor.status === MonitorStatus.PAUSED) {
            removeMonitorSchedule(monitor.id).catch((err) => console.warn("Could not remove schedule in BullMQ:", err));
        } else if (settings.value.interval !== undefined || status !== undefined) {
            scheduleMonitor(monitor.id, monitor.interval).catch((err) => console.warn("Could not schedule in BullMQ:", err));
        }
        res.status(200).json({ success: true, message: "Monitor updated successfully", monitor });
    } catch (error) {
        serverError(res, "Update monitor error", error);
    }
};

// DELETE MONITOR
export const deleteMonitor = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        if (typeof req.userId !== "number") return void unauthorized(res);
        const id = String(req.params.id);
        if (!(await findOwnedMonitor(id, req.userId))) {
            res.status(404).json({ success: false, message: "Monitor not found" });
            return;
        }
        await prisma.monitor.delete({ where: { id } });
        removeMonitorSchedule(id).catch((err) => console.warn("Could not remove BullMQ schedule on delete:", err));
        res.status(200).json({ success: true, message: "Monitor deleted successfully" });
    } catch (error) {
        serverError(res, "Delete monitor error", error);
    }
};

// RUN CHECK NOW — records the result, log and incident state like a scheduled check
export const testMonitor = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        if (typeof req.userId !== "number") return void unauthorized(res);
        const monitor = await findOwnedMonitor(String(req.params.id), req.userId);
        if (!monitor) {
            res.status(404).json({ success: false, message: "Monitor not found" });
            return;
        }
        const result = await runMonitorCheck(monitor.id, { force: true });
        res.status(200).json({
            success: true,
            message: "Monitor test executed successfully",
            testResult: { ...result, savedAt: new Date().toISOString() },
        });
    } catch (error) {
        serverError(res, "Test monitor error", error);
    }
};

export const pauseMonitor = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        if (typeof req.userId !== "number") return void unauthorized(res);
        const id = String(req.params.id);
        if (!(await findOwnedMonitor(id, req.userId))) {
            res.status(404).json({ success: false, message: "Monitor not found" });
            return;
        }
        const updated = await prisma.monitor.update({ where: { id }, data: { status: MonitorStatus.PAUSED } });
        removeMonitorSchedule(id).catch((err) => console.warn("Could not remove BullMQ schedule on pause:", err));
        res.status(200).json({ success: true, message: "Monitor paused successfully", monitor: updated });
    } catch (error) {
        serverError(res, "Pause monitor error", error);
    }
};

export const resumeMonitor = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        if (typeof req.userId !== "number") return void unauthorized(res);
        const id = String(req.params.id);
        const monitor = await findOwnedMonitor(id, req.userId);
        if (!monitor) {
            res.status(404).json({ success: false, message: "Monitor not found" });
            return;
        }
        // PENDING until the next check decides UP/DOWN
        const updated = await prisma.monitor.update({ where: { id }, data: { status: MonitorStatus.PENDING } });
        scheduleMonitor(id, monitor.interval).catch((err) => console.warn("Could not schedule BullMQ on resume:", err));
        res.status(200).json({ success: true, message: "Monitor resumed successfully", monitor: updated });
    } catch (error) {
        serverError(res, "Resume monitor error", error);
    }
};

// GET ALL INCIDENTS FOR USER
export const getIncidents = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        if (typeof req.userId !== "number") return void unauthorized(res);
        const incidents = await prisma.incident.findMany({
            where: { monitor: { project: { userId: req.userId } } },
            include: {
                monitor: {
                    include: {
                        project: true,
                        results: { take: 5, orderBy: { checkedAt: "desc" } },
                    },
                },
            },
            orderBy: { startedAt: "desc" },
            take: 500,
        });
        res.status(200).json({ success: true, count: incidents.length, incidents });
    } catch (error) {
        serverError(res, "Get incidents error", error);
    }
};

const findOwnedIncident = (id: string, userId: number) =>
    prisma.incident.findFirst({ where: { id, monitor: { project: { userId } } } });

// ACKNOWLEDGE — someone is on it; the incident stays open
export const acknowledgeIncident = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        if (typeof req.userId !== "number") return void unauthorized(res);
        const incident = await findOwnedIncident(String(req.params.id), req.userId);
        if (!incident) {
            res.status(404).json({ success: false, message: "Incident not found" });
            return;
        }
        if (incident.acknowledgedAt) {
            res.status(200).json({ success: true, message: "Incident already acknowledged", incident });
            return;
        }
        const user = await prisma.user.findUnique({ where: { id: req.userId }, select: { email: true } });
        const updated = await prisma.incident.update({
            where: { id: incident.id },
            data: { acknowledgedAt: new Date(), acknowledgedBy: user?.email ?? null },
        });
        res.status(200).json({ success: true, message: "Incident acknowledged", incident: updated });
    } catch (error) {
        serverError(res, "Acknowledge incident error", error);
    }
};

// RESOLVE — close the incident manually
export const resolveIncident = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        if (typeof req.userId !== "number") return void unauthorized(res);
        const incident = await findOwnedIncident(String(req.params.id), req.userId);
        if (!incident) {
            res.status(404).json({ success: false, message: "Incident not found" });
            return;
        }
        if (incident.status === "RESOLVED") {
            res.status(200).json({ success: true, message: "Incident already resolved", incident });
            return;
        }
        const now = new Date();
        const updated = await prisma.incident.update({
            where: { id: incident.id },
            data: {
                status: "RESOLVED",
                resolvedAt: now,
                duration: Math.round((now.getTime() - incident.startedAt.getTime()) / 1000),
            },
        });
        res.status(200).json({ success: true, message: "Incident marked as resolved", incident: updated });
    } catch (error) {
        serverError(res, "Resolve incident error", error);
    }
};

// GET ALL LOGS FOR USER (newest 200)
export const getLogs = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        if (typeof req.userId !== "number") return void unauthorized(res);
        const logs = await prisma.monitorLog.findMany({
            where: { monitor: { project: { userId: req.userId } } },
            include: { monitor: { include: { project: true } } },
            orderBy: { createdAt: "desc" },
            take: 200,
        });
        res.status(200).json({ success: true, count: logs.length, logs });
    } catch (error) {
        serverError(res, "Get logs error", error);
    }
};
