import { AuthStart } from "@repo/validator";
import * as emailAuth from "@/server/features/EmailAuth/handlers";
import { route } from "@/server/http/route";

export const POST = route({ auth: false, body: AuthStart, rateLimit: emailAuth.START_LIMIT }, emailAuth.start);
