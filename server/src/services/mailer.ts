/**
 * Minimal transactional email sender.
 *  - RESEND_API_KEY + MAIL_FROM set → sends through Resend's HTTP API.
 *  - Otherwise (local dev) → logs the message to the console instead.
 */
export interface Mail {
    to: string;
    subject: string;
    text: string;
    html?: string;
}

export const mailConfigured = () => !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM);

export async function sendMail(mail: Mail): Promise<void> {
    if (!mailConfigured()) {
        if (process.env.NODE_ENV !== "test") {
            console.log(`\n[mail:dev] To: ${mail.to}\n[mail:dev] Subject: ${mail.subject}\n${mail.text}\n`);
        }
        return;
    }
    const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: process.env.MAIL_FROM, to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html }),
    });
    if (!res.ok) throw new Error(`Email send failed (${res.status}): ${await res.text().catch(() => "")}`);
}
