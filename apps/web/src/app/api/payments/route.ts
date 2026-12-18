import { PaymentInput } from "@repo/validator";
import { MONEY_WRITE_LIMIT } from "@/server/features/Expenses/handlers";
import * as payments from "@/server/features/Payments/handlers";
import { route } from "@/server/http/route";

export const POST = route({ auth: true, body: PaymentInput, rateLimit: MONEY_WRITE_LIMIT }, payments.create);
