import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import request from "supertest";
import type { Express } from "express";
import { getApp, getPrisma, newProject, newUser } from "../helpers.js";

let app: Express;
let target: http.Server;
let targetUrl: string;
const seen: { method: string; url: string; headers: http.IncomingHttpHeaders; body: string }[] = [];

beforeAll(async () => {
    app = await getApp();
    // A local HTTP server that monitors can hit (private targets are allowed only inside these tests)
    target = http.createServer((req, res) => {
        let body = "";
        req.on("data", (c) => (body += c));
        req.on("end", () => {
            seen.push({ method: req.method!, url: req.url!, headers: req.headers, body });
            if (req.url?.startsWith("/status/")) {
                res.writeHead(Number(req.url.split("/")[2]));
                return res.end("status");
            }
            if (req.url === "/slow") return void setTimeout(() => res.end("late"), 2500);
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify({ ok: true }));
        });
    });
    await new Promise<void>((r) => target.listen(0, "127.0.0.1", r));
    targetUrl = `http://127.0.0.1:${(target.address() as AddressInfo).port}`;
});
afterAll(() => target.close());
afterEach(() => {
    process.env.ALLOW_PRIVATE_TARGETS = "false";
});

const allowLocal = () => (process.env.ALLOW_PRIVATE_TARGETS = "true");

describe("SSRF protection", () => {
    it.each(["http://127.0.0.1:5000/", "http://localhost/", "http://169.254.169.254/latest/meta-data/", "http://10.0.0.1/", "http://[::1]/"])(
        "refuses to create a monitor for %s",
        async (url) => {
            const u = await newUser(app);
            const p = await newProject(app, u.auth);
            const res = await request(app).post("/api/monitors").set(u.auth).send({ projectId: p.id, url });
            expect(res.status).toBe(400);
            expect(res.body.message).toMatch(/not allowed|private|reserved/);
        },
    );

    it("refuses private targets in the API tester", async () => {
        const u = await newUser(app);
        const res = await request(app).post("/api/monitors/test-url").set(u.auth).send({ url: targetUrl, method: "GET" });
        expect(res.status).toBe(400);
        expect(seen.length).toBe(0);
    });

    it("refuses to update a monitor to a private URL", async () => {
        allowLocal();
        const u = await newUser(app);
        const p = await newProject(app, u.auth);
        const m = await request(app).post("/api/monitors").set(u.auth).send({ projectId: p.id, url: `${targetUrl}/ok` });
        process.env.ALLOW_PRIVATE_TARGETS = "false";
        const res = await request(app).patch(`/api/monitors/${m.body.monitor.id}`).set(u.auth).send({ url: "http://192.168.0.1/" });
        expect(res.status).toBe(400);
    });

    it("blocks a scheduled check whose host later points somewhere private", async () => {
        allowLocal();
        const u = await newUser(app);
        const p = await newProject(app, u.auth);
        const m = await request(app).post("/api/monitors").set(u.auth).send({ projectId: p.id, url: `${targetUrl}/ok` });
        process.env.ALLOW_PRIVATE_TARGETS = "false"; // connect-time guard still applies
        const before = seen.length;
        const run = await request(app).post(`/api/monitors/${m.body.monitor.id}/test`).set(u.auth);
        expect(run.body.testResult.success).toBe(false);
        expect(run.body.testResult.error).toMatch(/private|reserved/);
        expect(seen.length).toBe(before);
    });
});

describe("monitor settings", () => {
    it("validates settings", async () => {
        const u = await newUser(app);
        const p = await newProject(app, u.auth);
        const res = await request(app).post("/api/monitors").set(u.auth).send({ projectId: p.id, url: "https://example.com", timeout: 99 });
        expect(res.status).toBe(400);
        expect(res.body.message).toMatch(/timeout/);
    });

    it("uses method, headers, body and expected status on every check", async () => {
        allowLocal();
        const u = await newUser(app);
        const p = await newProject(app, u.auth);
        const created = await request(app)
            .post("/api/monitors")
            .set(u.auth)
            .send({ projectId: p.id, url: `${targetUrl}/status/404`, method: "POST", interval: 60, timeout: 5000, expectedStatus: "404", headers: { "X-Api-Key": "secret-123" }, body: '{"ping":1}' });
        expect(created.status).toBe(201);
        expect(created.body.monitor).toMatchObject({ method: "POST", timeout: 5000, expectedStatus: "404" });

        const run = await request(app).post(`/api/monitors/${created.body.monitor.id}/test`).set(u.auth);
        expect(run.body.testResult).toMatchObject({ success: true, statusCode: 404 });
        const hit = seen[seen.length - 1]!;
        expect(hit.method).toBe("POST");
        expect(hit.headers["x-api-key"]).toBe("secret-123");
        expect(hit.body).toBe('{"ping":1}');

        // Logs keep header names, never values
        const prisma = await getPrisma();
        const log = await prisma.monitorLog.findFirst({ where: { monitorId: created.body.monitor.id } });
        expect(JSON.stringify(log?.requestDetails)).toContain("X-Api-Key");
        expect(JSON.stringify(log?.requestDetails)).not.toContain("secret-123");
    });

    it("honours the per-monitor timeout", async () => {
        allowLocal();
        const u = await newUser(app);
        const p = await newProject(app, u.auth);
        const m = await request(app).post("/api/monitors").set(u.auth).send({ projectId: p.id, url: `${targetUrl}/slow`, timeout: 1000 });
        const run = await request(app).post(`/api/monitors/${m.body.monitor.id}/test`).set(u.auth);
        expect(run.body.testResult.success).toBe(false);
        expect(run.body.testResult.error).toMatch(/timeout|ECONNABORTED/i);
        expect(run.body.testResult.responseTime).toBeLessThan(2400);
    });
});

