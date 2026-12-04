import * as receipts from "@/server/features/Receipts/handlers";
import { route } from "@/server/http/route";

export const GET = route({ auth: true }, receipts.get);
