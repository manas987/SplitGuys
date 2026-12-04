import type { PaymentInput } from "@repo/validator";
import { pool } from "../../db/client";
import { json } from "../../http/json";
import type { AuthCtx as C } from "../../http/route";
import { createPayment } from "./paymentsService";

export const create = async ({ user, body }: C<typeof PaymentInput>) =>
  json(await createPayment(pool(), user.id, body), { status: 201 });
