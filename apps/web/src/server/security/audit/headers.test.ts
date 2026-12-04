// §9 Headers: nosniff / X-Frame-Options / Referrer-Policy are set in next.config.ts, but no
// Content-Security-Policy (spec defers it: "add nonce-based CSP before public deploy"). Red until added.
import { expect, test } from "bun:test";
import config from "../../../../next.config";

test("every page carries the §9 security headers, including a CSP", async () => {
  const rules = (await config.headers?.()) ?? [];
  const h = Object.fromEntries(rules.find((r) => r.source === "/:path*")?.headers.map((x) => [x.key.toLowerCase(), x.value]) ?? []);
  expect(h).toMatchObject({ "x-content-type-options": "nosniff", "x-frame-options": "DENY", "referrer-policy": "strict-origin-when-cross-origin" });
  expect(h["content-security-policy"]).toBeString();
});
