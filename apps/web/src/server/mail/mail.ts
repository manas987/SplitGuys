// Tiny mailer, no deps. Transports (env): Resend when RESEND_API_KEY + MAIL_FROM are set;
// plus a JSON outbox file per message (MAIL_OUTBOX_DIR, default ./.data/outbox outside production)
// so dev and e2e can read links. Production with neither: warn once and drop.
import { randomUUID } from "node:crypto";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { after } from "next/server";
import { env } from "../env";

/**
 * after() keeps a serverless function alive until the task ends (Vercel kills bare promises).
 * Outside a request (seed, scripts) after() throws, so the task just runs. Test seam.
 */
export const bg: { after: (task: () => Promise<unknown>) => void } = {
  after: (task) => {
    try {
      after(task);
    } catch {
      void task();
    }
  },
};

export type Mail = { to: string; subject: string; text: string; html: string };

/** RFC 2606/6761 reserved names: never deliverable, so never worth a Resend call (seed and e2e users live here). */
const RESERVED = /@(?:[^@]+\.)?(?:example\.(?:com|net|org)|[^@.]+\.(?:test|example|invalid|localhost)|invalid|localhost)$/i;

let warned = false;
export const resetMailWarning = () => void (warned = false);

/** `opts.fetch` is the test seam: under NODE_ENV=test Resend is used only when a fetch is injected. */
export async function sendMail(m: Mail, opts: { fetch?: typeof fetch } = {}): Promise<void> {
  const e = env();
  const prod = process.env.NODE_ENV === "production";
  const send = opts.fetch ?? (process.env.NODE_ENV === "test" ? undefined : fetch);
  const resend = e.RESEND_API_KEY && e.MAIL_FROM && send && !RESERVED.test(m.to);
  const dir = e.MAIL_OUTBOX_DIR || (prod ? undefined : "./.data/outbox");

  if (dir) {
    const file = join(resolve(dir), `${Date.now()}-${randomUUID()}.json`);
    await mkdir(resolve(dir), { recursive: true });
    // Write then rename, so a reader polling the outbox never sees a half-written file.
    await writeFile(`${file}.part`, JSON.stringify({ ...m, createdAt: new Date().toISOString() }, null, 2));
    await rename(`${file}.part`, file);
    console.info(`[mail] "${m.subject}" to ${m.to} → ${file}`); // never the body: it carries tokens
  }
  if (resend) {
    const r = await send("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${e.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: e.MAIL_FROM, to: [m.to], subject: m.subject, text: m.text, html: m.html }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) throw new Error(`Resend responded ${r.status}`);
  } else if (!dir && !warned && !RESERVED.test(m.to)) { // reserved (seed/e2e) addresses are skipped on purpose
    warned = true;
    console.warn("No mail transport configured (set RESEND_API_KEY and MAIL_FROM): emails are dropped.");
  }
}
