import { pool } from "@/server/db/client";
import { listSpending } from "@/server/features/Me/spending";
import { route } from "@/server/http/route";

export const GET = route({ auth: true }, ({ user }) => listSpending(pool(), user.id));
