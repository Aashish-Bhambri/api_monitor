import { AlertChannelType, type Prisma } from "@prisma/client";
import type { Response } from "express";
import { prisma } from "../db/db.js";
import type { AuthRequest } from "../middleware/authMiddleware.js";

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const isSlackWebhook = (v: string) => /^https:\/\/hooks\.slack\.com\/services\/\S+$/.test(v);

const ownedProject = (projectId: string, userId: number) =>
    prisma.project.findFirst({ where: { id: projectId, userId } });

function validateDestination(type: AlertChannelType, destination: string): string | null {
    if (type === AlertChannelType.EMAIL && !isEmail(destination)) return "A valid email address is required";
    if (type === AlertChannelType.SLACK && !isSlackWebhook(destination)) return "A Slack incoming webhook URL (https://hooks.slack.com/services/…) is required";
    return null;
}

// GET /api/projects/:projectId/alert-channels
export const getAlertChannels = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        if (typeof req.userId !== "number") { res.status(401).json({ success: false, message: "Unauthorized" }); return; }
        const projectId = String(req.params.projectId);
        if (!(await ownedProject(projectId, req.userId))) { res.status(404).json({ success: false, message: "Project not found" }); return; }

        const channels = await prisma.alertChannel.findMany({ where: { projectId }, orderBy: { createdAt: "asc" } });
        res.status(200).json({ success: true, count: channels.length, channels });
    } catch (error) {
        console.error("Get alert channels error:", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// POST /api/projects/:projectId/alert-channels
export const createAlertChannel = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        if (typeof req.userId !== "number") { res.status(401).json({ success: false, message: "Unauthorized" }); return; }
        const projectId = String(req.params.projectId);
        if (!(await ownedProject(projectId, req.userId))) { res.status(404).json({ success: false, message: "Project not found" }); return; }

        const { type, destination, preferences, enabled } = req.body ?? {};
        const upperType = typeof type === "string" ? type.toUpperCase() : "";
        if (!Object.values(AlertChannelType).includes(upperType as AlertChannelType)) {
            res.status(400).json({ success: false, message: "type must be EMAIL or SLACK" });
            return;
        }
        if (typeof destination !== "string" || !destination.trim()) {
            res.status(400).json({ success: false, message: "destination is required" });
            return;
        }
        const invalid = validateDestination(upperType as AlertChannelType, destination.trim());
        if (invalid) { res.status(400).json({ success: false, message: invalid }); return; }

        const channel = await prisma.alertChannel.create({
            data: {
                projectId,
                type: upperType as AlertChannelType,
                destination: destination.trim(),
                preferences: (preferences ?? { onDown: true, onRecovery: true }) as Prisma.InputJsonValue,
                enabled: typeof enabled === "boolean" ? enabled : true,
            },
        });
        res.status(201).json({ success: true, message: "Alert channel created", channel });
    } catch (error) {
        console.error("Create alert channel error:", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// PATCH /api/projects/:projectId/alert-channels/:channelId
export const updateAlertChannel = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        if (typeof req.userId !== "number") { res.status(401).json({ success: false, message: "Unauthorized" }); return; }
        const projectId = String(req.params.projectId);
        const channelId = String(req.params.channelId);
        if (!(await ownedProject(projectId, req.userId))) { res.status(404).json({ success: false, message: "Project not found" }); return; }

        const existing = await prisma.alertChannel.findFirst({ where: { id: channelId, projectId } });
        if (!existing) { res.status(404).json({ success: false, message: "Alert channel not found" }); return; }

        const { destination, preferences, enabled } = req.body ?? {};
        if (destination !== undefined) {
            if (typeof destination !== "string" || !destination.trim()) { res.status(400).json({ success: false, message: "destination must be a non-empty string" }); return; }
            const invalid = validateDestination(existing.type, destination.trim());
            if (invalid) { res.status(400).json({ success: false, message: invalid }); return; }
        }
        if (enabled !== undefined && typeof enabled !== "boolean") { res.status(400).json({ success: false, message: "enabled must be a boolean" }); return; }

        const channel = await prisma.alertChannel.update({
            where: { id: channelId },
            data: {
                ...(destination !== undefined && { destination: destination.trim() }),
                ...(preferences !== undefined && { preferences: preferences as Prisma.InputJsonValue }),
                ...(enabled !== undefined && { enabled }),
            },
        });
        res.status(200).json({ success: true, message: "Alert channel updated", channel });
    } catch (error) {
        console.error("Update alert channel error:", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// DELETE /api/projects/:projectId/alert-channels/:channelId
export const deleteAlertChannel = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        if (typeof req.userId !== "number") { res.status(401).json({ success: false, message: "Unauthorized" }); return; }
        const projectId = String(req.params.projectId);
        const channelId = String(req.params.channelId);
        if (!(await ownedProject(projectId, req.userId))) { res.status(404).json({ success: false, message: "Project not found" }); return; }

        const deleted = await prisma.alertChannel.deleteMany({ where: { id: channelId, projectId } });
        if (deleted.count === 0) { res.status(404).json({ success: false, message: "Alert channel not found" }); return; }
        res.status(200).json({ success: true, message: "Alert channel deleted" });
    } catch (error) {
        console.error("Delete alert channel error:", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
};
