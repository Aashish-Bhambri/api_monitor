// Standalone worker process (`npm run dev:worker` / `npm run start:worker`).
// Use this on a long-lived host when the API itself runs on serverless.
import "../instrument.js";
import { startWorkers, stopWorkers } from "../worker/monitorWorker.js";

startWorkers();

const shutdown = async () => {
    console.log("Shutting down workers...");
    await stopWorkers();
    process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
