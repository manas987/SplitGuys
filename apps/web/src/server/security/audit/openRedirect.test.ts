// §9 (web): AuthForm sends the user to safeNext(?next=) after login. URL parsing strips tab/newline,
// so "/\t/evil.com" passes the `//` check but resolves to https://evil.com → open redirect / phishing.
// Fix (apps/web/src/lib/format.ts safeNext): resolve with new URL(next, origin) and require same origin
// (or reject any control char), returning pathname+search+hash.
import { expect, test } from "bun:test";
import { safeNext } from "../../../lib/format";

const ORIGIN = "https://app.example";
test.each(["/\t/evil.com", "/\n/evil.com", "/\r/evil.com", "/\t\\evil.com"])("safeNext(%p) stays same-origin", (next) => {
  expect(new URL(safeNext(next), ORIGIN).origin).toBe(ORIGIN);
});
