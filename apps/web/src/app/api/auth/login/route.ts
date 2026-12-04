import { Login } from "@repo/validator";
import * as auth from "@/server/features/Auth/handlers";
import { route } from "@/server/http/route";

export const POST = route({ auth: false, body: Login, rateLimit: auth.LOGIN_LIMIT }, auth.login);
