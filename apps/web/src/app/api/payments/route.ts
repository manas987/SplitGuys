import { PaymentInput } from "@repo/validator";
import * as payments from "@/server/features/Payments/handlers";
import { route } from "@/server/http/route";

export const POST = route({ auth: true, body: PaymentInput }, payments.create);
