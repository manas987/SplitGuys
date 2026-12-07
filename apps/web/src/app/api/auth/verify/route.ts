import { VerifyCode } from "@repo/validator";
import * as emailAuth from "@/server/features/EmailAuth/handlers";
import { route } from "@/server/http/route";

export const POST = route({ auth: false, body: VerifyCode, rateLimit: emailAuth.VERIFY_LIMIT }, emailAuth.verify);
