import request from "supertest";
import type { Express } from "express";

let counter = 0;
export const uniqueEmail = () => `user${Date.now()}${++counter}@example.com`;
export const PASSWORD = "Sup3rSecret!";

export async function getApp(): Promise<Express> {
    const { createApp } = await import("../src/app.js");
    return createApp();
}

export async function getPrisma() {
    return (await import("../src/db/db.js")).prisma;
}

/** Signs up a fresh user and returns an agent that keeps cookies, plus the access token. */
export async function newUser(app: Express, email = uniqueEmail(), password = PASSWORD) {
    const agent = request.agent(app);
    const res = await agent.post("/api/auth/signup").send({ email, password });
    if (res.status !== 201) throw new Error(`signup failed: ${res.status} ${JSON.stringify(res.body)}`);
    const token = res.body.token as string;
    const auth = { Authorization: `Bearer ${token}` };
    return { agent, token, auth, email, password, userId: res.body.user.id as number };
}

export async function newProject(app: Express, auth: Record<string, string>, name = "Test project") {
    const res = await request(app).post("/api/projects").set(auth).send({ name });
    if (res.status !== 201) throw new Error(`project failed: ${res.status} ${JSON.stringify(res.body)}`);
    return res.body.project as { id: string; name: string };
}
