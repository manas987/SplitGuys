import { expect, test } from "bun:test";
import { renderToStaticMarkup as html } from "react-dom/server";
import { PrivacyView } from "./PrivacyView";

test("privacy policy covers data, third parties, permissions and contact", () => {
  const out = html(<PrivacyView />);
  for (const s of ["Privacy policy", "sign-in code", "receipt", "IP address", "Vercel", "Neon", "Vercel Blob", "Resend",
    "camera", "manaskushwaha123@gmail.com", "don&#x27;t sell", "advertising"]) expect(out).toContain(s);
});

test("no password is collected", () => {
  const out = html(<PrivacyView />);
  expect(out).toContain("We never ask for a password");
  expect(out.replace("We never ask for a password", "")).not.toMatch(/password/i);
});

test("deletion: in-app option + link to /delete-account", () => {
  const out = html(<PrivacyView />);
  expect(out).toContain("Account → Delete account");
  expect(out).toContain('href="/delete-account"');
});
