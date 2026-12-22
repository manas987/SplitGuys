import * as expenses from "@/server/features/Expenses/handlers";
import { route, WRITE_LIMIT } from "@/server/http/route";

export const POST = route({ auth: true, rateLimit: WRITE_LIMIT }, expenses.restore);
