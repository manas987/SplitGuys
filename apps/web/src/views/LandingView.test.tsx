import { expect, test } from "bun:test";
import { formatMoney } from "@repo/core";
import { renderToStaticMarkup as html } from "react-dom/server";
import { REPO_URL } from "../lib/format";
import { PREVIEW } from "../components/landing/LedgerPreview";
import { LandingView } from "./LandingView";

const out = html(<LandingView />);
const text = out.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("preview header is the sum of the preview rows (one currency, numbers add up)", () => {
  const net = PREVIEW.reduce((s, e) => s + BigInt(e.myNetMinor), 0n);
  expect(net).toBe(680000n);
  expect(text).toContain(`You are owed ${formatMoney(net, "INR")}`);
  expect(PREVIEW.every((e) => e.currencyCode === "INR")).toBe(true);
  expect(text).toContain("Kabir pays you");
});

test("GitHub links point at the real repo; no bare github.com", () => {
  expect(out).toContain(`href="${REPO_URL}"`);
  expect(out).not.toContain('href="https://github.com/"');
});

test("one hero CTA, no duplicate 'Get started', no numbered feature cards or slogans", () => {
  expect(out.match(/data-testid="landing-cta"/g)).toHaveLength(1);
  expect(text).not.toMatch(/Get started|Start splitting|No ads|calm|\b01\b[\s\S]*\b02\b[\s\S]*\b03\b/);
});

test("footer links to the real pages", () => {
  for (const href of ["/download", "/privacy", "/delete-account"]) expect(out).toContain(`href="${href}"`);
});

test("deleted notice is plain", () => {
  expect(html(<LandingView deleted />)).toContain("Your account was deleted.");
  expect(html(<LandingView deleted />)).not.toContain("Thanks for splitting");
});
