import { ForgotPassword } from "@repo/validator";
import * as reset from "@/server/features/PasswordReset/handlers";
import { route } from "@/server/http/route";

export const POST = route({ auth: false, body: ForgotPassword, rateLimit: reset.FORGOT_LIMIT }, reset.forgotPassword);
