import type { DeleteAccount, UpdateMe } from "@repo/validator";
import { pool } from "../../db/client";
import { clearSessionCookie } from "../../http/cookies";
import { noContent } from "../../http/json";
import { type Ctx, clientKey } from "../../http/route";
import { invalidCredentials } from "../Auth/authService";
import { checkLocked, recordFailure } from "../Auth/handlers";
import { deleteAccount, passwordMatches } from "./deleteAccount";
import { getMe, updateMe } from "./meService";

export const DELETE_LIMIT = { name: "delete-account", limit: 10, windowMs: 3_600_000, per: "user" as const };

export const get = ({ user }: Ctx<true, undefined, undefined>) => getMe(pool(), user.id);

export const update = ({ user, body }: Ctx<true, typeof UpdateMe, undefined>) =>
  updateMe(pool(), user.id, body);

/** Re-auth like login (same lockout counters), then anonymize; 204 clears the web cookie. */
export async function remove({ req, user, body }: Ctx<true, typeof DeleteAccount, undefined>) {
  const client = clientKey(req);
  await checkLocked(user.email, client);
  if (!(await passwordMatches(pool(), user.id, body.password))) {
    await recordFailure(user.email, client);
    throw invalidCredentials();
  }
  await deleteAccount(pool(), user.id);
  return noContent({ "set-cookie": clearSessionCookie() });
}
