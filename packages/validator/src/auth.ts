import { z } from "zod";
import { CurrencyCode, Email, Name } from "./common";

const Client = z.enum(["web", "mobile"]).default("web");
const Code = z.string().regex(/^\d{6}$/);

/** Passwordless sign-in, step 1: mails a 6-digit code. */
export const AuthStart = z.object({ email: Email });
/** Step 2: the code signs in (and creates the account: `name` is required then). */
export const VerifyCode = z.object({ email: Email, code: Code, name: Name.optional(), client: Client });
export const UpdateMe = z.object({
  name: Name.optional(),
  defaultCurrency: CurrencyCode.optional(),
});
/** DELETE /me: re-auth with a code mailed via AuthStart. */
export const DeleteAccount = z.object({ code: Code });
