import "dotenv/config";
import express from 'express';
import cors from 'cors';
import authRoute from './route/authRoute.js';
import projectRoute from './route/projectRoute.js';
import monitorRoute from './route/monitorRoute.js';
import "./worker/monitorWorker.js";

const app = express();

app.use(express.json());

// Allow client origin or fallback to allow all during development
const clientUrl = process.env.CLIENT_URL;
const clientUrl2 = process.env.CLIENT_URL_2;

const allowedOrigins = [clientUrl, clientUrl2].filter(
  (origin): origin is string => Boolean(origin)
);
app.use(cors({
  origin: allowedOrigins ,
  credentials: true
}));

// Root health check for Vercel
app.get('/', (req, res) => {
  res.status(200).json({ status: 'ok', message: 'API Monitor Server is running' });
});

// Environment and connectivity health check
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    isVercel: !!process.env.VERCEL,
    hasDbUrl: !!(process.env.DATABASE_URL || process.env.STORAGE_DATABASE_URL_POOLED),
    hasRedisUrl: !!process.env.REDIS_URL,
  });
});

// Routes
app.use('/api/auth', authRoute);
app.use('/api/projects', projectRoute);
app.use('/api/monitors', monitorRoute);

// When running locally, start the HTTP server. On Vercel, serverless handles the port.
const PORT = process.env.PORT || 5000;
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

export default app;
