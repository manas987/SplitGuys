import * as balances from "@/server/features/Balances/handlers";
import { route } from "@/server/http/route";

export const GET = route({ auth: true }, balances.get);
