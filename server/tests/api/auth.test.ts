import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import type { Express } from "express";
import { getApp, getPrisma, newUser, PASSWORD, uniqueEmail } from "../helpers.js";

const sent: { to: string; text: string }[] = [];
vi.mock("../../src/services/mailer.js", () => ({
    mailConfigured: () => true,
    sendMail: async (m: { to: string; text: string }) => {
        sent.push(m);
    },
}));

let app: Express;
beforeAll(async () => {
    app = await getApp();
});

const refreshCookie = (res: request.Response) => (res.headers["set-cookie"] as unknown as string[] | undefined)?.find((c) => c.startsWith("apimon_rt="));

describe("signup", () => {
    it("rejects weak passwords on the server", async () => {
        const res = await request(app).post("/api/auth/signup").send({ email: uniqueEmail(), password: "short" });
        expect(res.status).toBe(400);
        expect(res.body.error).toMatch(/at least 8/);
    });

    it("rejects invalid emails", async () => {
        const res = await request(app).post("/api/auth/signup").send({ email: "nope", password: PASSWORD });
        expect(res.status).toBe(400);
    });

    it("creates the user, returns an access token and sets an httpOnly refresh cookie", async () => {
        const res = await request(app).post("/api/auth/signup").send({ email: uniqueEmail(), password: PASSWORD });
        expect(res.status).toBe(201);
        expect(res.body.token).toBeTypeOf("string");
        expect(res.body.user.password).toBeUndefined();
        const cookie = refreshCookie(res)!;
        expect(cookie).toMatch(/HttpOnly/i);
        expect(cookie).toMatch(/Path=\/api\/auth/);
    });

    it("treats emails case-insensitively", async () => {
        const email = uniqueEmail();
        await request(app).post("/api/auth/signup").send({ email, password: PASSWORD }).expect(201);
        const dup = await request(app).post("/api/auth/signup").send({ email: email.toUpperCase(), password: PASSWORD });
        expect(dup.status).toBe(400);
        const login = await request(app).post("/api/auth/login").send({ email: email.toUpperCase(), password: PASSWORD });
        expect(login.status).toBe(200);
    });
});

describe("login / refresh / logout", () => {
    it("rejects a wrong password with a generic message", async () => {
        const { email } = await newUser(app);
        const res = await request(app).post("/api/auth/login").send({ email, password: "Wrong-pass-1" });
        expect(res.status).toBe(400);
        expect(res.body.error).toBe("Invalid email or password");
    });

    it("rotates the refresh token and detects re-use", async () => {
        const { agent } = await newUser(app);
        const first = await agent.post("/api/auth/refresh");
        expect(first.status).toBe(200);
        expect(first.body.token).toBeTypeOf("string");
        const rotatedCookie = refreshCookie(first)!;
        expect(rotatedCookie).toBeTruthy();

        // Second refresh with the new cookie works
        const second = await agent.post("/api/auth/refresh");
        expect(second.status).toBe(200);

        // Replaying the first (already rotated) cookie revokes every session
        const stale = rotatedCookie.split(";")[0]!;
        const replay = await request(app).post("/api/auth/refresh").set("Cookie", stale);
        expect(replay.status).toBe(401);
        const afterReuse = await agent.post("/api/auth/refresh");
        expect(afterReuse.status).toBe(401);
    });

    it("logout revokes the session", async () => {
        const { agent } = await newUser(app);
        await agent.post("/api/auth/logout").expect(200);
        const res = await agent.post("/api/auth/refresh");
        expect(res.status).toBe(401);
    });

    it("returns 401 without a cookie", async () => {
        expect((await request(app).post("/api/auth/refresh")).status).toBe(401);
    });

    it("access tokens reach protected routes and /me", async () => {
        const { auth, email } = await newUser(app);
        const me = await request(app).get("/api/auth/me").set(auth);
        expect(me.status).toBe(200);
        expect(me.body.user.email).toBe(email);
        expect((await request(app).get("/api/projects")).status).toBe(401);
        expect((await request(app).get("/api/projects").set({ Authorization: "Bearer garbage" })).status).toBe(401);
    });
});

