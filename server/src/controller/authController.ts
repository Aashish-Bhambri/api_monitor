import bcrypt from "bcryptjs";
import type { Request, Response } from "express";
import { prisma } from "../db/db.js";
import type { AuthRequest } from "../middleware/authMiddleware.js";
import { normalizeEmail, passwordProblem } from "../lib/validation.js";
import { sendMail } from "../services/mailer.js";
import { removeMonitorSchedule } from "../queues/monitorScheduler.js";
import {
    REFRESH_COOKIE,
    clearRefreshCookie,
    issueRefreshToken,
    randomToken,
    revokeAllSessions,
    sha256,
    signAccessToken,
    startSession,
} from "../services/tokens.js";

if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is not set");

const RESET_TTL_MS = 60 * 60_000;
const hash = (pw: string) => bcrypt.hash(pw, 10);
const publicUser = (u: { id: number; email: string; createdAt: Date }) => ({ id: u.id, email: u.email, createdAt: u.createdAt });

// Case-insensitive lookup so accounts created before emails were normalized still match.
const findUserByEmail = (email: string) => prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });

// A real hash to compare against when the user doesn't exist (keeps response time uniform).
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password-0", 10);

// SIGNUP → creates the user and starts a session
export const signup = async (req: Request, res: Response): Promise<void> => {
    const email = normalizeEmail(req.body?.email);
    if (!email) {
        res.status(400).json({ error: "A valid email address is required" });
        return;
    }
    const problem = passwordProblem(req.body?.password);
    if (problem) {
        res.status(400).json({ error: problem });
        return;
    }
    try {
        if (await findUserByEmail(email)) {
            res.status(400).json({ error: "User already exists" });
            return;
        }
        const user = await prisma.user.create({
            data: { email, password: await hash(req.body.password) },
            select: { id: true, email: true, createdAt: true },
        });
        const session = await startSession(res, req, user);
        res.status(201).json({ message: "User registered successfully", user: publicUser(user), ...session });
    } catch (error) {
        console.error("Signup error:", error);
        res.status(500).json({ error: "Internal server error" });
    }
};

// LOGIN
export const login = async (req: Request, res: Response): Promise<void> => {
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;
    if (!email || typeof password !== "string" || !password) {
        res.status(400).json({ error: "Email and password are required" });
        return;
    }
    try {
        const user = await findUserByEmail(email);
        const ok = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);
        if (!user || !ok) {
            res.status(400).json({ error: "Invalid email or password" });
            return;
        }
        const session = await startSession(res, req, user);
        res.status(200).json({ message: "Login successful", user: publicUser(user), ...session });
    } catch (error) {
        console.error("Login error:", error);
        res.status(500).json({ error: "Internal server error" });
    }
};

// REFRESH — rotates the refresh cookie and returns a new access token.
// Re-use of an already-rotated token revokes every session for that user.
export const refresh = async (req: Request, res: Response): Promise<void> => {
    const raw = req.cookies?.[REFRESH_COOKIE];
    if (typeof raw !== "string" || !raw) {
        res.status(401).json({ success: false, message: "No session" });
        return;
    }
    try {
        const row = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(raw) }, include: { user: true } });
        if (!row) {
            clearRefreshCookie(res);
            res.status(401).json({ success: false, message: "Session expired" });
            return;
        }
        if (row.revokedAt) {
            // Token theft signal: a rotated token came back. Kill all sessions.
            if (row.replacedBy) await revokeAllSessions(row.userId);
            clearRefreshCookie(res);
            res.status(401).json({ success: false, message: "Session expired" });
            return;
        }
        if (row.expiresAt < new Date()) {
            clearRefreshCookie(res);
            res.status(401).json({ success: false, message: "Session expired" });
            return;
        }
        const next = await issueRefreshToken(res, req, row.userId);
        await prisma.refreshToken.update({ where: { id: row.id }, data: { revokedAt: new Date(), replacedBy: next.id } });
        res.status(200).json({ token: signAccessToken(row.user), user: publicUser(row.user) });
    } catch (error) {
        console.error("Refresh error:", error);
        res.status(500).json({ success: false, message: "Internal server error" });
    }
};

// LOGOUT — revokes this device's refresh token
export const logout = async (req: Request, res: Response): Promise<void> => {
    const raw = req.cookies?.[REFRESH_COOKIE];
    try {
        if (typeof raw === "string" && raw) {
            await prisma.refreshToken.updateMany({ where: { tokenHash: sha256(raw), revokedAt: null }, data: { revokedAt: new Date() } });
        }
    } catch (error) {
        console.error("Logout error:", error);
    }
    clearRefreshCookie(res);
    res.status(200).json({ success: true });
};

// ME
export const me = async (req: AuthRequest, res: Response): Promise<void> => {
    const user = await prisma.user.findUnique({ where: { id: req.userId! }, select: { id: true, email: true, createdAt: true } });
    if (!user) {
        res.status(401).json({ success: false, message: "Account not found" });
        return;
    }
    res.status(200).json({ success: true, user });
};

