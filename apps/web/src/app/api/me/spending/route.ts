import { SpendingQuery } from "@repo/validator";
import { pool } from "@/server/db/client";
import { listSpending } from "@/server/features/Me/spending";
import { route } from "@/server/http/route";

export const GET = route({ auth: true, query: SpendingQuery }, ({ user, query }) => listSpending(pool(), user.id, query));