describe("account management", () => {
    it("changes the password and signs out other sessions", async () => {
        const u = await newUser(app);
        const other = request.agent(app);
        await other.post("/api/auth/login").send({ email: u.email, password: u.password }).expect(200);

        const bad = await request(app).post("/api/auth/change-password").set(u.auth).send({ currentPassword: "nope-nope-1", newPassword: "Another-pass-2" });
        expect(bad.status).toBe(400);

        const ok = await u.agent.post("/api/auth/change-password").set(u.auth).send({ currentPassword: u.password, newPassword: "Another-pass-2" });
        expect(ok.status).toBe(200);
        expect(ok.body.token).toBeTypeOf("string");

        expect((await other.post("/api/auth/refresh")).status).toBe(401);
        expect((await u.agent.post("/api/auth/refresh")).status).toBe(200); // the new session survives
        expect((await request(app).post("/api/auth/login").send({ email: u.email, password: "Another-pass-2" })).status).toBe(200);
    });

    it("resets a forgotten password with a one-time link", async () => {
        const u = await newUser(app);
        sent.length = 0;

        const unknown = await request(app).post("/api/auth/forgot-password").send({ email: uniqueEmail() });
        expect(unknown.status).toBe(200); // no account enumeration
        expect(sent).toHaveLength(0);

        await request(app).post("/api/auth/forgot-password").send({ email: u.email }).expect(200);
        expect(sent).toHaveLength(1);
        const token = decodeURIComponent(sent[0]!.text.match(/token=([^\s]+)/)![1]!);
        expect(sent[0]!.text).toContain("http://app.test/reset-password?token=");

        const weak = await request(app).post("/api/auth/reset-password").send({ token, password: "weak" });
        expect(weak.status).toBe(400);

        await request(app).post("/api/auth/reset-password").send({ token, password: "Brand-new-pass-3" }).expect(200);
        const reuse = await request(app).post("/api/auth/reset-password").send({ token, password: "Brand-new-pass-4" });
        expect(reuse.status).toBe(400);

        expect((await u.agent.post("/api/auth/refresh")).status).toBe(401); // sessions revoked
        expect((await request(app).post("/api/auth/login").send({ email: u.email, password: "Brand-new-pass-3" })).status).toBe(200);
    });

    it("rejects expired reset tokens", async () => {
        const u = await newUser(app);
        sent.length = 0;
        await request(app).post("/api/auth/forgot-password").send({ email: u.email }).expect(200);
        const token = decodeURIComponent(sent[0]!.text.match(/token=([^\s]+)/)![1]!);
        const prisma = await getPrisma();
        await prisma.passwordResetToken.updateMany({ where: { userId: u.userId }, data: { expiresAt: new Date(Date.now() - 1000) } });
        const res = await request(app).post("/api/auth/reset-password").send({ token, password: "Brand-new-pass-3" });
        expect(res.status).toBe(400);
        expect(res.body.message).toMatch(/expired/);
    });

    it("deletes the account and everything in it", async () => {
        const u = await newUser(app);
        const project = await request(app).post("/api/projects").set(u.auth).send({ name: "Doomed" });
        expect(project.status).toBe(201);

        const wrong = await request(app).delete("/api/auth/account").set(u.auth).send({ password: "wrong-pass-1" });
        expect(wrong.status).toBe(400);

        await request(app).delete("/api/auth/account").set(u.auth).send({ password: u.password }).expect(200);
        const prisma = await getPrisma();
        expect(await prisma.user.findUnique({ where: { id: u.userId } })).toBeNull();
        expect(await prisma.project.findUnique({ where: { id: project.body.project.id } })).toBeNull();
        expect((await request(app).get("/api/auth/me").set(u.auth)).status).toBe(401);
    });
});

describe("rate limiting", () => {
    afterEach(() => {
        process.env.RATE_LIMIT_DISABLED = "true";
    });

    it("locks an account after 10 failed logins", async () => {
        const { email } = await newUser(app);
        process.env.RATE_LIMIT_DISABLED = "false";
        const codes: number[] = [];
        for (let i = 0; i < 11; i++) {
            codes.push((await request(app).post("/api/auth/login").send({ email, password: `Wrong-${i}-pass` })).status);
        }
        expect(codes.slice(0, 10).every((c) => c === 400)).toBe(true);
        expect(codes[10]).toBe(429);
    });
});
