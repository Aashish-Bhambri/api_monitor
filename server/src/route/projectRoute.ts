import { Router } from "express";
import { authenticate } from "../middleware/authMiddleware.js";
import {
    createProject,
    deleteProject,
    getProjectById,
    getProjects,
    getProjectStats,
    updateProject
} from "../controller/projectController.js";
import {
    createAlertChannel,
    deleteAlertChannel,
    getAlertChannels,
    updateAlertChannel,
} from "../controller/alertChannelController.js";

const router = Router();

router.use(authenticate);

router.post("/", createProject);
router.get("/", getProjects);
router.get("/:id", getProjectById);
router.get("/:id/stats", getProjectStats);
router.put("/:id", updateProject);
router.patch("/:id", updateProject);
router.delete("/:id", deleteProject);

// Alert channels (Email / Slack) scoped to a project
router.get("/:projectId/alert-channels", getAlertChannels);
router.post("/:projectId/alert-channels", createAlertChannel);
router.patch("/:projectId/alert-channels/:channelId", updateAlertChannel);
router.delete("/:projectId/alert-channels/:channelId", deleteAlertChannel);

export default router;
