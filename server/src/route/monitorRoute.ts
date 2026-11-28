import { Router } from "express";
import {
  acknowledgeIncident,
  createMonitor,
  deleteMonitor,
  getIncidents,
  getLogs,
  getMonitorById,
  getMonitors,
  getMonitorStats,
  pauseMonitor,
  resolveIncident,
  resumeMonitor,
  testMonitor,
  updateMonitor,
} from "../controller/monitorController.js";
import { testUrl } from "../controller/testerController.js";
import { authenticate } from "../middleware/authMiddleware.js";
import { outboundLimiter } from "../middleware/rateLimit.js";

const router = Router();

router.use(authenticate);

// Collection endpoints
router.post("/", createMonitor);
router.get("/", getMonitors);

// One-off request runner (not saved)
router.post("/test-url", outboundLimiter, testUrl);

// Incidents & Logs
router.get("/incidents", getIncidents);
router.patch("/incidents/:id/acknowledge", acknowledgeIncident);
router.patch("/incidents/:id/resolve", resolveIncident);
router.get("/logs", getLogs);

// Single monitor operations
router.get("/:id", getMonitorById);
router.get("/:id/stats", getMonitorStats);
router.patch("/:id", updateMonitor);
router.delete("/:id", deleteMonitor);
router.delete("/:id/delete", deleteMonitor);
router.post("/:id/test", outboundLimiter, testMonitor);
router.patch("/:id/resume", resumeMonitor);
router.patch("/:id/pause", pauseMonitor);

export default router;
