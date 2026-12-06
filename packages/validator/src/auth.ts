import { z } from "zod";
import { CurrencyCode, Email, Name } from "./common";

const Client = z.enum(["web", "mobile"]).default("web");

const Password = z.string().min(8).max(128);

export const Signup = z.object({
  name: Name,
  email: Email,
  password: Password,
  client: Client,
});
export const Login = z.object({
  email: Email,
  password: z.string().min(1).max(128),
  client: Client,
});
export const UpdateMe = z.object({
  name: Name.optional(),
  defaultCurrency: CurrencyCode.optional(),
});
/** DELETE /me: re-auth with the current password. */
export const DeleteAccount = z.object({ password: z.string().min(1).max(128) });
export const ForgotPassword = z.object({ email: Email });
export const ResetPassword = z.object({ token: z.string().min(1).max(200), password: Password });
