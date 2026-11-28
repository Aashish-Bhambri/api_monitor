import { Router } from "express";
import {
    changePassword,
    deleteAccount,
    forgotPassword,
    login,
    logout,
    me,
    refresh,
    resetPassword,
    signup,
} from "../controller/authController.js";
import { authenticate } from "../middleware/authMiddleware.js";
import { loginLimiter, passwordResetLimiter, refreshLimiter, signupLimiter } from "../middleware/rateLimit.js";

const router = Router();

router.post("/signup", signupLimiter, signup);
router.post("/login", ...loginLimiter, login);
router.post("/refresh", refreshLimiter, refresh);
router.post("/logout", logout);
router.post("/forgot-password", passwordResetLimiter, forgotPassword);
router.post("/reset-password", passwordResetLimiter, resetPassword);

router.get("/me", authenticate, me);
router.post("/change-password", authenticate, ...loginLimiter, changePassword);
router.delete("/account", authenticate, ...loginLimiter, deleteAccount);

export default router;
