import "./instrument.js"; // first: Sentry must load before express
import { createApp } from "./app.js";
import { startWorkers } from "./worker/monitorWorker.js";

const app = createApp();

// Locally / on a long-lived host: listen and run the queue workers in-process.
// On Vercel the serverless runtime handles requests and workers are skipped.
const PORT = process.env.PORT || 5000;
if (!process.env.VERCEL) {
    app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
    });
    if (process.env.RUN_WORKERS !== "false") startWorkers();
}

export default app;
