
import type { Response } from "express";
import { prisma } from "../db/db.js";
import type { AuthRequest } from "../middleware/authMiddleware.js";
import { removeMonitorSchedule } from "../queues/monitorScheduler.js";
import { isRange, projectStats } from "../services/stats.js";

export const createProject = async (req: AuthRequest, res: Response) => {
    try {
        const { name, description } = req.body;

        if (!name || typeof name !== "string") {
            return res.status(400).json({
                success: false,
                message: "Project name is required",
            });
        }

        if (typeof req.userId !== "number") {
            return res.status(401).json({
                success: false,
                message: "Unauthorized",
            });
        }

        const project = await prisma.project.create({
            data: {
                name,
                description,
                userId: req.userId,
            },
        });

        return res.status(201).json({
            success: true,
            message: "Project created successfully",
            project,
        });
    } catch (error) {
        console.error("Create project error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to create project",
        });
    }
};

export const getProjects = async (req: AuthRequest, res: Response) => {
    try {
        if (typeof req.userId !== "number") {
            return res.status(401).json({
                success: false,
                message: "Unauthorized",
            });
        }

        const projects = await prisma.project.findMany({
            where: {
                userId: req.userId,
            },
            orderBy: {
                createdAt: "desc",
            },
        });

        return res.status(200).json({
            success: true,
            projects,
        });
    } catch (error) {
        console.error("Get projects error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch projects",
        });
    }
};

export const getProjectById = async (req: AuthRequest, res: Response) => {
    try {
        const { id } = req.params;

        if (typeof id !== "string") {
            return res.status(400).json({
                success: false,
                message: "Invalid project ID",
            });
        }

        if (typeof req.userId !== "number") {
            return res.status(401).json({
                success: false,
                message: "Unauthorized",
            });
        }

        const project = await prisma.project.findFirst({
            where: {
                id,
                userId: req.userId,
            },
        });

        if (!project) {
            return res.status(404).json({
                success: false,
                message: "Project not found",
            });
        }

        return res.status(200).json({
            success: true,
            project,
        });
    } catch (error) {
        console.error("Get project error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch project",
        });
    }
};

export const updateProject = async (req: AuthRequest, res: Response) => {
    try {
        const { id } = req.params;
        const { name, description } = req.body;

        if (typeof id !== "string") {
            return res.status(400).json({
                success: false,
                message: "Invalid project ID",
            });
        }

        if (typeof req.userId !== "number") {
            return res.status(401).json({
                success: false,
                message: "Unauthorized",
            });
        }

        if (name !== undefined && (typeof name !== "string" || !name.trim())) {
            return res.status(400).json({
                success: false,
                message: "Invalid project name",
            });
        }

        const project = await prisma.project.findFirst({
            where: {
                id,
                userId: req.userId,
            },
        });

        if (!project) {
            return res.status(404).json({
                success: false,
                message: "Project not found",
            });
        }

        const updatedProject = await prisma.project.update({
            where: { id },
            data: {
                ...(name !== undefined && { name }),
                ...(description !== undefined && { description }),
            },
        });

        return res.status(200).json({
            success: true,
            message: "Project updated successfully",
            project: updatedProject,
        });
    } catch (error) {
        console.error("Update project error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update project",
        });
    }
};

export const deleteProject = async (req: AuthRequest, res: Response) => {
    try {
        const { id } = req.params;

        if (typeof id !== "string") {
            return res.status(400).json({
                success: false,
                message: "Invalid project ID",
            });
        }

        if (typeof req.userId !== "number") {
            return res.status(401).json({
                success: false,
                message: "Unauthorized",
            });
        }

        const project = await prisma.project.findFirst({
            where: {
                id,
                userId: req.userId,
            },
        });

        if (!project) {
            return res.status(404).json({
                success: false,
                message: "Project not found",
            });
        }

        const monitors = await prisma.monitor.findMany({
            where: { projectId: id },
            select: { id: true },
        });

        await prisma.project.delete({
            where: { id },
        });

        // Monitors are cascade-deleted with the project; stop their repeat jobs too
        for (const m of monitors) {
            removeMonitorSchedule(m.id).catch((err) => {
                console.warn("Could not remove BullMQ schedule on project delete:", err);
            });
        }

        return res.status(200).json({
            success: true,
            message: "Project deleted successfully",
        });
    } catch (error) {
        console.error("Delete project error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to delete project",
        });
    }
};

// GET /api/projects/:id/stats?range=1h|24h|7d|30d — aggregate uptime, percentiles and a time series, computed in Postgres
export const getProjectStats = async (req: AuthRequest, res: Response) => {
    try {
        if (typeof req.userId !== "number") return res.status(401).json({ success: false, message: "Unauthorized" });
        const range = req.query.range ?? "24h";
        if (!isRange(range)) return res.status(400).json({ success: false, message: "range must be one of 1h, 24h, 7d, 30d" });
        const project = await prisma.project.findFirst({ where: { id: String(req.params.id), userId: req.userId } });
        if (!project) return res.status(404).json({ success: false, message: "Project not found" });
        return res.status(200).json({ success: true, stats: await projectStats(project.id, range) });
    } catch (error) {
        console.error("Project stats error:", error);
        return res.status(500).json({ success: false, message: "Server error" });
    }
};