describe("incidents: acknowledge vs resolve", () => {
    it("opens on failure, acknowledging keeps it open, resolving closes it", async () => {
        allowLocal();
        const u = await newUser(app);
        const p = await newProject(app, u.auth);
        const m = await request(app).post("/api/monitors").set(u.auth).send({ projectId: p.id, url: `${targetUrl}/status/503` });
        await request(app).post(`/api/monitors/${m.body.monitor.id}/test`).set(u.auth).expect(200);

        const list = await request(app).get("/api/monitors/incidents").set(u.auth);
        const inc = list.body.incidents.find((i: { monitorId: string }) => i.monitorId === m.body.monitor.id);
        expect(inc.status).toBe("ONGOING");
        expect(inc.cause).toMatch(/503/);

        const ack = await request(app).patch(`/api/monitors/incidents/${inc.id}/acknowledge`).set(u.auth);
        expect(ack.status).toBe(200);
        expect(ack.body.incident.status).toBe("ONGOING");
        expect(ack.body.incident.acknowledgedAt).toBeTruthy();
        expect(ack.body.incident.acknowledgedBy).toBe(u.email);

        const res = await request(app).patch(`/api/monitors/incidents/${inc.id}/resolve`).set(u.auth);
        expect(res.body.incident.status).toBe("RESOLVED");
        expect(res.body.incident.duration).toBeGreaterThanOrEqual(0);
    });

    it("does not let other users touch an incident", async () => {
        allowLocal();
        const a = await newUser(app);
        const b = await newUser(app);
        const p = await newProject(app, a.auth);
        const m = await request(app).post("/api/monitors").set(a.auth).send({ projectId: p.id, url: `${targetUrl}/status/500` });
        await request(app).post(`/api/monitors/${m.body.monitor.id}/test`).set(a.auth);
        const inc = (await request(app).get("/api/monitors/incidents").set(a.auth)).body.incidents[0];
        expect((await request(app).patch(`/api/monitors/incidents/${inc.id}/resolve`).set(b.auth)).status).toBe(404);
        expect((await request(app).get(`/api/monitors/${m.body.monitor.id}/stats`).set(b.auth)).status).toBe(404);
    });

    it("run-check-now on a paused monitor keeps it paused", async () => {
        allowLocal();
        const u = await newUser(app);
        const p = await newProject(app, u.auth);
        const m = await request(app).post("/api/monitors").set(u.auth).send({ projectId: p.id, url: `${targetUrl}/ok` });
        await request(app).patch(`/api/monitors/${m.body.monitor.id}/pause`).set(u.auth).expect(200);
        await request(app).post(`/api/monitors/${m.body.monitor.id}/test`).set(u.auth).expect(200);
        const got = await request(app).get(`/api/monitors/${m.body.monitor.id}`).set(u.auth);
        expect(got.body.monitor.status).toBe("PAUSED");
        expect(got.body.monitor.results).toHaveLength(1);
    });
});

