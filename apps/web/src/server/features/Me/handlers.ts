import type { DeleteAccount, UpdateMe } from "@repo/validator";
import { pool } from "../../db/client";
import { clearSessionCookie } from "../../http/cookies";
import { noContent } from "../../http/json";
import type { Ctx } from "../../http/route";
import { checkCode } from "../EmailAuth/emailAuthService";
import { guardCode } from "../EmailAuth/handlers";
import { deleteAccount } from "./deleteAccount";
import { getMe, updateMe } from "./meService";

export const DELETE_LIMIT = { name: "delete-account", limit: 10, windowMs: 3_600_000, per: "user" as const };

export const get = ({ user }: Ctx<true, undefined, undefined>) => getMe(pool(), user.id);

export const update = ({ user, body }: Ctx<true, typeof UpdateMe, undefined>) =>
  updateMe(pool(), user.id, body);

/** Re-auth with an emailed code (same wrong-guess cap as sign-in), then anonymize; 204 clears the web cookie. */
export async function remove({ user, body }: Ctx<true, typeof DeleteAccount, undefined>) {
  // Not consumed here: deleteAccount deletes the code in its transaction, so a 409 (unsettled) leaves it usable.
  await guardCode(user.email, () => checkCode(pool(), user.email, body.code, false));
  await deleteAccount(pool(), user.id);
  return noContent({ "set-cookie": clearSessionCookie() });
}
