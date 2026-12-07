import { expect, test } from "bun:test";
import { ApiError } from "@repo/api-client";
import { renderToStaticMarkup as html } from "react-dom/server";
import { DeleteConsequences, deleteMessage } from "./DeleteAccountDialog";
import { DeleteAccountInfoView } from "./DeleteAccountInfoView";
import { DeletedNotice } from "./LandingView";

const err = (status: number, code: string, retry?: number) => new ApiError(status, code, code, undefined, retry);

test("delete errors map to calm, specific copy", () => {
  expect(deleteMessage(err(400, "INVALID_CODE"))).toEqual({ text: "That code is wrong or has expired. Send a new one." });
  expect(deleteMessage(err(409, "BALANCES_NOT_SETTLED"))).toEqual({ text: "Settle up with everyone before deleting your account.", settle: true });
  expect(deleteMessage(err(429, "RATE_LIMITED", 90))).toEqual({ text: "Too many attempts. Try again in 2 minutes." });
  expect(deleteMessage(err(400, "VALIDATION_ERROR"))).toEqual({ text: "Enter the 6-digit code." });
  expect(deleteMessage(new Error("offline"))).toEqual({ text: "Couldn't reach the server. Try again." });
});

test("confirm dialog spells out the consequences", () => {
  const out = html(<DeleteConsequences />);
  for (const s of ["groups and friends", "Deleted user", "can&#x27;t be undone", "settled up"]) expect(out).toContain(s);
});

test("landing notice after deletion", () => {
  expect(html(<DeletedNotice />)).toContain("Your account was deleted");
});

test("public /delete-account explains how, what's kept, and links to sign in", () => {
  const out = html(<DeleteAccountInfoView />);
  for (const s of ["Delete your SplitGuys account", "Account → Delete account", "settle up", "Deleted user", 'href="/login?next=%2Faccount"', 'href="/privacy"'])
    expect(out).toContain(s);
});
