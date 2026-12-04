import { Signup } from "@repo/validator";
import * as auth from "@/server/features/Auth/handlers";
import { route } from "@/server/http/route";

export const POST = route({ auth: false, body: Signup, rateLimit: auth.SIGNUP_LIMIT }, auth.signup);
