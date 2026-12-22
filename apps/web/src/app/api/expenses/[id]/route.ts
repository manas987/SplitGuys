import { ExpenseUpdate } from "@repo/validator";
import * as expenses from "@/server/features/Expenses/handlers";
import { route, WRITE_LIMIT } from "@/server/http/route";

export const GET = route({ auth: true }, expenses.get);
export const PATCH = route({ auth: true, body: ExpenseUpdate, rateLimit: expenses.EDIT_LIMIT }, expenses.update);
export const DELETE = route({ auth: true, rateLimit: WRITE_LIMIT }, expenses.remove);
