import { ResetPassword } from "@repo/validator";
import * as reset from "@/server/features/PasswordReset/handlers";
import { route } from "@/server/http/route";

export const POST = route({ auth: false, body: ResetPassword, rateLimit: reset.RESET_LIMIT }, reset.resetPassword);