describe("stats", () => {
    it("computes uptime, percentiles, series and status codes in the database", async () => {
        allowLocal();
        const u = await newUser(app);
        const p = await newProject(app, u.auth);
        const m = await request(app).post("/api/monitors").set(u.auth).send({ projectId: p.id, url: `${targetUrl}/ok` });
        const monitorId = m.body.monitor.id as string;
        const prisma = await getPrisma();
        const now = Date.now();
        // 100 checks over the last 20h: 4 failures, response times 1..100 ms
        await prisma.monitorResult.createMany({
            data: Array.from({ length: 100 }, (_, i) => ({
                monitorId,
                responseTime: i + 1,
                statusCode: i % 25 === 0 ? 503 : 200,
                success: i % 25 !== 0,
                checkedAt: new Date(now - (i + 1) * 12 * 60_000),
            })),
        });
        // and one check from 3 days ago that must not count for 24h
        await prisma.monitorResult.create({ data: { monitorId, responseTime: 9999, statusCode: 500, success: false, checkedAt: new Date(now - 3 * 86_400_000) } });

        const res = await request(app).get(`/api/monitors/${monitorId}/stats?range=24h`).set(u.auth);
        expect(res.status).toBe(200);
        const s = res.body.stats;
        expect(s.total).toBe(100);
        expect(s.failed).toBe(4);
        expect(s.uptime).toBeCloseTo(96, 5);
        expect(s.p50).toBe(51); // percentile_cont(0.5) of 1..100 = 50.5 → 51
        expect(s.p95).toBe(95);
        // ≤150 checks → every check is its own point, oldest first
        expect(s.resolution).toBe("check");
        expect(s.series).toHaveLength(100);
        expect(s.series[0].t < s.series[99].t).toBe(true);
        expect(s.series.filter((p: { failed: number }) => p.failed).length).toBe(4);
        expect(s.statusCodes).toEqual(expect.arrayContaining([{ code: 200, count: 96 }, { code: 503, count: 4 }]));

        const week = await request(app).get(`/api/monitors/${monitorId}/stats?range=7d`).set(u.auth);
        expect(week.body.stats.total).toBe(101);
        expect(week.body.stats.max).toBe(9999);

        const proj = await request(app).get(`/api/projects/${p.id}/stats?range=24h`).set(u.auth);
        expect(proj.status).toBe(200);
        expect(proj.body.stats.total).toBe(100);
        expect(proj.body.stats.monitors[monitorId].uptime).toBeCloseTo(96, 5);

        expect((await request(app).get(`/api/monitors/${monitorId}/stats?range=1y`).set(u.auth)).status).toBe(400);
    });
});

describe("stats resolution", () => {
    it("switches to 72 time buckets when a range has more than 150 checks", async () => {
        allowLocal();
        const u = await newUser(app);
        const p = await newProject(app, u.auth);
        const m = await request(app).post("/api/monitors").set(u.auth).send({ projectId: p.id, url: `${targetUrl}/ok` });
        const monitorId = m.body.monitor.id as string;
        const prisma = await getPrisma();
        const now = Date.now();
        await prisma.monitorResult.createMany({
            data: Array.from({ length: 200 }, (_, i) => ({
                monitorId,
                responseTime: 100 + (i % 10),
                statusCode: 200,
                success: true,
                checkedAt: new Date(now - (i + 1) * 5 * 60_000), // every 5 min over ~16.7h
            })),
        });
        const res = await request(app).get(`/api/monitors/${monitorId}/stats?range=24h`).set(u.auth);
        expect(res.body.stats.resolution).toBe("bucket");
        expect(res.body.stats.bucketSeconds).toBe(1200);
        expect(res.body.stats.series).toHaveLength(72);
        expect(res.body.stats.series.reduce((n: number, b: { count: number }) => n + b.count, 0)).toBe(200);

        // The same monitor over 1h has only 12 checks → per-check points
        const hour = await request(app).get(`/api/monitors/${monitorId}/stats?range=1h`).set(u.auth);
        expect(hour.body.stats.resolution).toBe("check");
        expect(hour.body.stats.series).toHaveLength(hour.body.stats.total);
    });
});

describe("retention", () => {
    it("deletes results and logs older than RETENTION_DAYS", async () => {
        allowLocal();
        const u = await newUser(app);
        const p = await newProject(app, u.auth);
        const m = await request(app).post("/api/monitors").set(u.auth).send({ projectId: p.id, url: `${targetUrl}/ok` });
        const monitorId = m.body.monitor.id as string;
        const prisma = await getPrisma();
        const old = new Date(Date.now() - 40 * 86_400_000);
        await prisma.monitorResult.create({ data: { monitorId, responseTime: 1, statusCode: 200, success: true, checkedAt: old } });
        await prisma.monitorLog.create({ data: { monitorId, executionResult: "{}", createdAt: old } });
        await prisma.monitorResult.create({ data: { monitorId, responseTime: 1, statusCode: 200, success: true } });

        const { runRetention } = await import("../../src/services/retention.js");
        const summary = await runRetention();
        expect(summary.results).toBeGreaterThanOrEqual(1);
        expect(summary.logs).toBeGreaterThanOrEqual(1);
        expect(await prisma.monitorResult.count({ where: { monitorId } })).toBe(1);
    });
});

describe("api tester", () => {
    it("returns status, headers and body for a public URL", async () => {
        allowLocal(); // the local target stands in for a public host
        const u = await newUser(app);
        const res = await request(app).post("/api/monitors/test-url").set(u.auth).send({ url: `${targetUrl}/json`, method: "GET", headers: { Accept: "application/json" } });
        expect(res.status).toBe(200);
        expect(res.body.result).toMatchObject({ ok: true, statusCode: 200 });
        expect(JSON.parse(res.body.result.body)).toEqual({ ok: true });
        expect(res.body.result.headers["content-type"]).toBe("application/json");
    });
});