// CHANGE PASSWORD — signs out every other device
export const changePassword = async (req: AuthRequest, res: Response): Promise<void> => {
    const { currentPassword, newPassword } = req.body ?? {};
    if (typeof currentPassword !== "string" || !currentPassword) {
        res.status(400).json({ success: false, message: "Current password is required" });
        return;
    }
    const problem = passwordProblem(newPassword);
    if (problem) {
        res.status(400).json({ success: false, message: problem });
        return;
    }
    if (currentPassword === newPassword) {
        res.status(400).json({ success: false, message: "New password must be different from the current one" });
        return;
    }
    try {
        const user = await prisma.user.findUnique({ where: { id: req.userId! } });
        if (!user || !(await bcrypt.compare(currentPassword, user.password))) {
            res.status(400).json({ success: false, message: "Current password is incorrect" });
            return;
        }
        await prisma.user.update({ where: { id: user.id }, data: { password: await hash(newPassword), passwordChangedAt: new Date() } });
        await revokeAllSessions(user.id);
        const session = await startSession(res, req, user);
        res.status(200).json({ success: true, message: "Password changed. Other devices were signed out.", ...session });
    } catch (error) {
        console.error("Change password error:", error);
        res.status(500).json({ success: false, message: "Internal server error" });
    }
};

// DELETE ACCOUNT — requires the password; removes projects, monitors and history
export const deleteAccount = async (req: AuthRequest, res: Response): Promise<void> => {
    const { password } = req.body ?? {};
    if (typeof password !== "string" || !password) {
        res.status(400).json({ success: false, message: "Password is required to delete your account" });
        return;
    }
    try {
        const user = await prisma.user.findUnique({ where: { id: req.userId! } });
        if (!user || !(await bcrypt.compare(password, user.password))) {
            res.status(400).json({ success: false, message: "Password is incorrect" });
            return;
        }
        const monitors = await prisma.monitor.findMany({ where: { project: { userId: user.id } }, select: { id: true } });
        await prisma.user.delete({ where: { id: user.id } }); // cascades to projects, monitors, tokens
        for (const m of monitors) removeMonitorSchedule(m.id).catch(() => {});
        clearRefreshCookie(res);
        res.status(200).json({ success: true, message: "Account deleted" });
    } catch (error) {
        console.error("Delete account error:", error);
        res.status(500).json({ success: false, message: "Internal server error" });
    }
};

// FORGOT PASSWORD — always 200 so it can't be used to discover accounts
export const forgotPassword = async (req: Request, res: Response): Promise<void> => {
    const email = normalizeEmail(req.body?.email);
    const generic = { success: true, message: "If an account exists for that email, a reset link is on its way." };
    if (!email) {
        res.status(400).json({ success: false, message: "A valid email address is required" });
        return;
    }
    try {
        const user = await findUserByEmail(email);
        if (user) {
            const token = randomToken();
            await prisma.passwordResetToken.create({
                data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + RESET_TTL_MS) },
            });
            const base = (process.env.APP_URL || process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");
            const link = `${base}/reset-password?token=${encodeURIComponent(token)}`;
            await sendMail({
                to: user.email,
                subject: "Reset your API Monitor password",
                text: `Someone (hopefully you) asked to reset the password for ${user.email}.\n\nReset it here (valid for 1 hour):\n${link}\n\nIf you didn't ask for this, you can ignore this email.`,
                html: `<p>Someone (hopefully you) asked to reset the password for <b>${user.email}</b>.</p><p><a href="${link}">Reset your password</a> — the link is valid for 1 hour.</p><p>If you didn't ask for this, you can ignore this email.</p>`,
            }).catch((err) => console.error("Password reset email failed:", err.message));
        }
        res.status(200).json(generic);
    } catch (error) {
        console.error("Forgot password error:", error);
        res.status(500).json({ success: false, message: "Internal server error" });
    }
};

// RESET PASSWORD — consumes a one-time token, signs out everywhere
export const resetPassword = async (req: Request, res: Response): Promise<void> => {
    const { token, password } = req.body ?? {};
    if (typeof token !== "string" || !token) {
        res.status(400).json({ success: false, message: "Reset token is required" });
        return;
    }
    const problem = passwordProblem(password);
    if (problem) {
        res.status(400).json({ success: false, message: problem });
        return;
    }
    try {
        const row = await prisma.passwordResetToken.findUnique({ where: { tokenHash: sha256(token) } });
        if (!row || row.usedAt || row.expiresAt < new Date()) {
            res.status(400).json({ success: false, message: "This reset link is invalid or has expired. Request a new one." });
            return;
        }
        const passwordHash = await hash(password);
        // Atomic: the token is consumed only if the password actually changes.
        // Longer maxWait than Prisma's 2s default — hosted databases can be slow to hand out a connection.
        await prisma.$transaction(
            [
                prisma.passwordResetToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
                prisma.passwordResetToken.updateMany({ where: { userId: row.userId, usedAt: null }, data: { usedAt: new Date() } }),
                prisma.user.update({ where: { id: row.userId }, data: { password: passwordHash, passwordChangedAt: new Date() } }),
            ],
            { maxWait: 10_000, timeout: 15_000 },
        );
        await revokeAllSessions(row.userId);
        res.status(200).json({ success: true, message: "Password updated. You can sign in now." });
    } catch (error) {
        console.error("Reset password error:", error);
        res.status(500).json({ success: false, message: "Internal server error" });
    }
};
