// The dev API (:3000) writes every email as JSON to apps/web/.data/outbox (non-production): read sign-in codes there.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const DIR = new URL("../../web/.data/outbox/", import.meta.url).pathname;

/** Code from the newest mail to `to` written at or after `since` (ms); polls up to 15 s. */
export async function codeFor(to: string, since: number): Promise<string> {
  for (let i = 0; i < 150; i++) {
    const files = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith(".json") && Number(f.split("-")[0]) >= since).sort() : [];
    for (const f of files.reverse()) {
      const m = JSON.parse(readFileSync(join(DIR, f), "utf8")) as { to: string; text: string };
      const code = m.to === to ? m.text.match(/\b(\d{6})\b/)?.[1] : undefined;
      if (code) return code;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`no code mailed to ${to} (is the API on :3000 running outside production?)`);
}
