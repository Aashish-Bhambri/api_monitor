import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import type { Response, Request } from "express";
import { prisma } from "../db/db.js";

export const REFRESH_COOKIE = "apimon_rt";
const ACCESS_TTL_S = Number(process.env.ACCESS_TOKEN_TTL_SECONDS ?? 15 * 60);
const REFRESH_TTL_MS = Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 30) * 86_400_000;

const secret = () => {
    const s = process.env.JWT_SECRET;
    if (!s) throw new Error("JWT_SECRET is not set");
    return s;
};

export const sha256 = (v: string) => crypto.createHash("sha256").update(v).digest("hex");
export const randomToken = () => crypto.randomBytes(32).toString("base64url");

export function signAccessToken(user: { id: number; email: string }) {
    return jwt.sign({ userId: user.id, email: user.email, typ: "access" }, secret(), { expiresIn: ACCESS_TTL_S });
}

export function verifyAccessToken(token: string): { userId: number; email?: string } | null {
    try {
        const d = jwt.verify(token, secret());
        if (typeof d === "string" || typeof d.userId !== "number") return null;
        if (d.typ !== undefined && d.typ !== "access") return null;
        return { userId: d.userId, email: d.email };
    } catch {
        return null;
    }
}

function cookieOptions() {
    // Same-origin in dev (Vite proxy) and prod (Vercel rewrite) → Lax works.
    // If the frontend calls the API cross-site, set COOKIE_SAMESITE=none (requires HTTPS).
    const sameSite = (process.env.COOKIE_SAMESITE as "lax" | "strict" | "none" | undefined) ?? "lax";
    return {
        httpOnly: true,
        secure: sameSite === "none" || process.env.NODE_ENV === "production" || !!process.env.VERCEL,
        sameSite,
        path: "/api/auth",
        maxAge: REFRESH_TTL_MS,
    };
}

export async function issueRefreshToken(res: Response, req: Request, userId: number) {
    const token = randomToken();
    const row = await prisma.refreshToken.create({
        data: {
            userId,
            tokenHash: sha256(token),
            expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
            userAgent: String(req.headers["user-agent"] ?? "").slice(0, 200) || null,
        },
    });
    res.cookie(REFRESH_COOKIE, token, cookieOptions());
    return row;
}

export function clearRefreshCookie(res: Response) {
    const { maxAge: _m, ...opts } = cookieOptions();
    res.clearCookie(REFRESH_COOKIE, opts);
}

/** Starts a session: short-lived access token in the body, refresh token in an httpOnly cookie. */
export async function startSession(res: Response, req: Request, user: { id: number; email: string }) {
    await issueRefreshToken(res, req, user.id);
    return { token: signAccessToken(user), expiresIn: ACCESS_TTL_S };
}

export const revokeAllSessions = (userId: number) =>
    prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
