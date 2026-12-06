import { expect, test } from "bun:test";
import { renderToStaticMarkup as html } from "react-dom/server";
import { PrivacyView } from "./PrivacyView";

test("privacy policy covers data, third parties, permissions and contact", () => {
  const out = html(<PrivacyView />);
  for (const s of ["Privacy policy", "password hash", "receipt", "IP address", "Vercel", "Neon", "Vercel Blob", "Resend",
    "camera", "privacy@example.com", "don&#x27;t sell", "advertising"]) expect(out).toContain(s);
});

test("deletion: in-app option + link to /delete-account", () => {
  const out = html(<PrivacyView />);
  expect(out).toContain("Account → Delete account");
  expect(out).toContain('href="/delete-account"');
});
