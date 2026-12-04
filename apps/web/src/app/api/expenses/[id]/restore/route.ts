import * as expenses from "@/server/features/Expenses/handlers";
import { route } from "@/server/http/route";

export const POST = route({ auth: true }, expenses.restore);
