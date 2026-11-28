import fs from "node:fs";
import path from "node:path";
import type { TestProject } from "vitest/node";

/**
 * Database for the API tests.
 *  - TEST_DATABASE_URL set (CI uses a Postgres service) → use it; migrations are applied by `prisma migrate deploy` beforehand.
 *  - Otherwise → start PGlite (Postgres compiled to WASM) behind a wire-protocol socket and apply the
 *    migration SQL files, so tests run anywhere without Docker.
 */
export default async function setup(project: TestProject) {
    if (process.env.TEST_DATABASE_URL) {
        project.provide("dbUrl", process.env.TEST_DATABASE_URL);
        return;
    }

    const { PGlite } = await import("@electric-sql/pglite");
    const { PGLiteSocketServer } = await import("@electric-sql/pglite-socket");

    const db = await PGlite.create();
    const dir = path.resolve("prisma/migrations");
    for (const name of fs.readdirSync(dir).filter((n) => fs.statSync(path.join(dir, n)).isDirectory()).sort()) {
        await db.exec(fs.readFileSync(path.join(dir, name, "migration.sql"), "utf8"));
    }

    const server = new PGLiteSocketServer({ db, port: 0, host: "127.0.0.1", maxConnections: 4 });
    await server.start();
    project.provide("dbUrl", `postgresql://postgres:postgres@${server.getServerConn()}/postgres?sslmode=disable`);

    return async () => {
        await server.stop();
        await db.close();
    };
}

declare module "vitest" {
    export interface ProvidedContext {
        dbUrl: string;
    }
}
