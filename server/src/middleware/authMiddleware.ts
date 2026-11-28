import type { NextFunction, Request, Response } from "express";
import { verifyAccessToken } from "../services/tokens.js";

export interface AuthRequest extends Request {
    userId?: number;
}

export const authenticate = (req: AuthRequest, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
        res.status(401).json({ success: false, message: "Unauthorized" });
        return;
    }
    const token = header.slice(7).trim();
    if (!token) {
        res.status(401).json({ success: false, message: "Token missing" });
        return;
    }
    if (!process.env.JWT_SECRET) {
        res.status(500).json({ success: false, message: "Server misconfigured" });
        return;
    }
    const payload = verifyAccessToken(token);
    if (!payload) {
        res.status(401).json({ success: false, message: "Invalid or expired token" });
        return;
    }
    req.userId = payload.userId;
    next();
};
