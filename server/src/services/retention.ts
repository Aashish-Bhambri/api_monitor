import { prisma } from "../db/db.js";

const DAY = 86_400_000;

export const retentionDays = () => {
    const n = Number(process.env.RETENTION_DAYS ?? 30);
    return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 30;
};
export const incidentRetentionDays = () => {
    const n = Number(process.env.INCIDENT_RETENTION_DAYS ?? 365);
    return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 365;
};

/**
 * Deletes check results and logs older than RETENTION_DAYS (default 30),
 * resolved incidents older than INCIDENT_RETENTION_DAYS (default 365),
 * and expired/used auth tokens. Runs daily from the maintenance worker.
 */
export async function runRetention(now = new Date()) {
    const cutoff = new Date(now.getTime() - retentionDays() * DAY);
    const incidentCutoff = new Date(now.getTime() - incidentRetentionDays() * DAY);

    // Sequential, no transaction: each delete stands alone, and big deletes shouldn't hold one long transaction.
    const results = await prisma.monitorResult.deleteMany({ where: { checkedAt: { lt: cutoff } } });
    const logs = await prisma.monitorLog.deleteMany({ where: { createdAt: { lt: cutoff } } });
    const incidents = await prisma.incident.deleteMany({ where: { status: "RESOLVED", resolvedAt: { lt: incidentCutoff } } });
    const refreshTokens = await prisma.refreshToken.deleteMany({
        where: { OR: [{ expiresAt: { lt: now } }, { revokedAt: { lt: new Date(now.getTime() - 7 * DAY) } }] },
    });
    const resetTokens = await prisma.passwordResetToken.deleteMany({ where: { OR: [{ expiresAt: { lt: now } }, { usedAt: { not: null } }] } });

    const summary = {
        cutoff: cutoff.toISOString(),
        results: results.count,
        logs: logs.count,
        incidents: incidents.count,
        refreshTokens: refreshTokens.count,
        resetTokens: resetTokens.count,
    };
    console.log("Retention cleanup:", summary);
    return summary;
}
