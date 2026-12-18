import { ExpenseInput, ExpenseListQuery } from "@repo/validator";
import * as expenses from "@/server/features/Expenses/handlers";
import { route } from "@/server/http/route";

export const GET = route({ auth: true, query: ExpenseListQuery }, expenses.list);
export const POST = route({ auth: true, body: ExpenseInput, rateLimit: expenses.MONEY_WRITE_LIMIT }, expenses.create);
