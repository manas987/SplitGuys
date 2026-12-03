import { z } from "zod";
import { CurrencyCode, Email, Name } from "./common";

const Client = z.enum(["web", "mobile"]).default("web");

export const Signup = z.object({
  name: Name,
  email: Email,
  password: z.string().min(8).max(128),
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
