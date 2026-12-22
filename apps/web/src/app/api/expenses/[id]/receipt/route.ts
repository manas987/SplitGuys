import * as receipts from "@/server/features/Receipts/handlers";
import { route, WRITE_LIMIT } from "@/server/http/route";

export const POST = route({ auth: true, rateLimit: receipts.UPLOAD_LIMIT }, receipts.upload);
export const DELETE = route({ auth: true, rateLimit: WRITE_LIMIT }, receipts.remove);
