import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

/**
 * Runtime connection: prefer the *pooled* URL (Prisma Postgres `pooled.db.prisma.io`), which is
 * built for many short-lived connections (serverless). The direct DATABASE_URL has a low per-role
 * connection limit and is what migrations use (see prisma7.config.ts).
 */
const connectionString =
  process.env.DATABASE_POOLED_URL ||
  process.env.STORAGE_DATABASE_URL_POOLED ||
  process.env.DATABASE_URL ||
  process.env.STORAGE_DATABASE_URL ||
  process.env.STORAGE_POSTGRES_URL ||
  process.env.STORAGE_PRISMA_DATABASE_URL;

if (!connectionString) {
  console.error("CRITICAL ERROR: DATABASE_URL environment variable is missing!");
}

const safeConnectionString =
  connectionString || "postgres://dummy:dummy@localhost:5432/dummy?sslmode=disable";

// Keep the pool small: each serverless instance gets its own pool, and they all share the
// database's connection limit. Override with DATABASE_POOL_MAX.
const poolMax = Number(process.env.DATABASE_POOL_MAX) || (process.env.VERCEL ? 3 : 5);
const adapter = new PrismaPg({ connectionString: safeConnectionString, max: poolMax });

export const prisma = new PrismaClient({ adapter });
