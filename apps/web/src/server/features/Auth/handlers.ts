import { pool } from "../../db/client";
import { sessionToken } from "../../http/auth";
import { clearSessionCookie, sessionCookie } from "../../http/cookies";
import { json, noContent } from "../../http/json";
import type { Ctx } from "../../http/route";
import * as auth from "./authService";

/** Mobile gets the token in the body; web gets an HttpOnly cookie and no token. */
export function respond(s: { user: unknown; token: string }, client: "web" | "mobile", status: number) {
  return client === "mobile"
    ? json({ user: s.user, token: s.token }, { status })
    : json({ user: s.user }, { status, headers: { "set-cookie": sessionCookie(s.token) } });
}

export async function logout({ req }: Ctx<true, undefined, undefined>) {
  await auth.logout(pool(), sessionToken(req)!);
  return noContent({ "set-cookie": clearSessionCookie() });
}
